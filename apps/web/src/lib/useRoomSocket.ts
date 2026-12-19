import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChatMessage, ClientMessage, RoomDetail, ServerMessage } from '@meepletable/engine';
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

export function useRoomSocket(code: string | null, token: string | null) {
  const [room, setRoom] = useState<RoomDetail | null>(null);
  const [connected, setConnected] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const [closedMessage, setClosedMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);
  const [lastNudge, setLastNudge] = useState<TurnNudgeEvent | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const closedByServerRef = useRef(false);
  const eventSeqRef = useRef(0);

  useEffect(() => {
    if (!code) return;
    let cancelled = false;
    closedByServerRef.current = false;
    setClosedMessage(null);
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
          } else if (msg.type === 'server_restarting') {
            setRestarting(true);
          } else if (msg.type === 'room_closed') {
            closedByServerRef.current = true;
            setRoom(null);
            setClosedMessage(msg.message);
          } else if (msg.type === 'error') {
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

    connect();
    window.addEventListener('online', probeOrReconnect);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      clearTimers();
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

  return {
    room,
    setRoom,
    connected,
    restarting,
    closedMessage,
    error,
    reactions,
    lastNudge,
    clearError: () => setError(null),
    clearClosedMessage: () => setClosedMessage(null),
    clearNudge: () => setLastNudge(null),
    sendAction: (action: unknown, expectedVersion?: number) =>
      sendMessage({ type: 'action', action, expectedVersion }),
    sendUndo: () => sendMessage({ type: 'undo' }),
    sendChat: (text: string, channel = 'public') =>
      sendMessage({ type: 'chat', text, channel }),
    sendReaction: (emoji: string) => sendMessage({ type: 'reaction', emoji }),
    sendNudge: (targetPlayerId: string) => sendMessage({ type: 'nudge', targetPlayerId }),
  };
}
