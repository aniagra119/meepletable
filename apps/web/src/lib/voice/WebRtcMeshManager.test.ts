import { describe, expect, it, vi } from 'vitest';
import type { VoiceSignalPayload } from '@meepletable/engine';
import {
  isPolitePeer,
  type PeerConnectionLike,
  WebRtcMeshManager,
} from './WebRtcMeshManager';

class FakePeerConnection implements PeerConnectionLike {
  remoteDescription: RTCSessionDescription | null = null;
  localDescription: RTCSessionDescription | null = null;
  signalingState: RTCSignalingState = 'stable';
  iceConnectionState: RTCIceConnectionState = 'new';

  onnegotiationneeded: ((ev: Event) => unknown) | null = null;
  onicecandidate: ((ev: RTCPeerConnectionIceEvent) => unknown) | null = null;
  oniceconnectionstatechange: ((ev: Event) => unknown) | null = null;
  ontrack: ((ev: RTCTrackEvent) => unknown) | null = null;

  readonly addedCandidates: RTCIceCandidateInit[] = [];
  readonly senders: RTCRtpSender[] = [];
  closed = false;
  iceRestarted = 0;
  setRemoteDelayMs = 0;
  callOrder: string[] = [];

  addTrack(track: MediaStreamTrack): RTCRtpSender {
    const sender = {
      track,
      replaceTrack: vi.fn().mockResolvedValue(undefined),
    } as unknown as RTCRtpSender;
    this.senders.push(sender);
    this.onnegotiationneeded?.(new Event('negotiationneeded'));
    return sender;
  }

  getSenders(): RTCRtpSender[] {
    return this.senders;
  }

  async setLocalDescription(desc?: RTCLocalSessionDescriptionInit): Promise<void> {
    if (desc?.type) {
      this.localDescription = { type: desc.type, sdp: desc.sdp ?? 'v=0' } as RTCSessionDescription;
    } else if (this.signalingState === 'have-remote-offer') {
      this.localDescription = { type: 'answer', sdp: 'v=0-answer' } as RTCSessionDescription;
      this.signalingState = 'stable';
    } else {
      this.localDescription = { type: 'offer', sdp: 'v=0-offer' } as RTCSessionDescription;
      this.signalingState = 'have-local-offer';
    }
  }

  async setRemoteDescription(desc: RTCSessionDescriptionInit): Promise<void> {
    this.callOrder.push(`srd-start:${desc.type}`);
    if (this.setRemoteDelayMs > 0) {
      await new Promise((r) => setTimeout(r, this.setRemoteDelayMs));
    }
    this.remoteDescription = { type: desc.type, sdp: desc.sdp ?? '' } as RTCSessionDescription;
    if (desc.type === 'offer') {
      this.signalingState = 'have-remote-offer';
    } else if (desc.type === 'answer') {
      this.signalingState = 'stable';
    }
    this.callOrder.push(`srd-end:${desc.type}`);
  }

  async addIceCandidate(candidate?: RTCIceCandidateInit | null): Promise<void> {
    if (candidate) {
      this.callOrder.push(`ice:${candidate.candidate ?? ''}`);
      this.addedCandidates.push(candidate);
    }
  }

  restartIce(): void {
    this.iceRestarted += 1;
  }

  close(): void {
    this.closed = true;
  }
}

function makeManager(localId: string, stream: MediaStream | null = null) {
  const sentSignals: Array<{ target: string; channel: string; signal: VoiceSignalPayload }> = [];
  const created: FakePeerConnection[] = [];
  const statuses: Array<{ peerId: string; status: string | null }> = [];
  const removed: string[] = [];

  const mgr = new WebRtcMeshManager({
    getViewerId: () => localId,
    getIceServers: () => [{ urls: 'stun:stun.l.google.com:19302' }],
    getLocalStream: () => stream,
    sendSignal: (target, channel, signal) => {
      sentSignals.push({ target, channel, signal });
      return true;
    },
    onPeerStatusChange: (peerId, status) => {
      statuses.push({ peerId, status });
    },
    onRemoteStream: vi.fn(),
    onPeerRemoved: (peerId) => {
      removed.push(peerId);
    },
    createPeerConnection: () => {
      const pc = new FakePeerConnection();
      created.push(pc);
      return pc;
    },
  });

  return { mgr, sentSignals, created, statuses, removed };
}

