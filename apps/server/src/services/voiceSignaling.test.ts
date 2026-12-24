import { describe, expect, it } from 'vitest';
import { makeVoiceDmChannel, type PlayerSeat } from '@meepletable/engine';
import {
  isValidVoiceSignalPayload,
  MAX_VOICE_ICE_BYTES,
  MAX_VOICE_SDP_LENGTH,
  VOICE_INVITE_COOLDOWN_MS,
  VoiceSignalingService,
} from './voiceSignaling.js';

function makeSeats(): PlayerSeat[] {
  return [
    { id: 'p1', name: 'Alice', avatar: '🦊', color: '#fff', isBot: false, connected: true, team: 'white' },
    { id: 'p2', name: 'Bob', avatar: '🐻', color: '#000', isBot: false, connected: true, team: 'black' },
    { id: 'p3', name: 'Cara', avatar: '🐱', color: '#f00', isBot: false, connected: true, team: 'white' },
    { id: 'bot1', name: 'Bot', avatar: '🤖', color: '#888', isBot: true, connected: true, team: 'black' },
  ];
}

describe('isValidVoiceSignalPayload', () => {
  it('accepts valid offer, answer, and ice payloads', () => {
    expect(isValidVoiceSignalPayload({ kind: 'offer', sdp: 'v=0' })).toBe(true);
    expect(isValidVoiceSignalPayload({ kind: 'answer', sdp: 'v=0' })).toBe(true);
    expect(
      isValidVoiceSignalPayload({ kind: 'ice', candidate: { candidate: 'a=candidate:1', sdpMid: '0' } }),
    ).toBe(true);
  });

  it('rejects oversized SDP, malformed ICE, arrays, and unknown kinds', () => {
    expect(isValidVoiceSignalPayload(null)).toBe(false);
    expect(isValidVoiceSignalPayload([])).toBe(false);
    expect(isValidVoiceSignalPayload({ kind: 'offer', sdp: '' })).toBe(false);
    expect(
      isValidVoiceSignalPayload({ kind: 'offer', sdp: 'x'.repeat(MAX_VOICE_SDP_LENGTH + 1) }),
    ).toBe(false);
    expect(isValidVoiceSignalPayload({ kind: 'ice', candidate: null })).toBe(false);
    expect(isValidVoiceSignalPayload({ kind: 'ice', candidate: ['bad'] })).toBe(false);
    expect(
      isValidVoiceSignalPayload({ kind: 'ice', candidate: { blob: 'x'.repeat(MAX_VOICE_ICE_BYTES) } }),
    ).toBe(false);
    expect(isValidVoiceSignalPayload({ kind: 'data', payload: 'nope' })).toBe(false);
  });
});

describe('VoiceSignalingService', () => {
  it('enforces active-socket ownership so stale tabs cannot update, signal, or evict a newer tab', () => {
    const seats = makeSeats();
    const svc = new VoiceSignalingService<{ id: string }>();
    const tab1 = { id: 'tab1' };
    const tab2 = { id: 'tab2' };
    const bobSock = { id: 'bob' };

    expect(svc.join('ROOM1', seats, 'p1', 'table', false, false, tab1)).toEqual({ ok: true });
    expect(svc.join('ROOM1', seats, 'p2', 'table', false, false, bobSock)).toEqual({ ok: true });
    // Player 1 takes over voice in a second tab
    expect(svc.join('ROOM1', seats, 'p1', 'table', false, false, tab2)).toEqual({ ok: true });

    // Stale tab1 cannot send signals, update mute, or leave p1's session
    expect(
      svc.resolveSignalTarget('ROOM1', seats, 'p1', tab1, 'p2', 'table', { kind: 'offer', sdp: 'v=0' }),
    ).toBeNull();
    expect(svc.update('ROOM1', seats, 'p1', tab1, { muted: true })).toEqual({ ok: true, changed: false });
    expect(svc.leave('ROOM1', 'p1', tab1)).toBe(false);

    // Active tab2 can signal and leave cleanly
    expect(
      svc.resolveSignalTarget('ROOM1', seats, 'p1', tab2, 'p2', 'table', { kind: 'offer', sdp: 'v=0' }),
    ).toBe(bobSock);
    expect(svc.update('ROOM1', seats, 'p1', tab2, { muted: true })).toEqual({ ok: true, changed: true });
    expect(svc.getPeers('ROOM1').find((p) => p.playerId === 'p1')?.muted).toBe(true);
    expect(svc.leave('ROOM1', 'p1', tab2)).toBe(true);
  });

  it('drops invalid signal payloads and reconciles team changes & kicks', () => {
    const seats = makeSeats();
    const svc = new VoiceSignalingService<string>();
    svc.join('AB12', seats, 'p1', 'team:white', false, false, 's1');
    svc.join('AB12', seats, 'p3', 'team:white', false, false, 's3');

    expect(
      svc.resolveSignalTarget('AB12', seats, 'p1', 's1', 'p3', 'team:white', { kind: 'offer', sdp: '' }),
    ).toBeNull();
    expect(
      svc.resolveSignalTarget('AB12', seats, 'p1', 's1', 'p3', 'team:white', { kind: 'offer', sdp: 'v=0' }),
    ).toBe('s3');

    // Switch p1 to black team and kick p3
    const updated: PlayerSeat[] = seats.map((s) => {
      if (s.id === 'p1') return { ...s, team: 'black' };
      if (s.id === 'p3') return { ...s, kicked: true };
      return s;
    });
    expect(svc.reconcileRoom('AB12', updated)).toBe(true);
    expect(svc.getPeers('AB12')).toEqual([
      { playerId: 'p1', channel: 'table', muted: false, deafened: false },
    ]);
  });

  it('validates invite responses and clears invite cooldowns on clearRoom', () => {
    const seats = makeSeats();
    const svc = new VoiceSignalingService<string>();
    const dm = makeVoiceDmChannel('p1', 'p2');

    expect(svc.createInvite('RM1', seats, 'p1', 'bot1', 10_000)).toBeNull();
    expect(svc.createInvite('RM1', seats, 'p1', 'p2', 10_000)).toEqual({ channel: dm });
    // Cooldown enforced within window
    expect(svc.createInvite('RM1', seats, 'p1', 'p2', 10_000 + VOICE_INVITE_COOLDOWN_MS - 1)).toBeNull();
    expect(svc.getActiveInviteKeyCount()).toBe(1);

    // Non-human / self responses rejected
    expect(svc.canRespondInvite(seats, 'p2', 'p1')).toBe(true);
    expect(svc.canRespondInvite(seats, 'p1', 'p1')).toBe(false);
    expect(svc.canRespondInvite(seats, 'bot1', 'p1')).toBe(false);

    svc.clearRoom('RM1');
    expect(svc.getActiveInviteKeyCount()).toBe(0);
    // After clearRoom, a fresh room with the same code is not throttled by stale entries
    expect(svc.createInvite('RM1', seats, 'p1', 'p2', 10_500)).toEqual({ channel: dm });
  });
});
