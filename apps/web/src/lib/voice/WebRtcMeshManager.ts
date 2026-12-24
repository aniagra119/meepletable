import type { VoiceSignalPayload } from '@meepletable/engine';

export type VoicePeerConnStatus = 'connecting' | 'connected' | 'reconnecting' | 'failed';

export interface PeerConnectionLike {
  readonly remoteDescription: RTCSessionDescription | null;
  readonly localDescription: RTCSessionDescription | null;
  readonly signalingState: RTCSignalingState;
  readonly iceConnectionState: RTCIceConnectionState;
  onnegotiationneeded: ((ev: Event) => unknown) | null;
  onicecandidate: ((ev: RTCPeerConnectionIceEvent) => unknown) | null;
  oniceconnectionstatechange: ((ev: Event) => unknown) | null;
  ontrack: ((ev: RTCTrackEvent) => unknown) | null;
  addTrack(track: MediaStreamTrack, ...streams: MediaStream[]): RTCRtpSender;
  getSenders(): RTCRtpSender[];
  setLocalDescription(description?: RTCLocalSessionDescriptionInit): Promise<void>;
  setRemoteDescription(description: RTCSessionDescriptionInit): Promise<void>;
  addIceCandidate(candidate?: RTCIceCandidateInit | null): Promise<void>;
  restartIce(): void;
  close(): void;
}

export interface WebRtcMeshDeps {
  getViewerId: () => string | null;
  getIceServers: () => RTCIceServer[];
  getLocalStream: () => MediaStream | null;
  sendSignal: (targetPlayerId: string, channel: string, signal: VoiceSignalPayload) => boolean;
  onPeerStatusChange: (peerId: string, status: VoicePeerConnStatus | null) => void;
  onRemoteStream: (peerId: string, stream: MediaStream) => void;
  onPeerRemoved: (peerId: string) => void;
  createPeerConnection?: (config: RTCConfiguration) => PeerConnectionLike;
}

interface PeerRuntime {
  pc: PeerConnectionLike;
  channel: string;
  isPolite: boolean;
  makingOffer: boolean;
  ignoreOffer: boolean;
  pendingCandidates: RTCIceCandidateInit[];
  signalQueue: Promise<void>;
  disconnectTimer: ReturnType<typeof setTimeout> | null;
  failedRestartTimer: ReturnType<typeof setTimeout> | null;
}

const DISCONNECT_RESTART_MS = 3_000;
const FAILED_POLITE_RESTART_MS = 1_500;

/**
 * Deterministic UTF-16 code-unit politeness comparison (locale-independent, strictly antisymmetric).
 */
export function isPolitePeer(localId: string, remoteId: string): boolean {
  return localId < remoteId;
}

/**
 * Framework-agnostic WebRTC full-mesh manager implementing single-path W3C Perfect Negotiation,
 * per-peer FIFO signal serialization, and trickle ICE candidate buffering.
 */
export class WebRtcMeshManager {
  private readonly peers = new Map<string, PeerRuntime>();

  constructor(private readonly deps: WebRtcMeshDeps) {}

  getPeerIds(): string[] {
    return Array.from(this.peers.keys());
  }

  getPeerPoliteness(remoteId: string): boolean | undefined {
    return this.peers.get(remoteId)?.isPolite;
  }

  ensurePeer(remoteId: string, channel: string): PeerRuntime {
    const existing = this.peers.get(remoteId);
    if (existing && existing.channel === channel) return existing;
    if (existing) this.removePeer(remoteId);

    const myId = this.deps.getViewerId() ?? '';
    const isPolite = isPolitePeer(myId, remoteId);
    const factory =
      this.deps.createPeerConnection ?? ((cfg: RTCConfiguration) => new RTCPeerConnection(cfg));
    const pc = factory({ iceServers: this.deps.getIceServers() });

    const rt: PeerRuntime = {
      pc,
      channel,
      isPolite,
      makingOffer: false,
      ignoreOffer: false,
      pendingCandidates: [],
      signalQueue: Promise.resolve(),
      disconnectTimer: null,
      failedRestartTimer: null,
    };

    this.peers.set(remoteId, rt);
    this.deps.onPeerStatusChange(remoteId, 'connecting');

    pc.onicecandidate = (ev) => {
      if (ev.candidate && this.peers.get(remoteId) === rt) {
        this.deps.sendSignal(remoteId, rt.channel, {
          kind: 'ice',
          candidate: ev.candidate.toJSON(),
        });
      }
    };

    // Single-path W3C Perfect Negotiation driven by negotiationneeded (no duplicate manual offer)
    pc.onnegotiationneeded = () => {
      if (this.peers.get(remoteId) !== rt) return;
      if (rt.makingOffer || pc.signalingState !== 'stable') return;
      // Let the impolite peer drive the initial offer to minimize glare on simultaneous join
      if (rt.isPolite && !pc.remoteDescription) return;
      void this.makeOffer(remoteId, rt);
    };

    pc.oniceconnectionstatechange = () => {
      if (this.peers.get(remoteId) !== rt) return;
      this.clearTimers(rt);
      const st = pc.iceConnectionState;
      if (st === 'connected' || st === 'completed') {
        this.deps.onPeerStatusChange(remoteId, 'connected');
      } else if (st === 'disconnected') {
        this.deps.onPeerStatusChange(remoteId, 'reconnecting');
        rt.disconnectTimer = setTimeout(() => {
          if (this.peers.get(remoteId) === rt && pc.iceConnectionState === 'disconnected') {
            this.safeRestartIce(pc);
          }
        }, DISCONNECT_RESTART_MS);
      } else if (st === 'failed') {
        this.deps.onPeerStatusChange(remoteId, 'failed');
        if (!rt.isPolite) {
          this.safeRestartIce(pc);
        } else {
          rt.failedRestartTimer = setTimeout(() => {
            if (this.peers.get(remoteId) === rt && pc.iceConnectionState === 'failed') {
              this.safeRestartIce(pc);
            }
          }, FAILED_POLITE_RESTART_MS);
        }
      }
    };

    pc.ontrack = (ev) => {
      if (this.peers.get(remoteId) !== rt) return;
      const remoteStream = ev.streams[0] ?? new MediaStream([ev.track]);
      this.deps.onRemoteStream(remoteId, remoteStream);
    };

    const localStream = this.deps.getLocalStream();
    if (localStream) {
      for (const track of localStream.getAudioTracks()) {
        pc.addTrack(track, localStream);
      }
    }

    return rt;
  }

