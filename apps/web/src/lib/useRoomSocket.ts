import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChatMessage, ClientMessage, RoomDetail, ServerMessage } from '@meepletable/engine';

export function useRoomSocket(code: string | null, token: string | null) {
  const [room, setRoom] = useState<RoomDetail | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    if (!code) return;
    let cancelled = false;
    let retryMs = 800;
    let retryTimer: number | undefined;
    let pingTimer: number | undefined;

    const connect = () => {
      if (cancelled) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const query = new URLSearchParams({ room: code });
      if (token) query.set('token', token);
      const ws = new WebSocket(`${proto}//${window.location.host}/ws?${query.toString()}`);
      wsRef.current = ws;

      ws.onopen = () => {
        if (cancelled) return;
        setConnected(true);
        setError(null);
        retryMs = 800;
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
          if (msg.type === 'room_state') {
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
          } else if (msg.type === 'error') {
            setError(msg.message);
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onclose = () => {
        if (pingTimer) {
          window.clearInterval(pingTimer);
          pingTimer = undefined;
        }
        if (cancelled) return;
        setConnected(false);
        retryTimer = window.setTimeout(connect, retryMs);
        retryMs = Math.min(8000, retryMs * 1.5);
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (pingTimer) window.clearInterval(pingTimer);
      if (retryTimer) window.clearTimeout(retryTimer);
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
    error,
    clearError: () => setError(null),
    sendAction: (action: unknown, expectedVersion?: number) =>
      sendMessage({ type: 'action', action, expectedVersion }),
    sendUndo: () => sendMessage({ type: 'undo' }),
    sendChat: (text: string, channel = 'public') =>
      sendMessage({ type: 'chat', text, channel }),
  };
}
