import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ChatMessage,
  ClientMessage,
  RoomDetail,
  ServerMessage,
  VoicePeerState,
  VoiceSignalPayload,
} from '@meepletable/engine';
import { api } from './api';

export interface FloatingReaction {
  id: number;
  playerId: string;
  playerName: string;
  emoji: string;
  timestamp: number;
}

export interface TurnNudgeEvent {
  id: number;
  fromPlayerId: string;
  fromPlayerName: string;
  targetPlayerId: string;
  timestamp: number;
}

export interface IncomingVoiceInvite {
  id: number;
  fromPlayerId: string;
  fromPlayerName: string;
  channel: string;
  timestamp: number;
}

export interface VoiceSignalEvent {
  fromPlayerId: string;
  channel: string;
  signal: VoiceSignalPayload;
}

export function useRoomSocket(code: string | null, token: string | null) {
  const [room, setRoom] = useState<RoomDetail | null>(null);
  const [connected, setConnected] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const [closedMessage, setClosedMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);
  const [lastNudge, setLastNudge] = useState<TurnNudgeEvent | null>(null);
  const [voicePeers, setVoicePeers] = useState<VoicePeerState[]>([]);
  const [incomingVoiceInvite, setIncomingVoiceInvite] = useState<IncomingVoiceInvite | null>(null);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const closedByServerRef = useRef(false);
  const eventSeqRef = useRef(0);
  const voiceSignalHandlerRef = useRef<((msg: VoiceSignalEvent) => void) | null>(null);
  const inviteClearTimerRef = useRef<number | undefined>(undefined);
  const noticeClearTimerRef = useRef<number | undefined>(undefined);
  const actionWatchdogRef = useRef<number | undefined>(undefined);
  const codeRef = useRef<string | null>(code);
  const tokenRef = useRef<string | null>(token);
  const reconnectFnRef = useRef<(() => void) | null>(null);
  codeRef.current = code;
  tokenRef.current = token;

  useEffect(() => {
    if (!code) {
      if (actionWatchdogRef.current) {
        window.clearTimeout(actionWatchdogRef.current);
        actionWatchdogRef.current = undefined;
      }
      setVoicePeers([]);
      setIncomingVoiceInvite(null);
      setVoiceNotice(null);
      return;
    }
    let cancelled = false;
    closedByServerRef.current = false;
    setClosedMessage(null);
    setVoicePeers([]);
    setIncomingVoiceInvite(null);
    setVoiceNotice(null);
    let retryMs = 800;
    let retryTimer: number | undefined;
    let pingTimer: number | undefined;
    let pongTimeout: number | undefined;

    const clearTimers = () => {
      if (pingTimer) {
        window.clearInterval(pingTimer);
        pingTimer = undefined;
      }
      if (pongTimeout) {
        window.clearTimeout(pongTimeout);
        pongTimeout = undefined;
      }
      if (retryTimer) {
        window.clearTimeout(retryTimer);
        retryTimer = undefined;
      }
    };

    const connect = () => {
      if (cancelled) return;
      if (wsRef.current && wsRef.current.readyState === WebSocket.CONNECTING) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const query = new URLSearchParams({ room: code });
      const ws = new WebSocket(`${proto}//${window.location.host}/ws?${query.toString()}`);
      wsRef.current = ws;

      ws.onopen = () => {
        if (cancelled) return;
        setConnected(true);
        setRestarting(false);
        setError(null);
        retryMs = 800;
        if (token) {
          ws.send(JSON.stringify({ type: 'auth', token } satisfies ClientMessage));
        }
        if (pingTimer) window.clearInterval(pingTimer);
        pingTimer = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
            if (pongTimeout) window.clearTimeout(pongTimeout);
            pongTimeout = window.setTimeout(() => {
              if (!cancelled && wsRef.current === ws) {
                ws.close();
              }
            }, 6000);
          }
        }, 25_000);
      };

      ws.onmessage = (ev) => {
        if (cancelled) return;
        try {
          const msg = JSON.parse(String(ev.data)) as ServerMessage;
          if (msg.type === 'pong') {
            if (pongTimeout) {
              window.clearTimeout(pongTimeout);
              pongTimeout = undefined;
            }
          } else if (msg.type === 'room_state') {
            if (pongTimeout) {
              window.clearTimeout(pongTimeout);
              pongTimeout = undefined;
            }
            if (actionWatchdogRef.current) {
              window.clearTimeout(actionWatchdogRef.current);
              actionWatchdogRef.current = undefined;
            }
            setRestarting(false);
            setRoom(msg.room);
          } else if (msg.type === 'chat_message') {
            setRoom((prev) =>
              prev
                ? {
                    ...prev,
                    chat: prev.chat.some((c: ChatMessage) => c.id === msg.message.id)
                      ? prev.chat
                      : [...prev.chat, msg.message],
                  }
                : prev,
            );
          } else if (msg.type === 'reaction') {
            const id = ++eventSeqRef.current;
            const item: FloatingReaction = {
              id,
              playerId: msg.playerId,
              playerName: msg.playerName,
              emoji: msg.emoji,
              timestamp: msg.timestamp,
            };
            setReactions((prev) => [...prev.slice(-11), item]);
            window.setTimeout(() => {
              setReactions((prev) => prev.filter((r) => r.id !== id));
            }, 3200);
          } else if (msg.type === 'nudge') {
            const id = ++eventSeqRef.current;
            setLastNudge({
              id,
              fromPlayerId: msg.fromPlayerId,
              fromPlayerName: msg.fromPlayerName,
              targetPlayerId: msg.targetPlayerId,
              timestamp: msg.timestamp,
            });
          } else if (msg.type === 'voice_state') {
            setVoicePeers(msg.peers);
          } else if (msg.type === 'voice_signal') {
            voiceSignalHandlerRef.current?.({
              fromPlayerId: msg.fromPlayerId,
              channel: msg.channel,
              signal: msg.signal,
            });
          } else if (msg.type === 'voice_invite') {
            const id = ++eventSeqRef.current;
            setIncomingVoiceInvite({
              id,
              fromPlayerId: msg.fromPlayerId,
              fromPlayerName: msg.fromPlayerName,
              channel: msg.channel,
              timestamp: msg.timestamp,
            });
            if (inviteClearTimerRef.current) window.clearTimeout(inviteClearTimerRef.current);
            inviteClearTimerRef.current = window.setTimeout(() => {
              setIncomingVoiceInvite((cur) => (cur?.id === id ? null : cur));
            }, 25_000);
          } else if (msg.type === 'voice_invite_declined') {
            setVoiceNotice(`${msg.byPlayerName} declined the 1-on-1 call`);
            if (noticeClearTimerRef.current) window.clearTimeout(noticeClearTimerRef.current);
            noticeClearTimerRef.current = window.setTimeout(() => setVoiceNotice(null), 4000);
          } else if (msg.type === 'server_restarting') {
            setRestarting(true);
          } else if (msg.type === 'room_closed') {
            closedByServerRef.current = true;
            setRoom(null);
            setVoicePeers([]);
            setIncomingVoiceInvite(null);
            setClosedMessage(msg.message);
          } else if (msg.type === 'error') {
            if (actionWatchdogRef.current) {
              window.clearTimeout(actionWatchdogRef.current);
              actionWatchdogRef.current = undefined;
            }
            if (msg.code === 'CONFLICT') {
              void api
                .getRoom(code, token ?? undefined)
                .then((res) => {
                  if (!cancelled) setRoom(res.room);
                })
                .catch(() => {
                  // Leave existing state intact if refetch fails
                });
            }
            setError(msg.message);
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onclose = (ev) => {
        if (pingTimer) {
          window.clearInterval(pingTimer);
          pingTimer = undefined;
        }
        if (pongTimeout) {
          window.clearTimeout(pongTimeout);
          pongTimeout = undefined;
        }
        if (cancelled) return;
        setConnected(false);
        if (ev.code === 4000 || closedByServerRef.current) return;
        const jittered = Math.round(retryMs * (0.7 + Math.random() * 0.6));
        retryTimer = window.setTimeout(connect, jittered);
        retryMs = Math.min(8000, retryMs * 1.5);
      };
    };

    const probeOrReconnect = () => {
      if (cancelled) return;
      const ws = wsRef.current;
      if (!ws || ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) {
        if (retryTimer) {
          window.clearTimeout(retryTimer);
          retryTimer = undefined;
        }
        retryMs = 400;
        connect();
        return;
      }
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'ping' }));
        if (pongTimeout) window.clearTimeout(pongTimeout);
        pongTimeout = window.setTimeout(() => {
          if (!cancelled && wsRef.current === ws) {
            ws.close();
          }
        }, 4000);
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        probeOrReconnect();
      }
    };

    reconnectFnRef.current = probeOrReconnect;
    connect();
    window.addEventListener('online', probeOrReconnect);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      reconnectFnRef.current = null;
      clearTimers();
      if (actionWatchdogRef.current) {
        window.clearTimeout(actionWatchdogRef.current);
        actionWatchdogRef.current = undefined;
      }
      if (inviteClearTimerRef.current) window.clearTimeout(inviteClearTimerRef.current);
      if (noticeClearTimerRef.current) window.clearTimeout(noticeClearTimerRef.current);
      window.removeEventListener('online', probeOrReconnect);
      document.removeEventListener('visibilitychange', onVisibility);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [code, token]);

  const sendMessage = useCallback((msg: ClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
      return true;
    }
    return false;
  }, []);

  const fallbackActionViaRest = useCallback(
    async (action: unknown, expectedVersion?: number) => {
      const activeCode = codeRef.current;
      const activeToken = tokenRef.current;
      if (!activeCode || !activeToken) return;
      try {
        const res = await api.dispatchAction(activeToken, activeCode, action, expectedVersion);
        if (codeRef.current === activeCode) {
          setRoom(res.room);
          setError(null);
        }
      } catch (err) {
        // In case the original WS frame actually landed and caused a 409 CAS conflict, refetch cleanly
        try {
          const latest = await api.getRoom(activeCode, activeToken);
          if (codeRef.current === activeCode) {
            setRoom(latest.room);
            if (expectedVersion === undefined || latest.room.version <= expectedVersion) {
              setError(err instanceof Error ? err.message : 'Action failed');
            }
          }
        } catch {
          if (codeRef.current === activeCode) {
            setError(err instanceof Error ? err.message : 'Action failed');
          }
        }
      }
    },
    [],
  );

  const sendAction = useCallback(
    (action: unknown, expectedVersion?: number) => {
      if (actionWatchdogRef.current) {
        window.clearTimeout(actionWatchdogRef.current);
        actionWatchdogRef.current = undefined;
      }
      const sent = sendMessage({ type: 'action', action, expectedVersion });
      if (!sent) {
        void fallbackActionViaRest(action, expectedVersion);
        reconnectFnRef.current?.();
        return false;
      }
      actionWatchdogRef.current = window.setTimeout(() => {
        actionWatchdogRef.current = undefined;
        // No room_state or error arrived within 2.5s — treat WS as zombie, recycle & fallback via REST
        const ws = wsRef.current;
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.close();
        }
        void fallbackActionViaRest(action, expectedVersion);
      }, 2500);
      return true;
    },
    [fallbackActionViaRest, sendMessage],
  );

  const setVoiceSignalHandler = useCallback(
    (handler: ((msg: VoiceSignalEvent) => void) | null) => {
      voiceSignalHandlerRef.current = handler;
    },
    [],
  );

  return {
    room,
    setRoom,
    connected,
    restarting,
    closedMessage,
    error,
    reactions,
    lastNudge,
    voicePeers,
    incomingVoiceInvite,
    voiceNotice,
    clearError: () => setError(null),
    clearClosedMessage: () => setClosedMessage(null),
    clearNudge: () => setLastNudge(null),
    clearVoiceInvite: () => {
      if (inviteClearTimerRef.current) window.clearTimeout(inviteClearTimerRef.current);
      setIncomingVoiceInvite(null);
    },
    clearVoiceNotice: () => {
      if (noticeClearTimerRef.current) window.clearTimeout(noticeClearTimerRef.current);
      setVoiceNotice(null);
    },
    sendAction,
    sendUndo: () => sendMessage({ type: 'undo' }),
    sendChat: (text: string, channel = 'public') =>
      sendMessage({ type: 'chat', text, channel }),
    sendReaction: (emoji: string) => sendMessage({ type: 'reaction', emoji }),
    sendNudge: (targetPlayerId: string) => sendMessage({ type: 'nudge', targetPlayerId }),
    sendVoiceJoin: useCallback(
      (channel: string, muted?: boolean, deafened?: boolean) =>
        sendMessage({ type: 'voice_join', channel, muted, deafened }),
      [sendMessage],
    ),
    sendVoiceLeave: useCallback(() => sendMessage({ type: 'voice_leave' }), [sendMessage]),
    sendVoiceUpdate: useCallback(
      (patch: { channel?: string; muted?: boolean; deafened?: boolean }) =>
        sendMessage({ type: 'voice_update', ...patch }),
      [sendMessage],
    ),
    sendVoiceSignal: useCallback(
      (targetPlayerId: string, channel: string, signal: VoiceSignalPayload) =>
        sendMessage({ type: 'voice_signal', targetPlayerId, channel, signal }),
      [sendMessage],
    ),
    sendVoiceInvite: useCallback(
      (targetPlayerId: string) => sendMessage({ type: 'voice_invite', targetPlayerId }),
      [sendMessage],
    ),
    sendVoiceInviteResponse: useCallback(
      (fromPlayerId: string, accept: boolean) =>
        sendMessage({ type: 'voice_invite_response', fromPlayerId, accept }),
      [sendMessage],
    ),
    setVoiceSignalHandler,
  };
}