function makeFakeStream(): MediaStream {
  const track = { kind: 'audio', enabled: true } as unknown as MediaStreamTrack;
  return { getAudioTracks: () => [track] } as unknown as MediaStream;
}

describe('isPolitePeer', () => {
  it('is strictly antisymmetric and locale-independent', () => {
    expect(isPolitePeer('a-1', 'b-2')).toBe(true);
    expect(isPolitePeer('b-2', 'a-1')).toBe(false);
    expect(isPolitePeer('A', 'a')).toBe(true);
    expect(isPolitePeer('a', 'A')).toBe(false);
  });
});

describe('WebRtcMeshManager', () => {
  it('only sends one initial offer from the impolite peer (no duplicate manual offer)', async () => {
    const impolite = makeManager('z-peer', makeFakeStream());
    impolite.mgr.ensurePeer('a-peer', 'table');
    await Promise.resolve();
    await Promise.resolve();

    const offers = impolite.sentSignals.filter((s) => s.signal.kind === 'offer');
    expect(offers).toHaveLength(1);

    const polite = makeManager('a-peer', makeFakeStream());
    polite.mgr.ensurePeer('z-peer', 'table');
    await Promise.resolve();
    await Promise.resolve();

    expect(polite.sentSignals.filter((s) => s.signal.kind === 'offer')).toHaveLength(0);
  });

  it('resolves offer glare: impolite ignores colliding offer while polite accepts and answers', async () => {
    // Impolite peer has an outbound offer in flight (have-local-offer)
    const impolite = makeManager('z-peer');
    impolite.mgr.ensurePeer('a-peer', 'table');
    const impolitePc = impolite.created[0]!;
    impolitePc.signalingState = 'have-local-offer';

    await impolite.mgr.handleSignal('a-peer', 'table', { kind: 'offer', sdp: 'v=0-remote' });
    expect(impolitePc.remoteDescription).toBeNull();
    expect(impolite.sentSignals).toHaveLength(0);

    // Polite peer accepts colliding offer and replies with answer
    const polite = makeManager('a-peer');
    polite.mgr.ensurePeer('z-peer', 'table');
    const politePc = polite.created[0]!;
    politePc.signalingState = 'have-local-offer';

    await polite.mgr.handleSignal('z-peer', 'table', { kind: 'offer', sdp: 'v=0-remote' });
    expect(politePc.remoteDescription?.type).toBe('offer');
    expect(polite.sentSignals).toEqual([
      { target: 'z-peer', channel: 'table', signal: { kind: 'answer', sdp: 'v=0-answer' } },
    ]);
  });

  it('buffers trickle ICE candidates before remoteDescription and serializes signals FIFO', async () => {
    const polite = makeManager('a-peer');
    // Queue early ICE candidate before offer arrives
    await polite.mgr.handleSignal('z-peer', 'table', {
      kind: 'ice',
      candidate: { candidate: 'c-early' },
    });
    const pc = polite.created[0]!;
    expect(pc.addedCandidates).toHaveLength(0);

    // Slow down setRemoteDescription and queue offer followed immediately by another ICE candidate
    pc.setRemoteDelayMs = 20;
    const p1 = polite.mgr.handleSignal('z-peer', 'table', { kind: 'offer', sdp: 'v=0-offer' });
    const p2 = polite.mgr.handleSignal('z-peer', 'table', {
      kind: 'ice',
      candidate: { candidate: 'c-after' },
    });
    await Promise.all([p1, p2]);

    expect(pc.callOrder).toEqual([
      'srd-start:offer',
      'srd-end:offer',
      'ice:c-early',
      'ice:c-after',
    ]);
  });

  it('tears down peers on channel change and replaces audio tracks cleanly', async () => {
    const { mgr, created, removed } = makeManager('a-peer', makeFakeStream());
    mgr.reconcilePeers(new Set(['b-peer']), 'table');
    expect(created).toHaveLength(1);

    const newTrack = { kind: 'audio', enabled: true } as unknown as MediaStreamTrack;
    await mgr.replaceAudioTrack(newTrack);
    expect(created[0]!.senders[0]!.replaceTrack).toHaveBeenCalledWith(newTrack);

    // Switching channel closes the old peer connection and builds a fresh one
    mgr.reconcilePeers(new Set(['b-peer']), 'team:white');
    expect(created[0]!.closed).toBe(true);
    expect(removed).toEqual(['b-peer']);
    expect(created).toHaveLength(2);
  });
});
