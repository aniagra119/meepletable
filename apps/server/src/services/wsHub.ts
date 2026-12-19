import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocketServer, WebSocket } from 'ws';
import type { ClientMessage, ServerMessage } from '@meepletable/engine';
import type { IdentityService } from './identity.js';
import type { RoomManager } from './roomManager.js';

interface SocketMeta {
  ws: WebSocket;
  roomCode: string;
  playerId: string | null;
  playerName: string;
  ip: string;
  msgCount: number;
  msgResetAt: number;
}

const MAX_WS_PAYLOAD_BYTES = 16 * 1024;
const MAX_SOCKETS_PER_IP = 16;
const MAX_TOTAL_SOCKETS = 120;
const WS_MSG_LIMIT = 40;
const WS_MSG_WINDOW_MS = 10_000;

function extractClientIp(req: IncomingMessage): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0]!.trim();
  }
  return req.socket.remoteAddress ?? 'unknown';
}

export class WsHub {
  private readonly wss = new WebSocketServer({ noServer: true, maxPayload: MAX_WS_PAYLOAD_BYTES });
  private readonly rooms = new Map<string, Set<SocketMeta>>();
  private readonly socketsByIp = new Map<string, number>();
  private totalSockets = 0;
  private readonly heartbeatTimer: ReturnType<typeof setInterval>;
  private readonly enforceMsgRateLimit: boolean;
  private manager!: RoomManager;

  constructor(
    private readonly identity: IdentityService,
    opts: { enforceMsgRateLimit?: boolean } = {},
  ) {
    this.enforceMsgRateLimit = opts.enforceMsgRateLimit ?? true;
    this.wss.on('connection', (ws: WebSocket, _req: IncomingMessage, meta: SocketMeta) => {
      this.handleConnection(ws, meta);
    });
    this.heartbeatTimer = setInterval(() => {
      for (const set of this.rooms.values()) {
        for (const sock of set) {
          if (sock.ws.readyState === WebSocket.OPEN) {
            sock.ws.ping();
          }
        }
      }
    }, 25_000);
    this.heartbeatTimer.unref();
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
        msgCount: 0,
        msgResetAt: Date.now() + WS_MSG_WINDOW_MS,
      };
      this.wss.emit('connection', ws, req, meta);
    });
  }

  private handleConnection(ws: WebSocket, meta: SocketMeta): void {
    let set = this.rooms.get(meta.roomCode);
    if (!set) {
      set = new Set();
      this.rooms.set(meta.roomCode, set);
    }
    set.add(meta);
    this.totalSockets += 1;
    this.socketsByIp.set(meta.ip, (this.socketsByIp.get(meta.ip) ?? 0) + 1);

    // Send initial masked room state & ensure any pending bot turn resumes after restart
    this.manager.ensureBotsScheduled(meta.roomCode);
    this.broadcastRoom(meta.roomCode);

    ws.on('message', (raw) => {
      void this.onMessage(meta, raw.toString());
    });

    ws.on('close', () => {
      set?.delete(meta);
      this.totalSockets = Math.max(0, this.totalSockets - 1);
      const nextIp = (this.socketsByIp.get(meta.ip) ?? 1) - 1;
      if (nextIp <= 0) this.socketsByIp.delete(meta.ip);
      else this.socketsByIp.set(meta.ip, nextIp);

      if (set && set.size === 0) {
        this.rooms.delete(meta.roomCode);
      } else {
        this.broadcastRoom(meta.roomCode);
      }
    });
  }

  private async onMessage(meta: SocketMeta, raw: string): Promise<void> {
    if (this.enforceMsgRateLimit) {
      const now = Date.now();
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

    let msg: ClientMessage;
    try {
      msg = JSON.parse(raw) as ClientMessage;
    } catch {
      this.send(meta.ws, { type: 'error', message: 'Invalid JSON message' });
      return;
    }

    if (msg.type === 'ping') {
      this.send(meta.ws, { type: 'pong', serverTime: Date.now() });
      return;
    }

    if (!meta.playerId) {
      this.send(meta.ws, { type: 'error', message: 'Guest session token required to act' });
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
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Action failed';
      this.send(meta.ws, { type: 'error', message });
    }
  }

  broadcastRoom(roomCode: string): void {
    const code = roomCode.toUpperCase();
    const set = this.rooms.get(code);
    if (!set || set.size === 0) return;

    for (const sock of set) {
      if (sock.ws.readyState !== WebSocket.OPEN) continue;
      const detail = this.manager.getRoomDetail(code, sock.playerId);
      if (detail) {
        this.send(sock.ws, { type: 'room_state', room: detail });
      }
    }
  }

  private broadcastChat(roomCode: string, message: ServerMessage & { type: 'chat_message' } extends never ? never : import('@meepletable/engine').ChatMessage): void {
    const code = roomCode.toUpperCase();
    const set = this.rooms.get(code);
    if (!set) return;
    for (const sock of set) {
      if (sock.ws.readyState !== WebSocket.OPEN) continue;
      const detail = this.manager.getRoomDetail(code, sock.playerId);
      if (!detail) continue;
      const seat = detail.players.find((p) => p.id === sock.playerId);
      const allowed =
        message.channel === 'public' ||
        (seat?.team && message.channel === `team:${seat.team}`);
      if (allowed) {
        this.send(sock.ws, { type: 'chat_message', message });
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
    this.socketsByIp.clear();
    this.totalSockets = 0;
    this.wss.close();
  }
}
