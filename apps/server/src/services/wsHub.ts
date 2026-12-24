import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocketServer, WebSocket } from 'ws';
import {
  makeVoiceDmChannel,
  type ChatMessage,
  type ClientMessage,
  type PlayerSeat,
  type ServerMessage,
  type VoicePeerState,
} from '@meepletable/engine';
import { AppError } from '../errors.js';
import type { IdentityService } from './identity.js';
import type { RoomManager } from './roomManager.js';

interface SocketMeta {
  ws: WebSocket;
  roomCode: string;
  playerId: string | null;
  playerName: string;
  ip: string;
  isAlive: boolean;
  msgCount: number;
  msgResetAt: number;
  voiceSignalCount: number;
  voiceSignalResetAt: number;
  lastReactionAt: number;
}

interface VoiceEntry {
  playerId: string;
  channel: string;
  muted: boolean;
  deafened: boolean;
  socket: SocketMeta;
}

const ALLOWED_REACTIONS = new Set(['🔥', '💀', '🤯', '😂', '👏', '👀', '🎉', '👑']);
const REACTION_COOLDOWN_MS = 1_500;
const NUDGE_COOLDOWN_MS = 25_000;
const VOICE_INVITE_COOLDOWN_MS = 3_000;

const MAX_WS_PAYLOAD_BYTES = 32 * 1024;
const MAX_SOCKETS_PER_IP = 16;
const MAX_TOTAL_SOCKETS = 120;
const WS_MSG_LIMIT = 40;
const WS_MSG_WINDOW_MS = 10_000;
const VOICE_SIGNAL_LIMIT = 200;

export function canAccessVoiceChannel(
  players: readonly PlayerSeat[],
  playerId: string,
  channel: string,
): boolean {
  const seat = players.find((p) => p.id === playerId && !p.isBot && !p.kicked);
  if (!seat) return false;
  if (channel === 'table') return true;
  if (channel === 'team:white' || channel === 'team:black') {
    return seat.team === channel.slice(5);
  }
  if (channel.startsWith('dm:')) {
    const parts = channel.split(':');
    if (parts.length !== 3) return false;
    const [, a, b] = parts;
    if (!a || !b || a >= b) return false;
    if (playerId !== a && playerId !== b) return false;
    const seatA = players.find((p) => p.id === a && !p.isBot && !p.kicked);
    const seatB = players.find((p) => p.id === b && !p.isBot && !p.kicked);
    return Boolean(seatA && seatB);
  }
  return false;
}

export function isTrustedProxyAddress(rawAddr: string | undefined): boolean {
  if (!rawAddr) return false;
  const addr = rawAddr.toLowerCase();
  if (addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1') {
    return true;
  }
  const ipv4 = addr.startsWith('::ffff:') ? addr.slice(7) : addr;
  const parts = ipv4.split('.');
  if (parts.length !== 4) return false;
  const octets = parts.map((p) => Number.parseInt(p, 10));
  if (octets.some((o) => Number.isNaN(o) || o < 0 || o > 255)) return false;
  const [a, b] = octets;
  return a === 10 || (a === 172 && b! >= 16 && b! <= 31) || (a === 192 && b === 168);
}

export function extractClientIp(req: IncomingMessage): string {
  const remoteAddr = req.socket.remoteAddress;
  if (isTrustedProxyAddress(remoteAddr)) {
    const fwd = req.headers['x-forwarded-for'];
    if (typeof fwd === 'string' && fwd.trim()) {
      const parts = fwd
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (parts.length > 0) {
        return parts[parts.length - 1]!;
      }
    }
  }
  return remoteAddr ?? 'unknown';
}

export class WsHub {
  private readonly wss = new WebSocketServer({ noServer: true, maxPayload: MAX_WS_PAYLOAD_BYTES });
  private readonly rooms = new Map<string, Set<SocketMeta>>();
  private readonly voiceByRoom = new Map<string, Map<string, VoiceEntry>>();
  private readonly lastVoiceInviteAt = new Map<string, number>();
  private readonly socketsByIp = new Map<string, number>();
  private readonly lastNudgeByRoom = new Map<string, number>();
  private totalSockets = 0;
  private readonly heartbeatTimer: ReturnType<typeof setInterval>;
  private readonly enforceMsgRateLimit: boolean;
  private manager!: RoomManager;

