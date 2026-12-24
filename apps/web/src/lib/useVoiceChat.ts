import { useCallback, useEffect, useRef, useState } from 'react';
import {
  makeVoiceDmChannel,
  type VoicePeerState,
  type VoiceSignalPayload,
} from '@meepletable/engine';
import { api } from './api';
import { playVoiceJoin, playVoiceLeave, playVoiceRing } from './sound';
import type { IncomingVoiceInvite, VoiceSignalEvent } from './useRoomSocket';

export type VoicePeerConnStatus = 'connecting' | 'connected' | 'reconnecting' | 'failed';

export interface VoiceAudioInputDevice {
  deviceId: string;
  label: string;
}

export interface VoiceController {
  joined: boolean;
  joining: boolean;
  activeChannel: string;
  muted: boolean;
  deafened: boolean;
  pttEnabled: boolean;
  pttActive: boolean;
  error: string | null;
  notice: string | null;
  voicePeers: VoicePeerState[];
  speakingIds: Record<string, boolean>;
  peerStatuses: Record<string, VoicePeerConnStatus>;
  peerVolumes: Record<string, number>;
  peerLocalMuted: Record<string, boolean>;
  audioInputs: VoiceAudioInputDevice[];
  selectedInputId: string;
  incomingInvite: IncomingVoiceInvite | null;
  mixerOpen: boolean;
  setMixerOpen: (open: boolean) => void;
  join: (channel?: string) => Promise<void>;
  leave: () => void;
  switchChannel: (channel: string) => Promise<void>;
  toggleMute: () => void;
  toggleDeafen: () => void;
  setPushToTalk: (enabled: boolean) => void;
  setPttHeld: (held: boolean) => void;
  setPeerVolume: (peerId: string, volume: number) => void;
  togglePeerLocalMute: (peerId: string) => void;
  selectInputDevice: (deviceId: string) => Promise<void>;
  callPeer1on1: (targetPlayerId: string) => Promise<void>;
  acceptInvite: () => Promise<void>;
  declineInvite: () => void;
  clearError: () => void;
  clearNotice: () => void;
}

interface PeerRuntime {
  pc: RTCPeerConnection;
  channel: string;
  isPolite: boolean;
  makingOffer: boolean;
  ignoreOffer: boolean;
  pendingCandidates: RTCIceCandidateInit[];
  audioEl: HTMLAudioElement;
  gainNode: GainNode | null;
  analyser: AnalyserNode | null;
  sourceNode: MediaStreamAudioSourceNode | null;
  disconnectTimer: number | null;
}

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

const VAD_THRESHOLD = 0.032;

function isTypingTarget(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return (el as HTMLElement).isContentEditable;
}

function getAudioContextCtor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ||
    null
  );
}

