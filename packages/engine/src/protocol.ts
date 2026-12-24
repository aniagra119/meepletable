import type {
  ActionLogEntry,
  BotDifficulty,
  GameMeta,
  GameOptionField,
  GameScore,
  PlayerSeat,
} from './types.js';

export type RoomMode = 'live' | 'async';
export type RoomStatus = 'lobby' | 'playing' | 'finished';

export interface KickVoteState {
  targetPlayerId: string;
  initiatedBy: string;
  voterIds: string[];
  requiredVotes: number;
  createdAt: number;
}

export interface SessionStanding {
  playerId: string;
  name: string;
  avatar: string;
  color: string;
  wins: number;
  gamesPlayed: number;
  totalScore: number;
}

export interface GuestProfile {
  id: string;
  name: string;
  avatar: string;
  color: string;
  recoveryCode: string;
}

export interface ChatMessage {
  id: number;
  channel: string;
  playerId: string;
  playerName: string;
  text: string;
  timestamp: number;
}

export interface RoomSummary {
  code: string;
  gameId: string;
  gameName: string;
  hostId: string;
  mode: RoomMode;
  status: RoomStatus;
  playerCount: number;
  maxPlayers: number;
  allowUndo: boolean;
  turnTimeoutHours: number | null;
  turnDeadlineAt: number | null;
  activePlayerIds: string[];
  updatedAt: number;
}

export interface ActiveTableItem extends RoomSummary {
  isYourTurn: boolean;
  yourSeatConnected: boolean;
}

export interface RoomDetail<TView = unknown> {
  code: string;
  game: GameMeta;
  optionFields: GameOptionField[];
  hostId: string;
  mode: RoomMode;
  status: RoomStatus;
  options: Record<string, unknown>;
  allowUndo: boolean;
  botDifficulty?: BotDifficulty;
  turnTimeoutHours: number | null;
  turnDeadlineAt: number | null;
  hasWebhook: boolean;
  players: PlayerSeat[];
  version: number;
  activePlayerIds: string[];
  canUndo: boolean;
  kickVote?: KickVoteState | null;
  sessionStandings?: SessionStanding[];
  archiveMatchId?: string;
  view: TView | null;
  scores: GameScore[] | null;
  log: ActionLogEntry[];
  chat: ChatMessage[];
  updatedAt: number;
}

export interface ArchivedMatch {
  matchId: string;
  roomCode: string;
  gameId: string;
  gameName: string;
  finishedAt: number;
  winnerName: string;
  players: Array<{ id: string; name: string; avatar: string; color: string; isBot: boolean }>;
  scores: GameScore[];
  sessionStandings: SessionStanding[];
}

export function makeVoiceDmChannel(idA: string, idB: string): string {
  return `dm:${[idA, idB].sort().join(':')}`;
}

export interface VoicePeerState {
  playerId: string;
  channel: string;
  muted: boolean;
  deafened: boolean;
}

export type VoiceSignalPayload =
  | { kind: 'offer'; sdp: string }
  | { kind: 'answer'; sdp: string }
  | { kind: 'ice'; candidate: unknown };

export type ClientMessage =
  | { type: 'auth'; token: string }
  | { type: 'action'; action: unknown; expectedVersion?: number }
  | { type: 'undo' }
  | { type: 'chat'; text: string; channel?: string }
  | { type: 'reaction'; emoji: string }
  | { type: 'nudge'; targetPlayerId: string }
  | { type: 'voice_join'; channel: string; muted?: boolean; deafened?: boolean }
  | { type: 'voice_leave' }
  | { type: 'voice_update'; channel?: string; muted?: boolean; deafened?: boolean }
  | { type: 'voice_signal'; targetPlayerId: string; channel: string; signal: VoiceSignalPayload }
  | { type: 'voice_invite'; targetPlayerId: string }
  | { type: 'voice_invite_response'; fromPlayerId: string; accept: boolean }
  | { type: 'ping' };

export type ServerMessage =
  | { type: 'room_state'; room: RoomDetail }
  | { type: 'chat_message'; message: ChatMessage }
  | { type: 'reaction'; playerId: string; playerName: string; emoji: string; timestamp: number }
  | {
      type: 'nudge';
      fromPlayerId: string;
      fromPlayerName: string;
      targetPlayerId: string;
      timestamp: number;
    }
  | { type: 'voice_state'; peers: VoicePeerState[] }
  | { type: 'voice_signal'; fromPlayerId: string; channel: string; signal: VoiceSignalPayload }
  | {
      type: 'voice_invite';
      fromPlayerId: string;
      fromPlayerName: string;
      channel: string;
      timestamp: number;
    }
  | { type: 'voice_invite_declined'; byPlayerId: string; byPlayerName: string }
  | { type: 'server_restarting'; message: string }
  | { type: 'room_closed'; code: string; message: string }
  | { type: 'error'; message: string; code?: string }
  | { type: 'pong'; serverTime: number };