  constructor(
    private readonly identity: IdentityService,
    opts: { enforceMsgRateLimit?: boolean; heartbeatIntervalMs?: number } = {},
  ) {
    this.enforceMsgRateLimit = opts.enforceMsgRateLimit ?? true;
    this.wss.on('connection', (ws: WebSocket, _req: IncomingMessage, meta: SocketMeta) => {
      this.handleConnection(ws, meta);
    });
    this.heartbeatTimer = setInterval(() => {
      for (const set of this.rooms.values()) {
        for (const sock of set) {
          if (sock.ws.readyState !== WebSocket.OPEN) continue;
          if (!sock.isAlive) {
            sock.ws.terminate();
            continue;
          }
          sock.isAlive = false;
          sock.ws.ping();
        }
      }
    }, opts.heartbeatIntervalMs ?? 25_000);
    this.heartbeatTimer.unref();
  }

  getTotalSockets(): number {
    return this.totalSockets;
  }

  getMetrics(): { activeRooms: number; totalSockets: number } {
    return { activeRooms: this.rooms.size, totalSockets: this.totalSockets };
  }

  broadcastRestarting(): void {
    const payload: ServerMessage = {
      type: 'server_restarting',
      message: 'Server updating — reconnecting automatically…',
    };
    for (const set of this.rooms.values()) {
      for (const s of set) {
        this.send(s.ws, payload);
      }
    }
  }

  closeRoom(roomCode: string, message: string): void {
    const code = roomCode.toUpperCase();
    const set = this.rooms.get(code);
    if (!set) return;
    const payload: ServerMessage = { type: 'room_closed', code, message };
    for (const s of set) {
      this.send(s.ws, payload);
      try {
        s.ws.close(4000, 'Room closed');
      } catch {
        // ignore close errors on already-closing sockets
      }
    }
    this.rooms.delete(code);
    this.voiceByRoom.delete(code);
  }

  attachManager(manager: RoomManager): void {
    this.manager = manager;
  }

  isPlayerConnected(roomCode: string, playerId: string): boolean {
    const set = this.rooms.get(roomCode.toUpperCase());
    if (!set) return false;
    for (const s of set) {
      if (s.playerId === playerId && s.ws.readyState === WebSocket.OPEN) {
        return true;
      }
    }
    return false;
  }

  getActiveRoomCodes(): Set<string> {
    const active = new Set<string>();
    for (const [code, set] of this.rooms) {
      for (const s of set) {
        if (s.ws.readyState === WebSocket.OPEN) {
          active.add(code);
          break;
        }
      }
    }
    return active;
  }

  handleUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer): void {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (url.pathname !== '/ws') {
      socket.destroy();
      return;
    }

    const roomCode = (url.searchParams.get('room') ?? '').toUpperCase().trim();
    const token = url.searchParams.get('token');
    const guest = this.identity.authenticateToken(token);

    if (!roomCode) {
      socket.destroy();
      return;
    }

    const ip = extractClientIp(req);
    const ipCount = this.socketsByIp.get(ip) ?? 0;
    if (this.totalSockets >= MAX_TOTAL_SOCKETS || ipCount >= MAX_SOCKETS_PER_IP) {
      socket.write('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    this.wss.handleUpgrade(req, socket, head, (ws) => {
      const meta: SocketMeta = {
        ws,
        roomCode,
        playerId: guest?.id ?? null,
        playerName: guest?.name ?? 'Spectator',
        ip,
        isAlive: true,
        msgCount: 0,
        msgResetAt: Date.now() + WS_MSG_WINDOW_MS,
        voiceSignalCount: 0,
        voiceSignalResetAt: Date.now() + WS_MSG_WINDOW_MS,
        lastReactionAt: 0,
      };
      this.wss.emit('connection', ws, req, meta);
    });
  }

  private handleConnection(ws: WebSocket, meta: SocketMeta): void {
    if (!this.manager.getRoomDetail(meta.roomCode, meta.playerId)) {
      this.send(ws, {
        type: 'room_closed',
        code: meta.roomCode,
        message: 'This table has been closed.',
      });
      try {
        ws.close(4000, 'Room closed');
      } catch {
        // ignore
      }
      return;
    }

    let set = this.rooms.get(meta.roomCode);
    if (!set) {
      set = new Set();
      this.rooms.set(meta.roomCode, set);
    }
    set.add(meta);
    this.totalSockets += 1;
    this.socketsByIp.set(meta.ip, (this.socketsByIp.get(meta.ip) ?? 0) + 1);

    // Send initial masked room state & current voice roster; resume bots after restart
    this.manager.ensureBotsScheduled(meta.roomCode);
    this.broadcastRoom(meta.roomCode);
    this.sendVoiceStateTo(meta.roomCode, ws);

    ws.on('pong', () => {
      meta.isAlive = true;
    });

    ws.on('message', (raw) => {
      void this.onMessage(meta, raw.toString());
    });

    ws.on('close', () => {
      set?.delete(meta);
      this.totalSockets = Math.max(0, this.totalSockets - 1);
      const nextIp = (this.socketsByIp.get(meta.ip) ?? 1) - 1;
      if (nextIp <= 0) this.socketsByIp.delete(meta.ip);
      else this.socketsByIp.set(meta.ip, nextIp);

      if (meta.playerId) {
        const voiceMap = this.voiceByRoom.get(meta.roomCode);
        const existing = voiceMap?.get(meta.playerId);
        if (existing && existing.socket === meta) {
          voiceMap!.delete(meta.playerId);
          if (voiceMap!.size === 0) this.voiceByRoom.delete(meta.roomCode);
          this.broadcastVoiceState(meta.roomCode);
        }
      }

      if (set && set.size === 0) {
        this.rooms.delete(meta.roomCode);
        this.voiceByRoom.delete(meta.roomCode);
        this.manager.pauseEmptyRoom(meta.roomCode);
      } else {
        this.broadcastRoom(meta.roomCode);
      }
    });
  }

  private async onMessage(meta: SocketMeta, raw: string): Promise<void> {
    let msg: ClientMessage;
    try {
      msg = JSON.parse(raw) as ClientMessage;
    } catch {
      this.send(meta.ws, { type: 'error', message: 'Invalid JSON message' });
      return;
    }

    if (this.enforceMsgRateLimit) {
      const now = Date.now();
      if (msg.type === 'voice_signal') {
        if (now >= meta.voiceSignalResetAt) {
          meta.voiceSignalCount = 0;
          meta.voiceSignalResetAt = now + WS_MSG_WINDOW_MS;
        }
        meta.voiceSignalCount += 1;
        if (meta.voiceSignalCount > VOICE_SIGNAL_LIMIT) {
          return;
        }
      } else {
        if (now >= meta.msgResetAt) {
          meta.msgCount = 0;
          meta.msgResetAt = now + WS_MSG_WINDOW_MS;
        }
        meta.msgCount += 1;
        if (meta.msgCount > WS_MSG_LIMIT) {
          this.send(meta.ws, { type: 'error', message: 'Rate limit exceeded — slow down' });
          return;
        }
      }
    }

    if (msg.type === 'ping') {
      meta.isAlive = true;
      this.send(meta.ws, { type: 'pong', serverTime: Date.now() });
      return;
    }

    if (msg.type === 'auth') {
      const guest = this.identity.authenticateToken(
        typeof msg.token === 'string' ? msg.token : null,
      );
      if (!guest) {
        this.send(meta.ws, {
          type: 'error',
          message: 'Invalid guest session token',
          code: 'UNAUTHORIZED',
        });
        return;
      }
      meta.playerId = guest.id;
      meta.playerName = guest.name;
      this.manager.ensureBotsScheduled(meta.roomCode);
      this.broadcastRoom(meta.roomCode);
      this.sendVoiceStateTo(meta.roomCode, meta.ws);
      return;
    }

    if (!meta.playerId) {
      this.send(meta.ws, {
        type: 'error',
        message: 'Guest session token required to act',
        code: 'UNAUTHORIZED',
      });
      return;
    }

    try {
      if (msg.type === 'action') {
        await this.manager.dispatchAction(
          meta.roomCode,
          meta.playerId,
          msg.action,
          msg.expectedVersion,
        );
      } else if (msg.type === 'undo') {
        await this.manager.undoAction(meta.roomCode, meta.playerId);
      } else if (msg.type === 'chat') {
        const chatMsg = this.manager.addChat(
          meta.roomCode,
          meta.playerId,
          meta.playerName,
          msg.text,
          msg.channel ?? 'public',
        );
        this.broadcastChat(meta.roomCode, chatMsg);
      } else if (msg.type === 'reaction') {
        if (!ALLOWED_REACTIONS.has(msg.emoji)) {
          this.send(meta.ws, { type: 'error', message: 'Unsupported reaction emoji' });
          return;
        }
        const now = Date.now();
        if (now - meta.lastReactionAt < REACTION_COOLDOWN_MS) {
          return;
        }
        meta.lastReactionAt = now;
        this.broadcastAll(meta.roomCode, {
          type: 'reaction',
          playerId: meta.playerId,
          playerName: meta.playerName,
          emoji: msg.emoji,
          timestamp: now,
        });
      } else if (msg.type === 'nudge') {
        const now = Date.now();
        const last = this.lastNudgeByRoom.get(meta.roomCode) ?? 0;
        if (now - last < NUDGE_COOLDOWN_MS) {
          this.send(meta.ws, {
            type: 'error',
            message: 'Nudge on cooldown — give them a moment',
          });
          return;
        }
        const detail = this.manager.getRoomDetail(meta.roomCode, meta.playerId);
        if (
          !detail ||
          !detail.players.some((p) => p.id === meta.playerId && !p.isBot) ||
          !detail.activePlayerIds.includes(msg.targetPlayerId)
        ) {
          return;
        }
        this.lastNudgeByRoom.set(meta.roomCode, now);
        this.broadcastAll(meta.roomCode, {
          type: 'nudge',
          fromPlayerId: meta.playerId,
          fromPlayerName: meta.playerName,
          targetPlayerId: msg.targetPlayerId,
          timestamp: now,
        });
      } else if (msg.type === 'voice_join') {
        const players = this.manager.getRoomPlayers(meta.roomCode);
        if (!players || !canAccessVoiceChannel(players, meta.playerId, msg.channel)) {
          this.send(meta.ws, { type: 'error', message: 'Not allowed to join that voice channel' });
          return;
        }
        let voiceMap = this.voiceByRoom.get(meta.roomCode);
        if (!voiceMap) {
          voiceMap = new Map();
          this.voiceByRoom.set(meta.roomCode, voiceMap);
        }
        voiceMap.set(meta.playerId, {
          playerId: meta.playerId,
          channel: msg.channel,
          muted: Boolean(msg.muted),
          deafened: Boolean(msg.deafened),
          socket: meta,
        });
        this.broadcastVoiceState(meta.roomCode);
      } else if (msg.type === 'voice_leave') {
        const voiceMap = this.voiceByRoom.get(meta.roomCode);
        if (voiceMap?.delete(meta.playerId)) {
          if (voiceMap.size === 0) this.voiceByRoom.delete(meta.roomCode);
          this.broadcastVoiceState(meta.roomCode);
        }
      } else if (msg.type === 'voice_update') {
        const voiceMap = this.voiceByRoom.get(meta.roomCode);
        const entry = voiceMap?.get(meta.playerId);
        if (!entry) return;
        if (msg.channel !== undefined) {
          const players = this.manager.getRoomPlayers(meta.roomCode);
          if (!players || !canAccessVoiceChannel(players, meta.playerId, msg.channel)) {
            this.send(meta.ws, {
              type: 'error',
              message: 'Not allowed to join that voice channel',
            });
            return;
          }
          entry.channel = msg.channel;
        }
        if (msg.muted !== undefined) entry.muted = Boolean(msg.muted);
        if (msg.deafened !== undefined) entry.deafened = Boolean(msg.deafened);
        entry.socket = meta;
        this.broadcastVoiceState(meta.roomCode);
      } else if (msg.type === 'voice_signal') {
        const players = this.manager.getRoomPlayers(meta.roomCode);
        const voiceMap = this.voiceByRoom.get(meta.roomCode);
        const senderEntry = voiceMap?.get(meta.playerId);
        const targetEntry = voiceMap?.get(msg.targetPlayerId);
        if (
          !players ||
          !senderEntry ||
          !targetEntry ||
          senderEntry.channel !== msg.channel ||
          targetEntry.channel !== msg.channel ||
          !canAccessVoiceChannel(players, meta.playerId, msg.channel) ||
          !canAccessVoiceChannel(players, msg.targetPlayerId, msg.channel)
        ) {
          return;
        }
        this.send(targetEntry.socket.ws, {
          type: 'voice_signal',
          fromPlayerId: meta.playerId,
          channel: msg.channel,
          signal: msg.signal,
        });
      } else if (msg.type === 'voice_invite') {
        if (msg.targetPlayerId === meta.playerId) return;
        const players = this.manager.getRoomPlayers(meta.roomCode);
        if (!players) return;
        const senderSeat = players.find((p) => p.id === meta.playerId && !p.isBot && !p.kicked);
        const targetSeat = players.find(
          (p) => p.id === msg.targetPlayerId && !p.isBot && !p.kicked,
        );
        if (!senderSeat || !targetSeat) return;
        const key = `${meta.roomCode}:${meta.playerId}:${msg.targetPlayerId}`;
        const now = Date.now();
        if (now - (this.lastVoiceInviteAt.get(key) ?? 0) < VOICE_INVITE_COOLDOWN_MS) {
          return;
        }
        this.lastVoiceInviteAt.set(key, now);
        const channel = makeVoiceDmChannel(meta.playerId, msg.targetPlayerId);
        this.sendToPlayer(meta.roomCode, msg.targetPlayerId, {
          type: 'voice_invite',
          fromPlayerId: meta.playerId,
          fromPlayerName: meta.playerName,
          channel,
          timestamp: now,
        });
      } else if (msg.type === 'voice_invite_response') {
        if (!msg.accept) {
          this.sendToPlayer(meta.roomCode, msg.fromPlayerId, {
            type: 'voice_invite_declined',
            byPlayerId: meta.playerId,
            byPlayerName: meta.playerName,
          });
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Action failed';
      const code = err instanceof AppError ? err.code : undefined;
      this.send(meta.ws, { type: 'error', message, code });
    }
  }

  broadcastRoom(roomCode: string): void {
    const code = roomCode.toUpperCase();
    const set = this.rooms.get(code);
    if (!set || set.size === 0) return;

    const project = this.manager.createBroadcastProjector(code);
    if (!project) return;

    for (const sock of set) {
      if (sock.ws.readyState === WebSocket.OPEN) {
        this.send(sock.ws, { type: 'room_state', room: project(sock.playerId) });
      }
    }

    // Reconcile active voice entries against latest seats/teams (e.g. kick or team switch)
    const voiceMap = this.voiceByRoom.get(code);
    if (voiceMap && voiceMap.size > 0) {
      const players = this.manager.getRoomPlayers(code);
      if (players) {
        let changed = false;
        for (const [pid, entry] of voiceMap) {
          const seat = players.find((p) => p.id === pid && !p.isBot && !p.kicked);
          if (!seat) {
            voiceMap.delete(pid);
            changed = true;
          } else if (!canAccessVoiceChannel(players, pid, entry.channel)) {
            entry.channel = 'table';
            changed = true;
          }
        }
        if (voiceMap.size === 0) this.voiceByRoom.delete(code);
        if (changed) this.broadcastVoiceState(code);
      }
    }
  }

  private getVoicePeers(roomCode: string): VoicePeerState[] {
    const voiceMap = this.voiceByRoom.get(roomCode.toUpperCase());
    if (!voiceMap) return [];
    return Array.from(voiceMap.values()).map((e) => ({
      playerId: e.playerId,
      channel: e.channel,
      muted: e.muted,
      deafened: e.deafened,
    }));
  }

  private sendVoiceStateTo(roomCode: string, ws: WebSocket): void {
    this.send(ws, { type: 'voice_state', peers: this.getVoicePeers(roomCode) });
  }

  private broadcastVoiceState(roomCode: string): void {
    this.broadcastAll(roomCode, { type: 'voice_state', peers: this.getVoicePeers(roomCode) });
  }

  private sendToPlayer(roomCode: string, playerId: string, payload: ServerMessage): void {
    const set = this.rooms.get(roomCode.toUpperCase());
    if (!set) return;
    for (const sock of set) {
      if (sock.playerId === playerId && sock.ws.readyState === WebSocket.OPEN) {
        this.send(sock.ws, payload);
      }
    }
  }

  private broadcastChat(roomCode: string, message: ChatMessage): void {
    const code = roomCode.toUpperCase();
    const set = this.rooms.get(code);
    if (!set || set.size === 0) return;

    const players = this.manager.getRoomPlayers(code);
    if (!players) return;

    for (const sock of set) {
      if (sock.ws.readyState !== WebSocket.OPEN) continue;
      const seat = players.find((p) => p.id === sock.playerId);
      const allowed =
        message.channel === 'public' ||
        (seat?.team && message.channel === `team:${seat.team}`);
      if (allowed) {
        this.send(sock.ws, { type: 'chat_message', message });
      }
    }
  }

  private broadcastAll(roomCode: string, payload: ServerMessage): void {
    const code = roomCode.toUpperCase();
    const set = this.rooms.get(code);
    if (!set || set.size === 0) return;
    for (const sock of set) {
      if (sock.ws.readyState === WebSocket.OPEN) {
        this.send(sock.ws, payload);
      }
    }
  }

  private send(ws: WebSocket, payload: ServerMessage): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  closeAll(): void {
    clearInterval(this.heartbeatTimer);
    for (const set of this.rooms.values()) {
      for (const s of set) {
        s.ws.close();
      }
    }
    this.rooms.clear();
    this.voiceByRoom.clear();
    this.lastVoiceInviteAt.clear();
    this.socketsByIp.clear();
    this.totalSockets = 0;
    this.wss.close();
  }
}
