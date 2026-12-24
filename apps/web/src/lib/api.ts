import type {
  ActiveTableItem,
  ArchivedMatch,
  BotDifficulty,
  GameMeta,
  GuestProfile,
  RoomDetail,
  RoomMode,
} from '@meepletable/engine';

export interface StoredSession {
  token: string;
  profile: GuestProfile;
}

export interface ActivityPlayerItem {
  id: string;
  name: string;
  avatar: string;
  color: string;
  createdAt: number;
  lastActivityAt: number;
  activeTables: number;
  matchesCompleted: number;
  wins: number;
  gamesPlayed: string[];
}

export interface ActivityLiveTable {
  gameId: string;
  gameName: string;
  status: 'lobby' | 'playing' | 'finished';
  mode: RoomMode;
  updatedAt: number;
  humanPlayers: Array<{ name: string; avatar: string }>;
  botCount: number;
}

export interface ActivitySnapshot {
  online: {
    activeRooms: number;
    connectedSockets: number;
  };
  totalPlayers: number;
  totalArchivedMatches: number;
  activeTables: ActivityLiveTable[];
  recentPlayers: ActivityPlayerItem[];
  recentMatches: ArchivedMatch[];
}

const SESSION_KEY = 'meepletable_session_v1';

export function loadStoredSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StoredSession;
  } catch {
    return null;
  }
}