  handleSignal(fromPlayerId: string, channel: string, signal: VoiceSignalPayload): Promise<void> {
    const rt = this.ensurePeer(fromPlayerId, channel);
    // Serialize all signaling mutations per peer in strict FIFO order
    const next = rt.signalQueue.then(async () => {
      if (this.peers.get(fromPlayerId) !== rt) return;
      await this.processSignal(fromPlayerId, rt, signal);
    });
    rt.signalQueue = next.catch(() => undefined);
    return rt.signalQueue;
  }

  reconcilePeers(desiredIds: ReadonlySet<string>, channel: string): void {
    for (const existingId of Array.from(this.peers.keys())) {
      const rt = this.peers.get(existingId);
      if (!desiredIds.has(existingId) || rt?.channel !== channel) {
        this.removePeer(existingId);
      }
    }
    for (const targetId of desiredIds) {
      if (!this.peers.has(targetId)) {
        this.ensurePeer(targetId, channel);
      }
    }
  }

  async replaceAudioTrack(newTrack: MediaStreamTrack): Promise<void> {
    for (const rt of this.peers.values()) {
      const sender = rt.pc.getSenders().find((s) => s.track?.kind === 'audio');
      if (sender) {
        await sender.replaceTrack(newTrack).catch(() => undefined);
      }
    }
  }

  removePeer(remoteId: string): void {
    const rt = this.peers.get(remoteId);
    if (!rt) return;
    this.peers.delete(remoteId);
    this.clearTimers(rt);
    try {
      rt.pc.onnegotiationneeded = null;
      rt.pc.onicecandidate = null;
      rt.pc.oniceconnectionstatechange = null;
      rt.pc.ontrack = null;
      rt.pc.close();
    } catch {
      // ignore close errors
    }
    this.deps.onPeerRemoved(remoteId);
    this.deps.onPeerStatusChange(remoteId, null);
  }

  clearAll(): void {
    for (const peerId of Array.from(this.peers.keys())) {
      this.removePeer(peerId);
    }
  }

  private async makeOffer(remoteId: string, rt: PeerRuntime): Promise<void> {
    const { pc } = rt;
    try {
      rt.makingOffer = true;
      await pc.setLocalDescription();
      if (
        this.peers.get(remoteId) === rt &&
        pc.localDescription?.sdp &&
        pc.localDescription.type === 'offer'
      ) {
        this.deps.sendSignal(remoteId, rt.channel, {
          kind: 'offer',
          sdp: pc.localDescription.sdp,
        });
      }
    } catch {
      // ignore transient negotiation errors
    } finally {
      rt.makingOffer = false;
    }
  }

  private async processSignal(
    fromPlayerId: string,
    rt: PeerRuntime,
    signal: VoiceSignalPayload,
  ): Promise<void> {
    const { pc } = rt;
    try {
      if (signal.kind === 'offer') {
        const offerCollision = rt.makingOffer || pc.signalingState !== 'stable';
        rt.ignoreOffer = !rt.isPolite && offerCollision;
        if (rt.ignoreOffer) return;

        await pc.setRemoteDescription({ type: 'offer', sdp: signal.sdp });
        await this.flushPendingCandidates(rt);
        await pc.setLocalDescription();
        if (pc.localDescription?.sdp && pc.localDescription.type === 'answer') {
          this.deps.sendSignal(fromPlayerId, rt.channel, {
            kind: 'answer',
            sdp: pc.localDescription.sdp,
          });
        }
      } else if (signal.kind === 'answer') {
        if (pc.signalingState !== 'have-local-offer') return;
        await pc.setRemoteDescription({ type: 'answer', sdp: signal.sdp });
        await this.flushPendingCandidates(rt);
      } else if (signal.kind === 'ice') {
        const candidate = signal.candidate as RTCIceCandidateInit;
        if (pc.remoteDescription) {
          await pc.addIceCandidate(candidate).catch(() => undefined);
        } else {
          rt.pendingCandidates.push(candidate);
        }
      }
    } catch {
      if (!rt.ignoreOffer) {
        this.deps.onPeerStatusChange(fromPlayerId, 'reconnecting');
      }
    }
  }

  private async flushPendingCandidates(rt: PeerRuntime): Promise<void> {
    const queued = rt.pendingCandidates.splice(0);
    for (const candidate of queued) {
      await rt.pc.addIceCandidate(candidate).catch(() => undefined);
    }
  }

  private clearTimers(rt: PeerRuntime): void {
    if (rt.disconnectTimer !== null) {
      clearTimeout(rt.disconnectTimer);
      rt.disconnectTimer = null;
    }
    if (rt.failedRestartTimer !== null) {
      clearTimeout(rt.failedRestartTimer);
      rt.failedRestartTimer = null;
    }
  }

  private safeRestartIce(pc: PeerConnectionLike): void {
    try {
      pc.restartIce();
    } catch {
      // ignore
    }
  }
}