export function useVoiceChat(params: {
  roomCode: string | null;
  viewerId: string | null;
  connected: boolean;
  voicePeers: VoicePeerState[];
  incomingInvite: IncomingVoiceInvite | null;
  voiceNotice: string | null;
  sendVoiceJoin: (channel: string, muted?: boolean, deafened?: boolean) => boolean;
  sendVoiceLeave: () => boolean;
  sendVoiceUpdate: (patch: { channel?: string; muted?: boolean; deafened?: boolean }) => boolean;
  sendVoiceSignal: (
    targetPlayerId: string,
    channel: string,
    signal: VoiceSignalPayload,
  ) => boolean;
  sendVoiceInvite: (targetPlayerId: string) => boolean;
  sendVoiceInviteResponse: (fromPlayerId: string, accept: boolean) => boolean;
  setVoiceSignalHandler: (handler: ((msg: VoiceSignalEvent) => void) | null) => void;
  clearVoiceInvite: () => void;
  clearVoiceNotice: () => void;
}): VoiceController {
  const {
    roomCode,
    viewerId,
    connected,
    voicePeers,
    incomingInvite,
    voiceNotice,
    sendVoiceJoin,
    sendVoiceLeave,
    sendVoiceUpdate,
    sendVoiceSignal,
    sendVoiceInvite,
    sendVoiceInviteResponse,
    setVoiceSignalHandler,
    clearVoiceInvite,
    clearVoiceNotice,
  } = params;

  const [joined, setJoined] = useState(false);
  const [joining, setJoining] = useState(false);
  const [activeChannel, setActiveChannel] = useState('table');
  const [muted, setMuted] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const [pttEnabled, setPttEnabled] = useState(false);
  const [pttActive, setPttActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [speakingIds, setSpeakingIds] = useState<Record<string, boolean>>({});
  const [peerStatuses, setPeerStatuses] = useState<Record<string, VoicePeerConnStatus>>({});
  const [peerVolumes, setPeerVolumes] = useState<Record<string, number>>({});
  const [peerLocalMuted, setPeerLocalMuted] = useState<Record<string, boolean>>({});
  const [audioInputs, setAudioInputs] = useState<VoiceAudioInputDevice[]>([]);
  const [selectedInputId, setSelectedInputId] = useState('');
  const [mixerOpen, setMixerOpen] = useState(false);

  const localStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const localAnalyserRef = useRef<AnalyserNode | null>(null);
  const localSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const iceServersRef = useRef<RTCIceServer[]>(DEFAULT_ICE_SERVERS);
  const peersRef = useRef<Map<string, PeerRuntime>>(new Map());
  const prevConnectedRef = useRef(connected);
  const prevInviteIdRef = useRef<number | null>(null);

  const joinedRef = useRef(joined);
  const channelRef = useRef(activeChannel);
  const mutedRef = useRef(muted);
  const deafenedRef = useRef(deafened);
  const pttEnabledRef = useRef(pttEnabled);
  const pttActiveRef = useRef(pttActive);
  const peerVolumesRef = useRef(peerVolumes);
  const peerLocalMutedRef = useRef(peerLocalMuted);
  const viewerIdRef = useRef(viewerId);

  joinedRef.current = joined;
  channelRef.current = activeChannel;
  mutedRef.current = muted;
  deafenedRef.current = deafened;
  pttEnabledRef.current = pttEnabled;
  pttActiveRef.current = pttActive;
  peerVolumesRef.current = peerVolumes;
  peerLocalMutedRef.current = peerLocalMuted;
  viewerIdRef.current = viewerId;

  const applyLocalMicEnabled = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const shouldTransmit =
      !mutedRef.current &&
      !deafenedRef.current &&
      (!pttEnabledRef.current || pttActiveRef.current);
    for (const track of stream.getAudioTracks()) {
      track.enabled = shouldTransmit;
    }
  }, []);

  const applyRemoteAudioVolume = useCallback((peerId: string, rt: PeerRuntime) => {
    const isSilenced = deafenedRef.current || Boolean(peerLocalMutedRef.current[peerId]);
    const vol = Math.max(0, Math.min(1.5, peerVolumesRef.current[peerId] ?? 1));
    if (rt.gainNode) {
      rt.audioEl.muted = isSilenced;
      rt.gainNode.gain.value = isSilenced ? 0 : vol;
    } else {
      rt.audioEl.muted = isSilenced;
      rt.audioEl.volume = isSilenced ? 0 : Math.min(1, vol);
    }
  }, []);

  const cleanupPeer = useCallback((peerId: string) => {
    const rt = peersRef.current.get(peerId);
    if (!rt) return;
    peersRef.current.delete(peerId);
    if (rt.disconnectTimer !== null) {
      window.clearTimeout(rt.disconnectTimer);
    }
    try {
      rt.pc.onnegotiationneeded = null;
      rt.pc.onicecandidate = null;
      rt.pc.oniceconnectionstatechange = null;
      rt.pc.ontrack = null;
      rt.pc.close();
    } catch {
      // ignore close errors
    }
    try {
      rt.sourceNode?.disconnect();
      rt.gainNode?.disconnect();
      rt.analyser?.disconnect();
    } catch {
      // ignore Web Audio disconnect errors
    }
    try {
      rt.audioEl.pause();
      rt.audioEl.srcObject = null;
      rt.audioEl.remove();
    } catch {
      // ignore DOM cleanup errors
    }
    setPeerStatuses((prev) => {
      if (!(peerId in prev)) return prev;
      const next = { ...prev };
      delete next[peerId];
      return next;
    });
  }, []);

  const teardownAll = useCallback(() => {
    for (const pid of Array.from(peersRef.current.keys())) {
      cleanupPeer(pid);
    }
    try {
      localSourceRef.current?.disconnect();
      localAnalyserRef.current?.disconnect();
    } catch {
      // ignore
    }
    localSourceRef.current = null;
    localAnalyserRef.current = null;
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getTracks()) {
        track.stop();
      }
      localStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    setSpeakingIds({});
    setPeerStatuses({});
  }, [cleanupPeer]);

  const ensureAudioContext = useCallback((): AudioContext | null => {
    if (audioCtxRef.current) {
      if (audioCtxRef.current.state === 'suspended') {
        void audioCtxRef.current.resume().catch(() => undefined);
      }
      return audioCtxRef.current;
    }
    const Ctor = getAudioContextCtor();
    if (!Ctor) return null;
    try {
      const ctx = new Ctor();
      audioCtxRef.current = ctx;
      return ctx;
    } catch {
      return null;
    }
  }, []);

  const refreshDevices = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const mics = list
        .filter((d) => d.kind === 'audioinput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Microphone ${idx + 1}`,
        }));
      setAudioInputs(mics);
      if (mics.length > 0) {
        setSelectedInputId((cur) => cur || mics[0]!.deviceId);
      }
    } catch {
      // ignore device enumeration errors
    }
  }, []);

  const attachLocalAnalyser = useCallback(
    (stream: MediaStream) => {
      const ctx = ensureAudioContext();
      if (!ctx) return;
      try {
        localSourceRef.current?.disconnect();
        localAnalyserRef.current?.disconnect();
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        // Never connect local mic source to ctx.destination (avoids feedback echo)
        localSourceRef.current = src;
        localAnalyserRef.current = analyser;
      } catch {
        // ignore analyser errors
      }
    },
    [ensureAudioContext],
  );

  const createPeerConnection = useCallback(
    (remoteId: string, channel: string): PeerRuntime => {
      const existing = peersRef.current.get(remoteId);
      if (existing && existing.channel === channel) return existing;
      if (existing) cleanupPeer(remoteId);

      const myId = viewerIdRef.current ?? '';
      const isPolite = myId.localeCompare(remoteId) < 0;
      const pc = new RTCPeerConnection({ iceServers: iceServersRef.current });

      const audioEl = document.createElement('audio');
      audioEl.autoplay = true;
      audioEl.setAttribute('playsinline', 'true');
      audioEl.style.display = 'none';
      document.body.appendChild(audioEl);

      const rt: PeerRuntime = {
        pc,
        channel,
        isPolite,
        makingOffer: false,
        ignoreOffer: false,
        pendingCandidates: [],
        audioEl,
        gainNode: null,
        analyser: null,
        sourceNode: null,
        disconnectTimer: null,
      };
      peersRef.current.set(remoteId, rt);
      setPeerStatuses((prev) => ({ ...prev, [remoteId]: 'connecting' }));

      const localStream = localStreamRef.current;
      if (localStream) {
        for (const track of localStream.getAudioTracks()) {
          pc.addTrack(track, localStream);
        }
      }

      pc.onicecandidate = (ev) => {
        if (ev.candidate && peersRef.current.get(remoteId) === rt) {
          sendVoiceSignal(remoteId, rt.channel, {
            kind: 'ice',
            candidate: ev.candidate.toJSON(),
          });
        }
      };

      pc.onnegotiationneeded = async () => {
        if (peersRef.current.get(remoteId) !== rt) return;
        // Let the impolite peer drive initial negotiation to minimize glare
        if (rt.isPolite && !pc.remoteDescription) return;
        try {
          rt.makingOffer = true;
          await pc.setLocalDescription();
          if (pc.localDescription?.sdp && pc.localDescription.type === 'offer') {
            sendVoiceSignal(remoteId, rt.channel, {
              kind: 'offer',
              sdp: pc.localDescription.sdp,
            });
          }
        } catch {
          // ignore transient negotiation errors
        } finally {
          rt.makingOffer = false;
        }
      };

      pc.oniceconnectionstatechange = () => {
        if (peersRef.current.get(remoteId) !== rt) return;
        const st = pc.iceConnectionState;
        if (rt.disconnectTimer !== null) {
          window.clearTimeout(rt.disconnectTimer);
          rt.disconnectTimer = null;
        }
        if (st === 'connected' || st === 'completed') {
          setPeerStatuses((prev) => ({ ...prev, [remoteId]: 'connected' }));
        } else if (st === 'disconnected') {
          setPeerStatuses((prev) => ({ ...prev, [remoteId]: 'reconnecting' }));
          rt.disconnectTimer = window.setTimeout(() => {
            if (peersRef.current.get(remoteId) === rt && pc.iceConnectionState === 'disconnected') {
              try {
                pc.restartIce();
              } catch {
                // ignore
              }
            }
          }, 3000);
        } else if (st === 'failed') {
          setPeerStatuses((prev) => ({ ...prev, [remoteId]: 'failed' }));
          if (!rt.isPolite) {
            try {
              pc.restartIce();
            } catch {
              // ignore
            }
          }
        }
      };

      pc.ontrack = (ev) => {
        if (peersRef.current.get(remoteId) !== rt) return;
        const remoteStream = ev.streams[0] ?? new MediaStream([ev.track]);
        const ctx = ensureAudioContext();
        if (ctx) {
          try {
            rt.sourceNode?.disconnect();
            rt.gainNode?.disconnect();
            rt.analyser?.disconnect();
            const src = ctx.createMediaStreamSource(remoteStream);
            const gain = ctx.createGain();
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 256;
            src.connect(analyser);
            analyser.connect(gain);
            gain.connect(ctx.destination);
            rt.sourceNode = src;
            rt.gainNode = gain;
            rt.analyser = analyser;
            // Mute raw <audio> element when routed via Web Audio GainNode to prevent double playback
            rt.audioEl.srcObject = remoteStream;
            rt.audioEl.volume = 0;
            applyRemoteAudioVolume(remoteId, rt);
            void rt.audioEl.play().catch(() => undefined);
            return;
          } catch {
            // Fall through to plain HTMLAudioElement playback
          }
        }
        rt.audioEl.srcObject = remoteStream;
        applyRemoteAudioVolume(remoteId, rt);
        void rt.audioEl.play().catch(() => undefined);
      };

      // Trigger initial offer explicitly if impolite
      if (!isPolite && localStream) {
        void (async () => {
          try {
            rt.makingOffer = true;
            await pc.setLocalDescription();
            if (
              peersRef.current.get(remoteId) === rt &&
              pc.localDescription?.sdp &&
              pc.localDescription.type === 'offer'
            ) {
              sendVoiceSignal(remoteId, rt.channel, {
                kind: 'offer',
                sdp: pc.localDescription.sdp,
              });
            }
          } catch {
            // ignore
          } finally {
            rt.makingOffer = false;
          }
        })();
      }

      return rt;
    },
    [applyRemoteAudioVolume, cleanupPeer, ensureAudioContext, sendVoiceSignal],
  );

  // Route incoming WebRTC signals directly via ref handler (Perfect Negotiation)
  useEffect(() => {
    setVoiceSignalHandler((msg) => {
      if (!joinedRef.current || msg.channel !== channelRef.current) return;
      const rt = createPeerConnection(msg.fromPlayerId, msg.channel);
      const { pc } = rt;

      void (async () => {
        try {
          if (msg.signal.kind === 'offer') {
            const offerCollision = rt.makingOffer || pc.signalingState !== 'stable';
            rt.ignoreOffer = !rt.isPolite && offerCollision;
            if (rt.ignoreOffer) return;
            await pc.setRemoteDescription({ type: 'offer', sdp: msg.signal.sdp });
            const queued = rt.pendingCandidates.splice(0);
            for (const c of queued) {
              await pc.addIceCandidate(c).catch(() => undefined);
            }
            await pc.setLocalDescription();
            if (pc.localDescription?.sdp && pc.localDescription.type === 'answer') {
              sendVoiceSignal(msg.fromPlayerId, rt.channel, {
                kind: 'answer',
                sdp: pc.localDescription.sdp,
              });
            }
          } else if (msg.signal.kind === 'answer') {
            await pc.setRemoteDescription({ type: 'answer', sdp: msg.signal.sdp });
            const queued = rt.pendingCandidates.splice(0);
            for (const c of queued) {
              await pc.addIceCandidate(c).catch(() => undefined);
            }
          } else if (msg.signal.kind === 'ice') {
            const candidate = msg.signal.candidate as RTCIceCandidateInit;
            if (pc.remoteDescription) {
              await pc.addIceCandidate(candidate).catch(() => undefined);
            } else {
              rt.pendingCandidates.push(candidate);
            }
          }
        } catch {
          if (!rt.ignoreOffer) {
            setPeerStatuses((prev) => ({ ...prev, [msg.fromPlayerId]: 'reconnecting' }));
          }
        }
      })();
    });

    return () => setVoiceSignalHandler(null);
  }, [createPeerConnection, sendVoiceSignal, setVoiceSignalHandler]);

  // Sync peer mesh with active channel presence + handle server-side team switch eviction
  useEffect(() => {
    if (!joined || !viewerId) return;

    const myServerEntry = voicePeers.find((p) => p.playerId === viewerId);
    if (myServerEntry && myServerEntry.channel !== activeChannel) {
      setActiveChannel(myServerEntry.channel);
      return;
    }

    const desiredIds = new Set(
      voicePeers
        .filter((p) => p.channel === activeChannel && p.playerId !== viewerId)
        .map((p) => p.playerId),
    );

    for (const existingId of Array.from(peersRef.current.keys())) {
      const rt = peersRef.current.get(existingId);
      if (!desiredIds.has(existingId) || rt?.channel !== activeChannel) {
        cleanupPeer(existingId);
      }
    }

    for (const targetId of desiredIds) {
      if (!peersRef.current.has(targetId)) {
        createPeerConnection(targetId, activeChannel);
      }
    }
  }, [activeChannel, cleanupPeer, createPeerConnection, joined, viewerId, voicePeers]);

  // Re-register voice presence after transient WS reconnect
  useEffect(() => {
    if (connected && !prevConnectedRef.current && joinedRef.current) {
      sendVoiceJoin(channelRef.current, mutedRef.current || deafenedRef.current, deafenedRef.current);
    }
    prevConnectedRef.current = connected;
  }, [connected, sendVoiceJoin]);

  // Play soft ring when a new 1-on-1 voice invite arrives
  useEffect(() => {
    if (incomingInvite && incomingInvite.id !== prevInviteIdRef.current) {
      prevInviteIdRef.current = incomingInvite.id;
      playVoiceRing();
    }
  }, [incomingInvite]);

  // Tear down cleanly on room leave or unmount
  useEffect(() => {
    return () => {
      if (joinedRef.current) {
        sendVoiceLeave();
      }
      teardownAll();
    };
  }, [roomCode, sendVoiceLeave, teardownAll]);

  // Reset React state when roomCode changes
  useEffect(() => {
    setJoined(false);
    setJoining(false);
    setActiveChannel('table');
    setMuted(false);
    setDeafened(false);
    setPttActive(false);
    setMixerOpen(false);
    setError(null);
  }, [roomCode]);

  // Apply mute/deafen/PTT changes to tracks & remote gain nodes
  useEffect(() => {
    applyLocalMicEnabled();
  }, [muted, deafened, pttEnabled, pttActive, applyLocalMicEnabled]);

  useEffect(() => {
    for (const [peerId, rt] of peersRef.current) {
      applyRemoteAudioVolume(peerId, rt);
    }
  }, [deafened, peerVolumes, peerLocalMuted, applyRemoteAudioVolume]);

  // Poll RMS energy for speaking detection (VAD) at ~10 Hz
  useEffect(() => {
    if (!joined) return undefined;
    const buf = new Uint8Array(128);
    const readRms = (analyser: AnalyserNode | null): number => {
      if (!analyser) return 0;
      analyser.getByteTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) {
        const norm = (buf[i]! - 128) / 128;
        sum += norm * norm;
      }
      return Math.sqrt(sum / buf.length);
    };

    const timer = window.setInterval(() => {
      const next: Record<string, boolean> = {};
      const myId = viewerIdRef.current;
      const localTx =
        !mutedRef.current &&
        !deafenedRef.current &&
        (!pttEnabledRef.current || pttActiveRef.current);
      if (myId && localTx && readRms(localAnalyserRef.current) > VAD_THRESHOLD) {
        next[myId] = true;
      }
      if (!deafenedRef.current) {
        for (const [peerId, rt] of peersRef.current) {
          if (peerLocalMutedRef.current[peerId]) continue;
          if (readRms(rt.analyser) > VAD_THRESHOLD) {
            next[peerId] = true;
          }
        }
      }
      setSpeakingIds((prev) => {
        const pk = Object.keys(prev);
        const nk = Object.keys(next);
        if (pk.length === nk.length && nk.every((k) => prev[k])) return prev;
        return next;
      });
    }, 100);

    return () => window.clearInterval(timer);
  }, [joined]);

  const join = useCallback(
    async (channel = 'table') => {
      if (!viewerIdRef.current || !roomCode) return;
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setError('Voice chat requires a browser with microphone support (HTTPS).');
        return;
      }
      setJoining(true);
      setError(null);
      try {
        // Fetch STUN/TURN config in parallel with microphone prompt
        const [stream, iceCfg] = await Promise.all([
          navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
              ...(selectedInputId ? { deviceId: { ideal: selectedInputId } } : {}),
            },
          }),
          api.getVoiceConfig().catch(() => ({ iceServers: DEFAULT_ICE_SERVERS })),
        ]);

        iceServersRef.current =
          iceCfg.iceServers?.length > 0 ? iceCfg.iceServers : DEFAULT_ICE_SERVERS;
        localStreamRef.current = stream;
        attachLocalAnalyser(stream);
        void refreshDevices();

        setActiveChannel(channel);
        setJoined(true);
        joinedRef.current = true;
        channelRef.current = channel;
        applyLocalMicEnabled();

        sendVoiceJoin(channel, mutedRef.current || deafenedRef.current, deafenedRef.current);
        playVoiceJoin();
      } catch (err) {
        const message =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Microphone permission denied. Allow mic access in your browser settings to join voice.'
            : err instanceof Error && err.name === 'NotFoundError'
              ? 'No microphone detected on this device.'
              : 'Could not start voice chat. Check your microphone and try again.';
        setError(message);
      } finally {
        setJoining(false);
      }
    },
    [
      applyLocalMicEnabled,
      attachLocalAnalyser,
      refreshDevices,
      roomCode,
      selectedInputId,
      sendVoiceJoin,
    ],
  );

  const leave = useCallback(() => {
    if (joinedRef.current) {
      sendVoiceLeave();
      playVoiceLeave();
    }
    teardownAll();
    setJoined(false);
    joinedRef.current = false;
    setActiveChannel('table');
    channelRef.current = 'table';
    setPttActive(false);
    setMixerOpen(false);
  }, [sendVoiceLeave, teardownAll]);

  const switchChannel = useCallback(
    async (channel: string) => {
      if (!joinedRef.current) {
        await join(channel);
        return;
      }
      if (channel === channelRef.current) return;
      for (const pid of Array.from(peersRef.current.keys())) {
        cleanupPeer(pid);
      }
      setActiveChannel(channel);
      channelRef.current = channel;
      sendVoiceUpdate({ channel });
    },
    [cleanupPeer, join, sendVoiceUpdate],
  );

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      const nextDeafened = next ? deafenedRef.current : false;
      if (nextDeafened !== deafenedRef.current) {
        setDeafened(nextDeafened);
        deafenedRef.current = nextDeafened;
      }
      mutedRef.current = next;
      applyLocalMicEnabled();
      if (joinedRef.current) {
        sendVoiceUpdate({ muted: next || nextDeafened, deafened: nextDeafened });
      }
      return next;
    });
  }, [applyLocalMicEnabled, sendVoiceUpdate]);

  const toggleDeafen = useCallback(() => {
    setDeafened((prev) => {
      const next = !prev;
      deafenedRef.current = next;
      applyLocalMicEnabled();
      if (joinedRef.current) {
        sendVoiceUpdate({ muted: next || mutedRef.current, deafened: next });
      }
      return next;
    });
  }, [applyLocalMicEnabled, sendVoiceUpdate]);

  const setPushToTalk = useCallback(
    (enabled: boolean) => {
      setPttEnabled(enabled);
      pttEnabledRef.current = enabled;
      if (!enabled) {
        setPttActive(false);
        pttActiveRef.current = false;
      }
      applyLocalMicEnabled();
    },
    [applyLocalMicEnabled],
  );

  const setPttHeld = useCallback(
    (held: boolean) => {
      setPttActive(held);
      pttActiveRef.current = held;
      applyLocalMicEnabled();
    },
    [applyLocalMicEnabled],
  );

  const setPeerVolume = useCallback((peerId: string, volume: number) => {
    const clamped = Math.max(0, Math.min(1.5, volume));
    setPeerVolumes((prev) => ({ ...prev, [peerId]: clamped }));
  }, []);

  const togglePeerLocalMute = useCallback((peerId: string) => {
    setPeerLocalMuted((prev) => ({ ...prev, [peerId]: !prev[peerId] }));
  }, []);

  const selectInputDevice = useCallback(
    async (deviceId: string) => {
      setSelectedInputId(deviceId);
      if (!joinedRef.current || !navigator.mediaDevices?.getUserMedia) return;
      try {
        const nextStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            deviceId: { exact: deviceId },
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        const newTrack = nextStream.getAudioTracks()[0];
        if (!newTrack) return;
        const oldStream = localStreamRef.current;
        localStreamRef.current = nextStream;
        applyLocalMicEnabled();
        attachLocalAnalyser(nextStream);
        for (const rt of peersRef.current.values()) {
          const sender = rt.pc.getSenders().find((s) => s.track?.kind === 'audio');
          if (sender) {
            await sender.replaceTrack(newTrack).catch(() => undefined);
          }
        }
        if (oldStream) {
          for (const t of oldStream.getTracks()) {
            t.stop();
          }
        }
      } catch {
        setError('Could not switch microphone device.');
      }
    },
    [applyLocalMicEnabled, attachLocalAnalyser],
  );

  const callPeer1on1 = useCallback(
    async (targetPlayerId: string) => {
      const myId = viewerIdRef.current;
      if (!myId || targetPlayerId === myId) return;
      const dmChannel = makeVoiceDmChannel(myId, targetPlayerId);
      await switchChannel(dmChannel);
      sendVoiceInvite(targetPlayerId);
      setMixerOpen(true);
    },
    [sendVoiceInvite, switchChannel],
  );

  const acceptInvite = useCallback(async () => {
    if (!incomingInvite) return;
    const { fromPlayerId, channel } = incomingInvite;
    clearVoiceInvite();
    sendVoiceInviteResponse(fromPlayerId, true);
    await switchChannel(channel);
    setMixerOpen(true);
  }, [clearVoiceInvite, incomingInvite, sendVoiceInviteResponse, switchChannel]);

  const declineInvite = useCallback(() => {
    if (!incomingInvite) return;
    sendVoiceInviteResponse(incomingInvite.fromPlayerId, false);
    clearVoiceInvite();
  }, [clearVoiceInvite, incomingInvite, sendVoiceInviteResponse]);

  // Keyboard shortcuts: M to toggle mute, hold Space for Push-to-Talk
  useEffect(() => {
    if (!joined) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget(document.activeElement)) return;
      if (e.code === 'KeyM' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        toggleMute();
      } else if (e.code === 'Space' && pttEnabledRef.current && !e.repeat) {
        e.preventDefault();
        setPttHeld(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' && pttEnabledRef.current) {
        setPttHeld(false);
      }
    };
    const onBlur = () => {
      if (pttEnabledRef.current && pttActiveRef.current) {
        setPttHeld(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [joined, setPttHeld, toggleMute]);

  return {
    joined,
    joining,
    activeChannel,
    muted,
    deafened,
    pttEnabled,
    pttActive,
    error,
    notice: voiceNotice,
    voicePeers,
    speakingIds,
    peerStatuses,
    peerVolumes,
    peerLocalMuted,
    audioInputs,
    selectedInputId,
    incomingInvite,
    mixerOpen,
    setMixerOpen,
    join,
    leave,
    switchChannel,
    toggleMute,
    toggleDeafen,
    setPushToTalk,
    setPttHeld,
    setPeerVolume,
    togglePeerLocalMute,
    selectInputDevice,
    callPeer1on1,
    acceptInvite,
    declineInvite,
    clearError: () => setError(null),
    clearNotice: clearVoiceNotice,
  };
}
