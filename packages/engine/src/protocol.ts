import type { ActionLogEntry, GameMeta, GameOptionField, GameScore, PlayerSeat } from './types.js';

export type RoomMode = 'live' | 'async';
export type RoomStatus = 'lobby' | 'playing' | 'finished';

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
  turnTimeoutHours: number | null;
  turnDeadlineAt: number | null;
  hasWebhook: boolean;
  players: PlayerSeat[];
  version: number;
  activePlayerIds: string[];
  canUndo: boolean;
  view: TView | null;
  scores: GameScore[] | null;
  log: ActionLogEntry[];
  chat: ChatMessage[];
  updatedAt: number;
}

export type ClientMessage =
  | { type: 'action'; action: unknown; expectedVersion?: number }
  | { type: 'undo' }
  | { type: 'chat'; text: string; channel?: string }
  | { type: 'ping' };

export type ServerMessage =
  | { type: 'room_state'; room: RoomDetail }
  | { type: 'chat_message'; message: ChatMessage }
  | { type: 'error'; message: string }
  | { type: 'pong'; serverTime: number };
