import React, { useCallback, useEffect, useState } from 'react';
import type { ActiveTableItem, GameMeta, RoomDetail } from '@meepletable/engine';
import {
  api,
  clearStoredSession,
  loadStoredSession,
  saveStoredSession,
  type StoredSession,
} from './lib/api';
import { useRoomSocket } from './lib/useRoomSocket';
import { NamePrompt } from './components/NamePrompt';
import { HomeView } from './components/HomeView';
import { LobbyView } from './components/LobbyView';
import { GameShell } from './components/GameShell';
import { MatchArchiveView } from './components/MatchArchiveView';
import { ActivityView } from './components/ActivityView';
import { VoiceInviteToast, VoiceMixerModal } from './components/VoiceControls';
import { useVoiceChat } from './lib/useVoiceChat';

function parseRoomFromPath(): string | null {
  const m = window.location.pathname.match(/^\/room\/([A-Za-z0-9]+)/);
  return m ? m[1]!.toUpperCase() : null;
}

function parseMatchFromPath(): string | null {
  const m = window.location.pathname.match(/^\/match\/([A-Za-z0-9_-]+)/);
  return m ? m[1]! : null;
}

function parseActivityKeyFromLocation(): string | null {
  if (window.location.pathname !== '/activity') return null;
  const key = window.location.hash.replace(/^#/, '').trim();
  if (!key) {
    window.history.replaceState({}, '', '/');
    return null;
  }
  return key;
}

export function App() {
  const [session, setSession] = useState<StoredSession | null>(() => loadStoredSession());
  const [games, setGames] = useState<GameMeta[]>([]);
  const [tables, setTables] = useState<ActiveTableItem[]>([]);
  const [activeCode, setActiveCode] = useState<string | null>(() => parseRoomFromPath());
  const [activeMatchId, setActiveMatchId] = useState<string | null>(() => parseMatchFromPath());
  const [activityKey, setActivityKey] = useState<string | null>(() => parseActivityKeyFromLocation());
  const [roomLoadError, setRoomLoadError] = useState<string | null>(null);
  const [shelfNotice, setShelfNotice] = useState<string | null>(null);

  const {
    room,
    setRoom,
    connected,
    restarting,
    closedMessage,
    error: socketError,
    reactions,
    lastNudge,
    voicePeers,
    incomingVoiceInvite,
    voiceNotice,
    clearError,
    clearClosedMessage,
    clearNudge,
    clearVoiceInvite,
    clearVoiceNotice,
    sendAction,
    sendUndo,
    sendChat,
    sendReaction,
    sendNudge,
    sendVoiceJoin,
    sendVoiceLeave,
    sendVoiceUpdate,
    sendVoiceSignal,
    sendVoiceInvite,
    sendVoiceInviteResponse,
    setVoiceSignalHandler,
  } = useRoomSocket(session ? activeCode : null, session?.token ?? null);

  const voice = useVoiceChat({
    roomCode: session ? activeCode : null,
    viewerId: session?.profile.id ?? null,
    token: session?.token ?? null,
    connected,
    voicePeers,
    incomingInvite: incomingVoiceInvite,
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
  });

  // Sync browser back/forward navigation
  useEffect(() => {
    const syncLocation = () => {
      setActiveCode(parseRoomFromPath());
      setActiveMatchId(parseMatchFromPath());
      setActivityKey(parseActivityKeyFromLocation());
    };
    window.addEventListener('popstate', syncLocation);
    window.addEventListener('hashchange', syncLocation);
    return () => {
      window.removeEventListener('popstate', syncLocation);
      window.removeEventListener('hashchange', syncLocation);
    };
  }, []);

  const navigateToRoom = useCallback((code: string | null) => {
    setActiveCode(code);
    setActiveMatchId(null);
    setActivityKey(null);
    setRoom(null);
    setRoomLoadError(null);
    const nextUrl = code ? `/room/${code}` : '/';
    if (window.location.pathname !== nextUrl || window.location.hash) {
      window.history.pushState({}, '', nextUrl);
    }
  }, [setRoom]);

  const navigateToMatch = useCallback((matchId: string) => {
    setActiveCode(null);
    setActivityKey(null);
    setActiveMatchId(matchId);
    setRoom(null);
    setRoomLoadError(null);
    const nextUrl = `/match/${matchId}`;
    if (window.location.pathname !== nextUrl || window.location.hash) {
      window.history.pushState({}, '', nextUrl);
    }
  }, [setRoom]);

  // Load game shelf
  useEffect(() => {
    void api.listGames().then((res) => setGames(res.games));
  }, []);

  // Verify stored token & load player's active tables
  const refreshTables = useCallback(() => {
    if (!session) return;
    void api
      .listMyTables(session.token)
      .then((res) => setTables(res.tables))
      .catch(() => {
        // Ignore transient network errors
      });
  }, [session]);

  useEffect(() => {
    if (!session) return;
    void api
      .getMe(session.token)
      .then((res) => {
        const updated = { token: session.token, profile: res.profile };
        saveStoredSession(updated);
        refreshTables();
      })
      .catch(() => {
        clearStoredSession();
        setSession(null);
      });
  }, [session?.token]);

  useEffect(() => {
    if (!closedMessage) return;
    setShelfNotice(closedMessage);
    clearClosedMessage();
    refreshTables();
    navigateToRoom(null);
  }, [closedMessage, clearClosedMessage, refreshTables, navigateToRoom]);

  // Auto-join lobby if user opens an invite URL /room/CODE
  useEffect(() => {
    if (!session || !activeCode || room || closedMessage) return;
    let cancelled = false;
    setRoomLoadError(null);
    void api
      .joinRoom(session.token, activeCode)
      .then((res) => {
        if (!cancelled) setRoom(res.room);
      })
      .catch(async () => {
        try {
          const res = await api.getRoom(activeCode, session.token);
          if (!cancelled) setRoom(res.room);
        } catch {
          if (!cancelled) {
            setRoomLoadError('This table no longer exists or has been closed.');
          }
        }
      });
    return () => {
      cancelled = true;
    };
  }, [session, activeCode, room, closedMessage, setRoom]);

  if (activeMatchId) {
    return (
      <MatchArchiveView
        matchId={activeMatchId}
        onGoHome={() => {
          navigateToRoom(null);
          refreshTables();
        }}
      />
    );
  }

  if (activityKey) {
    return (
      <ActivityView
        adminKey={activityKey}
        onGoHome={() => {
          navigateToRoom(null);
          refreshTables();
        }}
        onOpenMatch={(matchId) => navigateToMatch(matchId)}
      />
    );
  }

  if (!session) {
    return (
      <NamePrompt
        roomCode={activeCode ?? undefined}
        title={activeCode ? `Join Table ${activeCode}` : 'Pull up a chair at MeepleTable'}
        subtitle={
          activeCode
            ? 'Pick a nickname to sit down at your friend’s table — no password needed.'
            : 'No account or password needed — pick a name and play with friends.'
        }
        onComplete={(created) => {
          saveStoredSession(created);
          setSession(created);
        }}
      />
    );
  }

  if (activeCode && room) {
    if (room.status === 'lobby') {
      return (
        <>
          <LobbyView
            room={room}
            viewerId={session.profile.id}
            viewerDefaultAvatar={session.profile.avatar}
            token={session.token}
            voice={voice}
            onBack={() => {
              refreshTables();
              navigateToRoom(null);
            }}
            onRoomClosed={(msg) => {
              if (msg) setShelfNotice(msg);
              refreshTables();
              navigateToRoom(null);
            }}
            onRoomUpdated={(r: RoomDetail) => setRoom(r)}
          />
          <VoiceInviteToast voice={voice} />
          <VoiceMixerModal voice={voice} room={room} viewerId={session.profile.id} />
        </>
      );
    }

    return (
      <>
        <GameShell
          room={room}
          viewerId={session.profile.id}
          token={session.token}
          connected={connected}
          restarting={restarting}
          socketError={socketError}
          reactions={reactions}
          lastNudge={lastNudge}
          voice={voice}
          availableGames={games}
          onClearError={clearError}
          onClearNudge={clearNudge}
          onAction={(action) => sendAction(action, room.version)}
          onUndo={sendUndo}
          onChat={sendChat}
          onReaction={sendReaction}
          onNudge={sendNudge}
          onBack={() => {
            refreshTables();
            navigateToRoom(null);
          }}
          onRoomClosed={(msg) => {
            if (msg) setShelfNotice(msg);
            refreshTables();
            navigateToRoom(null);
          }}
          onRoomUpdated={(r: RoomDetail) => setRoom(r)}
        />
        <VoiceInviteToast voice={voice} />
        <VoiceMixerModal voice={voice} room={room} viewerId={session.profile.id} />
      </>
    );
  }

  if (activeCode && !room) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-200 flex flex-col items-center justify-center p-6 gap-4">
        <div className="text-sm text-slate-300 text-center max-w-sm">
          {roomLoadError ?? `Connecting to table ${activeCode}...`}
        </div>
        <button
          type="button"
          onClick={() => {
            refreshTables();
            navigateToRoom(null);
          }}
          className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold cursor-pointer"
        >
          Back to Game Shelf
        </button>
      </div>
    );
  }

  return (
    <HomeView
      profile={session.profile}
      token={session.token}
      games={games}
      tables={tables}
      notice={shelfNotice}
      onDismissNotice={() => setShelfNotice(null)}
      onOpenRoom={(code) => navigateToRoom(code)}
      onRefreshTables={refreshTables}
      onSignOut={() => {
        clearStoredSession();
        setSession(null);
        setTables([]);
      }}
    />
  );
}
