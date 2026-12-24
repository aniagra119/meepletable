const VAD_THRESHOLD = 0.032;

interface RemoteAudioSlot {
  audioEl: HTMLAudioElement;
  sourceNode: MediaStreamAudioSourceNode | null;
  gainNode: GainNode | null;
  analyser: AnalyserNode | null;
}

function getAudioContextCtor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ||
    null
  );
}

/**
 * Pure Web Audio DSP, per-peer GainNode mixer, and RMS voice-activity detector (VAD).
 *
 * iOS Safari note: `HTMLAudioElement.volume` is read-only (1.0), so whenever a remote
 * stream is routed through `GainNode -> AudioContext.destination`, the backing `<audio>`
 * element stays unconditionally `muted = true` (preventing double playback and broken sliders)
 * while still calling `.play()` to keep Chromium WebRTC decoding active.
 */
export class VoiceAudioEngine {
  private audioCtx: AudioContext | null = null;
  private localSource: MediaStreamAudioSourceNode | null = null;
  private localAnalyser: AnalyserNode | null = null;
  private readonly remoteSlots = new Map<string, RemoteAudioSlot>();
  private readonly rmsBuffer = new Uint8Array(128);

  ensureContext(): AudioContext | null {
    if (this.audioCtx) {
      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume().catch(() => undefined);
      }
      return this.audioCtx;
    }
    const Ctor = getAudioContextCtor();
    if (!Ctor) return null;
    try {
      this.audioCtx = new Ctor();
      return this.audioCtx;
    } catch {
      return null;
    }
  }

  attachLocalStream(stream: MediaStream): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      this.localSource?.disconnect();
      this.localAnalyser?.disconnect();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      // Never connect local mic source to ctx.destination (avoids feedback echo)
      this.localSource = src;
      this.localAnalyser = analyser;
    } catch {
      // ignore analyser errors
    }
  }

  attachRemoteStream(
    peerId: string,
    stream: MediaStream,
    volume: number,
    deafened: boolean,
    peerMuted: boolean,
  ): void {
    let slot = this.remoteSlots.get(peerId);
    if (!slot) {
      const audioEl = document.createElement('audio');
      audioEl.autoplay = true;
      audioEl.setAttribute('playsinline', 'true');
      audioEl.style.display = 'none';
      document.body.appendChild(audioEl);
      slot = { audioEl, sourceNode: null, gainNode: null, analyser: null };
      this.remoteSlots.set(peerId, slot);
    }

    const ctx = this.ensureContext();
    if (ctx) {
      try {
        slot.sourceNode?.disconnect();
        slot.gainNode?.disconnect();
        slot.analyser?.disconnect();
        const src = ctx.createMediaStreamSource(stream);
        const gain = ctx.createGain();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        analyser.connect(gain);
        gain.connect(ctx.destination);
        slot.sourceNode = src;
        slot.gainNode = gain;
        slot.analyser = analyser;
        slot.audioEl.srcObject = stream;
        // Keep raw <audio> muted unconditionally when Web Audio GainNode handles playback
        slot.audioEl.muted = true;
        slot.audioEl.volume = 0;
        this.applyPeerVolume(peerId, volume, deafened, peerMuted);
        void slot.audioEl.play().catch(() => undefined);
        return;
      } catch {
        slot.sourceNode = null;
        slot.gainNode = null;
        slot.analyser = null;
      }
    }

    slot.audioEl.srcObject = stream;
    this.applyPeerVolume(peerId, volume, deafened, peerMuted);
    void slot.audioEl.play().catch(() => undefined);
  }

  applyPeerVolume(
    peerId: string,
    volume: number,
    deafened: boolean,
    peerMuted: boolean,
  ): void {
    const slot = this.remoteSlots.get(peerId);
    if (!slot) return;
    const isSilenced = deafened || peerMuted;
    const vol = Math.max(0, Math.min(1.5, volume));
    if (slot.gainNode) {
      slot.audioEl.muted = true;
      slot.gainNode.gain.value = isSilenced ? 0 : vol;
    } else {
      slot.audioEl.muted = isSilenced;
      slot.audioEl.volume = isSilenced ? 0 : Math.min(1, vol);
    }
  }

  applyAllVolumes(
    deafened: boolean,
    volumes: Record<string, number>,
    localMuted: Record<string, boolean>,
  ): void {
    for (const peerId of this.remoteSlots.keys()) {
      this.applyPeerVolume(
        peerId,
        volumes[peerId] ?? 1,
        deafened,
        Boolean(localMuted[peerId]),
      );
    }
  }

  sampleSpeakingIds(
    localId: string | null,
    localTx: boolean,
    deafened: boolean,
    peerLocalMuted: Record<string, boolean>,
  ): Record<string, boolean> {
    const next: Record<string, boolean> = {};
    if (localId && localTx && this.readRms(this.localAnalyser) > VAD_THRESHOLD) {
      next[localId] = true;
    }
    if (!deafened) {
      for (const [peerId, slot] of this.remoteSlots) {
        if (peerLocalMuted[peerId]) continue;
        if (this.readRms(slot.analyser) > VAD_THRESHOLD) {
          next[peerId] = true;
        }
      }
    }
    return next;
  }

  detachPeer(peerId: string): void {
    const slot = this.remoteSlots.get(peerId);
    if (!slot) return;
    this.remoteSlots.delete(peerId);
    try {
      slot.sourceNode?.disconnect();
      slot.gainNode?.disconnect();
      slot.analyser?.disconnect();
    } catch {
      // ignore disconnect errors
    }
    try {
      slot.audioEl.pause();
      slot.audioEl.srcObject = null;
      slot.audioEl.remove();
    } catch {
      // ignore DOM cleanup errors
    }
  }

  dispose(): void {
    for (const peerId of Array.from(this.remoteSlots.keys())) {
      this.detachPeer(peerId);
    }
    try {
      this.localSource?.disconnect();
      this.localAnalyser?.disconnect();
    } catch {
      // ignore
    }
    this.localSource = null;
    this.localAnalyser = null;
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => undefined);
      this.audioCtx = null;
    }
  }

  private readRms(analyser: AnalyserNode | null): number {
    if (!analyser) return 0;
    analyser.getByteTimeDomainData(this.rmsBuffer);
    let sum = 0;
    for (let i = 0; i < this.rmsBuffer.length; i++) {
      const norm = (this.rmsBuffer[i]! - 128) / 128;
      sum += norm * norm;
    }
    return Math.sqrt(sum / this.rmsBuffer.length);
  }
}
