import {
  makeVoiceDmChannel,
  type PlayerSeat,
  type VoicePeerState,
  type VoiceSignalPayload,
} from '@meepletable/engine';

export const VOICE_INVITE_COOLDOWN_MS = 3_000;
export const MAX_VOICE_SDP_LENGTH = 24_000;
export const MAX_VOICE_ICE_BYTES = 4_096;
const INVITE_MAP_PRUNE_THRESHOLD = 256;

interface VoiceEntry<TSocket> {
  playerId: string;
  channel: string;
  muted: boolean;
  deafened: boolean;
  socket: TSocket;
}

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

export function isValidVoiceSignalPayload(signal: unknown): signal is VoiceSignalPayload {
  if (!signal || typeof signal !== 'object' || Array.isArray(signal)) return false;
  const obj = signal as Record<string, unknown>;
  if (obj.kind === 'offer' || obj.kind === 'answer') {
    return (
      typeof obj.sdp === 'string' &&
      obj.sdp.length > 0 &&
      obj.sdp.length <= MAX_VOICE_SDP_LENGTH
    );
  }
  if (obj.kind === 'ice') {
    const c = obj.candidate;
    if (!c || typeof c !== 'object' || Array.isArray(c)) return false;
    try {
      return JSON.stringify(c).length <= MAX_VOICE_ICE_BYTES;
    } catch {
      return false;
    }
  }
  return false;
}

function isSeatedHuman(players: readonly PlayerSeat[], playerId: string): boolean {
  return players.some((p) => p.id === playerId && !p.isBot && !p.kicked);
}

/**
 * Room-scoped WebRTC voice presence, channel ACLs, and signaling ownership service.
 * Keeps `WsHub` focused on socket transport while making voice rules independently unit-testable.
 */
export class VoiceSignalingService<TSocket> {
  private readonly voiceByRoom = new Map<string, Map<string, VoiceEntry<TSocket>>>();
  private readonly lastVoiceInviteAt = new Map<string, number>();

  getPeers(roomCode: string): VoicePeerState[] {
    const voiceMap = this.voiceByRoom.get(roomCode.toUpperCase());
    if (!voiceMap) return [];
    return Array.from(voiceMap.values()).map((e) => ({
      playerId: e.playerId,
      channel: e.channel,
      muted: e.muted,
      deafened: e.deafened,
    }));
  }

  getActiveInviteKeyCount(): number {
    return this.lastVoiceInviteAt.size;
  }

  hasPeers(roomCode: string): boolean {
    const voiceMap = this.voiceByRoom.get(roomCode.toUpperCase());
    return Boolean(voiceMap && voiceMap.size > 0);
  }

  join(
    roomCode: string,
    players: readonly PlayerSeat[],
    playerId: string,
    channel: string,
    muted: boolean,
    deafened: boolean,
    socket: TSocket,
  ): { ok: true } | { ok: false; error: string } {
    if (!canAccessVoiceChannel(players, playerId, channel)) {
      return { ok: false, error: 'Not allowed to join that voice channel' };
    }
    const code = roomCode.toUpperCase();
    let voiceMap = this.voiceByRoom.get(code);
    if (!voiceMap) {
      voiceMap = new Map();
      this.voiceByRoom.set(code, voiceMap);
    }
    voiceMap.set(playerId, {
      playerId,
      channel,
      muted: Boolean(muted),
      deafened: Boolean(deafened),
      socket,
    });
    return { ok: true };
  }

  leave(roomCode: string, playerId: string, socket?: TSocket): boolean {
    const code = roomCode.toUpperCase();
    const voiceMap = this.voiceByRoom.get(code);
    if (!voiceMap) return false;
    const existing = voiceMap.get(playerId);
    if (!existing) return false;
    // Guard against a stale closed tab evicting a newer active tab for the same player
    if (socket !== undefined && existing.socket !== socket) return false;
    voiceMap.delete(playerId);
    if (voiceMap.size === 0) this.voiceByRoom.delete(code);
    return true;
  }