export function saveStoredSession(session: StoredSession): void {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearStoredSession(): void {
  localStorage.removeItem(SESSION_KEY);
}

async function request<T>(path: string, opts: RequestInit = {}, token?: string): Promise<T> {
  const extraHeaders = (opts.headers as Record<string, string> | undefined) ?? {};
  const headers: Record<string, string> = {
    ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extraHeaders,
  };
  const res = await fetch(path, { ...opts, headers });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error ?? `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  listGames: () => request<{ games: GameMeta[] }>('/api/games'),
  createGuest: (body: { name: string; avatar?: string; color?: string }) =>
    request<StoredSession>('/api/guest', { method: 'POST', body: JSON.stringify(body) }),
  getMe: (token: string) => request<{ profile: GuestProfile }>('/api/guest/me', {}, token),
  updateMe: (token: string, body: { name?: string; avatar?: string; color?: string }) =>
    request<{ profile: GuestProfile }>(
      '/api/guest/me',
      { method: 'PATCH', body: JSON.stringify(body) },
      token,
    ),
  recoverGuest: (recoveryCode: string) =>
    request<StoredSession>('/api/guest/recover', {
      method: 'POST',
      body: JSON.stringify({ recoveryCode }),
    }),
  listMyTables: (token: string) =>
    request<{ tables: ActiveTableItem[] }>('/api/me/tables', {}, token),
  createRoom: (
    token: string,
    body: {
      gameId: string;
      mode?: RoomMode;
      allowUndo?: boolean;
      turnTimeoutHours?: number | null;
      webhookUrl?: string | null;
      options?: Record<string, unknown>;
    },
  ) =>
    request<{ room: RoomDetail }>(
      '/api/rooms',
      { method: 'POST', body: JSON.stringify(body) },
      token,
    ),
  getRoom: (code: string, token?: string) =>
    request<{ room: RoomDetail }>(`/api/rooms/${encodeURIComponent(code)}`, {}, token),
  joinRoom: (token: string, code: string) =>
    request<{ room: RoomDetail }>(
      `/api/rooms/${encodeURIComponent(code)}/join`,
      { method: 'POST' },
      token,
    ),
  switchTeam: (token: string, code: string, team: 'white' | 'black') =>
    request<{ room: RoomDetail }>(
      `/api/rooms/${encodeURIComponent(code)}/team`,
      { method: 'POST', body: JSON.stringify({ team }) },
      token,
    ),
  updateSeat: (token: string, code: string, patch: { avatar?: string; color?: string }) =>
    request<{ room: RoomDetail }>(
      `/api/rooms/${encodeURIComponent(code)}/seat`,
      { method: 'PATCH', body: JSON.stringify(patch) },
      token,
    ),
  addBot: (token: string, code: string, team?: 'white' | 'black') =>
    request<{ room: RoomDetail }>(
      `/api/rooms/${encodeURIComponent(code)}/bot`,
      { method: 'POST', body: JSON.stringify({ team }) },
      token,
    ),
  removePlayer: (token: string, code: string, playerId: string) =>
    request<{ room: RoomDetail | null; closed?: boolean }>(
      `/api/rooms/${encodeURIComponent(code)}/players/${encodeURIComponent(playerId)}`,
      { method: 'DELETE' },
      token,
    ),
  closeRoom: (token: string, code: string) =>
    request<{ code: string; closed: true }>(
      `/api/rooms/${encodeURIComponent(code)}`,
      { method: 'DELETE' },
      token,
    ),
  updateSettings: (
    token: string,
    code: string,
    patch: {
      mode?: RoomMode;
      allowUndo?: boolean;
      botDifficulty?: BotDifficulty;
      turnTimeoutHours?: number | null;
      webhookUrl?: string | null;
      options?: Record<string, unknown>;
    },
  ) =>
    request<{ room: RoomDetail }>(
      `/api/rooms/${encodeURIComponent(code)}/settings`,
      { method: 'PATCH', body: JSON.stringify(patch) },
      token,
    ),
  startGame: (token: string, code: string) =>
    request<{ room: RoomDetail }>(
      `/api/rooms/${encodeURIComponent(code)}/start`,
      { method: 'POST', body: JSON.stringify({}) },
      token,
    ),
  dispatchAction: (token: string, code: string, action: unknown, expectedVersion?: number) =>
    request<{ room: RoomDetail }>(
      `/api/rooms/${encodeURIComponent(code)}/action`,
      { method: 'POST', body: JSON.stringify({ action, expectedVersion }) },
      token,
    ),
  undoAction: (token: string, code: string) =>
    request<{ room: RoomDetail }>(
      `/api/rooms/${encodeURIComponent(code)}/undo`,
      { method: 'POST' },
      token,
    ),
  rematch: (token: string, code: string) =>
    request<{ room: RoomDetail }>(
      `/api/rooms/${encodeURIComponent(code)}/rematch`,
      { method: 'POST' },
      token,
    ),
  switchGame: (token: string, code: string, gameId: string, options?: Record<string, unknown>) =>
    request<{ room: RoomDetail }>(
      `/api/rooms/${encodeURIComponent(code)}/switch-game`,
      { method: 'POST', body: JSON.stringify({ gameId, options }) },
      token,
    ),
  stepOutToBot: (token: string, code: string) =>
    request<{ room: RoomDetail }>(
      `/api/rooms/${encodeURIComponent(code)}/step-out`,
      { method: 'POST' },
      token,
    ),
  setBotStandIn: (token: string, code: string, targetPlayerId: string, enabled: boolean) =>
    request<{ room: RoomDetail }>(
      `/api/rooms/${encodeURIComponent(code)}/stand-in`,
      { method: 'POST', body: JSON.stringify({ targetPlayerId, enabled }) },
      token,
    ),
  reclaimSeat: (token: string, code: string) =>
    request<{ room: RoomDetail }>(
      `/api/rooms/${encodeURIComponent(code)}/reclaim`,
      { method: 'POST' },
      token,
    ),
  voteKick: (token: string, code: string, targetPlayerId: string) =>
    request<{ room: RoomDetail }>(
      `/api/rooms/${encodeURIComponent(code)}/vote-kick`,
      { method: 'POST', body: JSON.stringify({ targetPlayerId }) },
      token,
    ),
  cancelKickVote: (token: string, code: string) =>
    request<{ room: RoomDetail }>(
      `/api/rooms/${encodeURIComponent(code)}/vote-kick`,
      { method: 'DELETE' },
      token,
    ),
  transferHost: (token: string, code: string, targetPlayerId: string) =>
    request<{ room: RoomDetail }>(
      `/api/rooms/${encodeURIComponent(code)}/host`,
      { method: 'POST', body: JSON.stringify({ targetPlayerId }) },
      token,
    ),
  getArchivedMatch: (matchId: string) =>
    request<{ match: ArchivedMatch }>(`/api/matches/${encodeURIComponent(matchId)}`),
  listRecentMatches: (gameId?: string, limit = 12) => {
    const qs = new URLSearchParams();
    if (gameId) qs.set('gameId', gameId);
    qs.set('limit', String(limit));
    return request<{ matches: ArchivedMatch[] }>(`/api/matches/recent?${qs.toString()}`);
  },
  getActivity: (adminKey: string) =>
    request<ActivitySnapshot>('/api/activity', {
      headers: { 'x-admin-key': adminKey },
    }),
  getVoiceConfig: (token: string) =>
    request<{ iceServers: RTCIceServer[] }>('/api/voice/config', {}, token),
};
