import { useCallback, useEffect, useRef, useState } from 'react';
import {
  makeVoiceDmChannel,
  type VoicePeerState,
  type VoiceSignalPayload,
} from '@meepletable/engine';
import { api } from './api';
import { playVoiceJoin, playVoiceLeave, playVoiceRing } from './sound';
import type { IncomingVoiceInvite, VoiceSignalEvent } from './useRoomSocket';
import { VoiceAudioEngine } from './voice/VoiceAudioEngine';
import { type VoicePeerConnStatus, WebRtcMeshManager } from './voice/WebRtcMeshManager';

export type { VoicePeerConnStatus };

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

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

function isTypingTarget(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return (el as HTMLElement).isContentEditable;
}

export function useVoiceChat(params: {
  roomCode: string | null;
  viewerId: string | null;
  token: string | null;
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
    token,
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
  const iceServersRef = useRef<RTCIceServer[]>(DEFAULT_ICE_SERVERS);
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
  const tokenRef = useRef(token);
  const sendVoiceSignalRef = useRef(sendVoiceSignal);

  joinedRef.current = joined;
  channelRef.current = activeChannel;
  mutedRef.current = muted;
  deafenedRef.current = deafened;
  pttEnabledRef.current = pttEnabled;
  pttActiveRef.current = pttActive;
  peerVolumesRef.current = peerVolumes;
  peerLocalMutedRef.current = peerLocalMuted;
  viewerIdRef.current = viewerId;
  tokenRef.current = token;
  sendVoiceSignalRef.current = sendVoiceSignal;

  const audioEngineRef = useRef<VoiceAudioEngine | null>(null);
  if (!audioEngineRef.current) {
    audioEngineRef.current = new VoiceAudioEngine();
  }

  const meshRef = useRef<WebRtcMeshManager | null>(null);
  if (!meshRef.current) {
    meshRef.current = new WebRtcMeshManager({
      getViewerId: () => viewerIdRef.current,
      getIceServers: () => iceServersRef.current,
      getLocalStream: () => localStreamRef.current,
      sendSignal: (targetId, channel, signal) =>
        sendVoiceSignalRef.current(targetId, channel, signal),
      onPeerStatusChange: (peerId, status) => {
        setPeerStatuses((prev) => {
          if (status === null) {
            if (!(peerId in prev)) return prev;
            const next = { ...prev };
            delete next[peerId];
            return next;
          }
          if (prev[peerId] === status) return prev;
          return { ...prev, [peerId]: status };
        });
      },
      onRemoteStream: (peerId, stream) => {
        audioEngineRef.current?.attachRemoteStream(
          peerId,
          stream,
          peerVolumesRef.current[peerId] ?? 1,
          deafenedRef.current,
          Boolean(peerLocalMutedRef.current[peerId]),
        );
      },
      onPeerRemoved: (peerId) => {
        audioEngineRef.current?.detachPeer(peerId);
      },
    });
  }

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

  const teardownAll = useCallback(() => {
    meshRef.current?.clearAll();
    audioEngineRef.current?.dispose();
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getTracks()) {
        track.stop();
      }
      localStreamRef.current = null;
    }
    setSpeakingIds({});
    setPeerStatuses({});
  }, []);

  const refreshDevices = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const mics = list
        .filter((d) => d.kind === 'audioinput')
        .map((d, idx) => ({ deviceId: d.deviceId, label: d.label || `Microphone ${idx + 1}` }));
      setAudioInputs(mics);
      if (mics.length > 0) setSelectedInputId((cur) => cur || mics[0]!.deviceId);
    } catch {
      // ignore enumeration errors
    }
  }, []);

  // Route incoming WebRTC signals straight into the serialized mesh manager
  useEffect(() => {
    setVoiceSignalHandler((msg) => {
      if (!joinedRef.current || msg.channel !== channelRef.current) return;
      void meshRef.current?.handleSignal(msg.fromPlayerId, msg.channel, msg.signal);
    });
    return () => setVoiceSignalHandler(null);
  }, [setVoiceSignalHandler]);

  // Reconcile peer mesh with server presence & handle server-side team-switch eviction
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
    meshRef.current?.reconcilePeers(desiredIds, activeChannel);
  }, [activeChannel, joined, viewerId, voicePeers]);

  // Re-register presence after transient WS reconnect
  useEffect(() => {
    if (connected && !prevConnectedRef.current && joinedRef.current) {
      sendVoiceJoin(channelRef.current, mutedRef.current || deafenedRef.current, deafenedRef.current);
    }
    prevConnectedRef.current = connected;
  }, [connected, sendVoiceJoin]);

  useEffect(() => {
    if (incomingInvite && incomingInvite.id !== prevInviteIdRef.current) {
      prevInviteIdRef.current = incomingInvite.id;
      playVoiceRing();
    }
  }, [incomingInvite]);

  useEffect(() => {
    return () => {
      if (joinedRef.current) sendVoiceLeave();
      teardownAll();
    };
  }, [roomCode, sendVoiceLeave, teardownAll]);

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

  useEffect(() => {
    applyLocalMicEnabled();
  }, [muted, deafened, pttEnabled, pttActive, applyLocalMicEnabled]);

  useEffect(() => {
    audioEngineRef.current?.applyAllVolumes(deafened, peerVolumes, peerLocalMuted);
  }, [deafened, peerVolumes, peerLocalMuted]);

  // Poll RMS speaking indicators (VAD) at ~10 Hz
  useEffect(() => {
    if (!joined) return undefined;
    const timer = window.setInterval(() => {
      const localTx =
        !mutedRef.current &&
        !deafenedRef.current &&
        (!pttEnabledRef.current || pttActiveRef.current);
      const next =
        audioEngineRef.current?.sampleSpeakingIds(
          viewerIdRef.current,
          localTx,
          deafenedRef.current,
          peerLocalMutedRef.current,
        ) ?? {};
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
        const activeToken = tokenRef.current;
        const [stream, iceCfg] = await Promise.all([
          navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
              ...(selectedInputId ? { deviceId: { ideal: selectedInputId } } : {}),
            },
          }),
          activeToken
            ? api.getVoiceConfig(activeToken).catch(() => ({ iceServers: DEFAULT_ICE_SERVERS }))
            : Promise.resolve({ iceServers: DEFAULT_ICE_SERVERS }),
        ]);

        iceServersRef.current =
          iceCfg.iceServers?.length > 0 ? iceCfg.iceServers : DEFAULT_ICE_SERVERS;
        localStreamRef.current = stream;
        audioEngineRef.current?.attachLocalStream(stream);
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
    [applyLocalMicEnabled, refreshDevices, roomCode, selectedInputId, sendVoiceJoin],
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
      meshRef.current?.clearAll();
      setActiveChannel(channel);
      channelRef.current = channel;
      sendVoiceUpdate({ channel });
    },
    [join, sendVoiceUpdate],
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
        audioEngineRef.current?.attachLocalStream(nextStream);
        await meshRef.current?.replaceAudioTrack(newTrack);
        if (oldStream) {
          for (const t of oldStream.getTracks()) {
            t.stop();
          }
        }
      } catch {
        setError('Could not switch microphone device.');
      }
    },
    [applyLocalMicEnabled],
  );

  const callPeer1on1 = useCallback(
    async (targetPlayerId: string) => {
      const myId = viewerIdRef.current;
      if (!myId || targetPlayerId === myId) return;
      await switchChannel(makeVoiceDmChannel(myId, targetPlayerId));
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
      if (e.code === 'Space' && pttEnabledRef.current) setPttHeld(false);
    };
    const onBlur = () => {
      if (pttEnabledRef.current && pttActiveRef.current) setPttHeld(false);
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
    clearError: useCallback(() => setError(null), []),
    clearNotice: clearVoiceNotice,
  };
}