  update(
    roomCode: string,
    players: readonly PlayerSeat[],
    playerId: string,
    socket: TSocket,
    patch: { channel?: string; muted?: boolean; deafened?: boolean },
  ): { ok: true; changed: boolean } | { ok: false; error: string } {
    const voiceMap = this.voiceByRoom.get(roomCode.toUpperCase());
    const entry = voiceMap?.get(playerId);
    if (!entry || entry.socket !== socket) {
      return { ok: true, changed: false };
    }
    if (patch.channel !== undefined) {
      if (!canAccessVoiceChannel(players, playerId, patch.channel)) {
        return { ok: false, error: 'Not allowed to join that voice channel' };
      }
      entry.channel = patch.channel;
    }
    if (patch.muted !== undefined) entry.muted = Boolean(patch.muted);
    if (patch.deafened !== undefined) entry.deafened = Boolean(patch.deafened);
    return { ok: true, changed: true };
  }

  resolveSignalTarget(
    roomCode: string,
    players: readonly PlayerSeat[],
    senderId: string,
    senderSocket: TSocket,
    targetPlayerId: string,
    channel: string,
    signal: unknown,
  ): TSocket | null {
    if (!isValidVoiceSignalPayload(signal)) return null;
    if (senderId === targetPlayerId) return null;
    const voiceMap = this.voiceByRoom.get(roomCode.toUpperCase());
    const senderEntry = voiceMap?.get(senderId);
    const targetEntry = voiceMap?.get(targetPlayerId);
    if (
      !senderEntry ||
      !targetEntry ||
      senderEntry.socket !== senderSocket ||
      senderEntry.channel !== channel ||
      targetEntry.channel !== channel ||
      !canAccessVoiceChannel(players, senderId, channel) ||
      !canAccessVoiceChannel(players, targetPlayerId, channel)
    ) {
      return null;
    }
    return targetEntry.socket;
  }

  createInvite(
    roomCode: string,
    players: readonly PlayerSeat[],
    fromPlayerId: string,
    targetPlayerId: string,
    now = Date.now(),
  ): { channel: string } | null {
    if (fromPlayerId === targetPlayerId) return null;
    if (!isSeatedHuman(players, fromPlayerId) || !isSeatedHuman(players, targetPlayerId)) {
      return null;
    }
    this.pruneExpiredInvites(now);
    const code = roomCode.toUpperCase();
    const key = `${code}:${fromPlayerId}:${targetPlayerId}`;
    if (now - (this.lastVoiceInviteAt.get(key) ?? 0) < VOICE_INVITE_COOLDOWN_MS) {
      return null;
    }
    this.lastVoiceInviteAt.set(key, now);
    return { channel: makeVoiceDmChannel(fromPlayerId, targetPlayerId) };
  }

  canRespondInvite(
    players: readonly PlayerSeat[],
    responderId: string,
    fromPlayerId: string,
  ): boolean {
    if (responderId === fromPlayerId) return false;
    return isSeatedHuman(players, responderId) && isSeatedHuman(players, fromPlayerId);
  }

  reconcileRoom(roomCode: string, players: readonly PlayerSeat[]): boolean {
    const code = roomCode.toUpperCase();
    const voiceMap = this.voiceByRoom.get(code);
    if (!voiceMap || voiceMap.size === 0) return false;
    let changed = false;
    for (const [pid, entry] of voiceMap) {
      if (!isSeatedHuman(players, pid)) {
        voiceMap.delete(pid);
        changed = true;
      } else if (!canAccessVoiceChannel(players, pid, entry.channel)) {
        entry.channel = 'table';
        changed = true;
      }
    }
    if (voiceMap.size === 0) this.voiceByRoom.delete(code);
    return changed;
  }

  clearRoom(roomCode: string): void {
    const code = roomCode.toUpperCase();
    this.voiceByRoom.delete(code);
    const prefix = `${code}:`;
    for (const key of this.lastVoiceInviteAt.keys()) {
      if (key.startsWith(prefix)) {
        this.lastVoiceInviteAt.delete(key);
      }
    }
  }

  clearAll(): void {
    this.voiceByRoom.clear();
    this.lastVoiceInviteAt.clear();
  }

  private pruneExpiredInvites(now: number): void {
    if (this.lastVoiceInviteAt.size <= INVITE_MAP_PRUNE_THRESHOLD) return;
    for (const [key, ts] of this.lastVoiceInviteAt) {
      if (now - ts >= VOICE_INVITE_COOLDOWN_MS) {
        this.lastVoiceInviteAt.delete(key);
      }
    }
  }
}
