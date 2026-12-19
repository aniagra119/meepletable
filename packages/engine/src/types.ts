import type { SeededRNG } from './rng.js';

export type Complexity = 'Light' | 'Medium' | 'Medium-Heavy';

export const PLAYER_AVATARS = [
  '🦊',
  '🦉',
  '🦜',
  '🐻',
  '🏴‍☠️',
  '🌙',
  '🎨',
  '🦁',
  '🐼',
  '🐢',
  '🐝',
  '🦄',
] as const;

export const BOT_AVATARS = ['🤖', '🦾', '🎲', '♟️', '🧠', '👾', '⚙️', '🛸'] as const;

export const PLAYER_COLORS = [
  '#f59e0b',
  '#3b82f6',
  '#10b981',
  '#8b5cf6',
  '#ec4899',
  '#ef4444',
  '#06b6d4',
  '#84cc16',
] as const;

export interface PlayerSeat {
  id: string;
  name: string;
  avatar: string;
  color: string;
  isBot: boolean;
  connected: boolean;
  team?: 'white' | 'black';
  botTakeover?: boolean;
  kicked?: boolean;
  originalName?: string;
}

export type BotDifficulty = 'chill' | 'tactical';

export interface GameOptionField {
  key: string;
  label: string;
  description?: string;
  type: 'boolean' | 'select' | 'number';
  options?: Array<{ value: string | number; label: string }>;
  min?: number;
  max?: number;
}

export interface GameMeta {
  id: string;
  name: string;
  tagline: string;
  minPlayers: number;
  maxPlayers: number;
  estimatedMinutes: number;
  complexity: Complexity;
  categories: string[];
  supportsAsync: boolean;
  supportsTeams: boolean;
  accentColor: string;
  rulesSummary: string[];
}

export type UndoPolicy = 'always' | 'until-hidden-reveal' | 'never';

export interface GameScore {
  playerId: string;
  score: number;
  rank: number;
  breakdown?: Record<string, number>;
}

export interface ValidationResult {
  ok: true;
}

export interface ValidationFailure {
  ok: false;
  error: string;
}

export interface ApplyActionResult<TState> {
  state: TState;
  summary: string;
  revealedHiddenInfo?: boolean;
}

export interface ActionEnvelope<TAction = unknown> {
  playerId: string;
  action: TAction;
  timestamp: number;
}

export interface ActionLogEntry {
  seq: number;
  playerId: string;
  summary: string;
  timestamp: number;
}

export interface GameDefinition<
  TState = unknown,
  TAction = unknown,
  TView = unknown,
  TOptions = Record<string, unknown>,
> {
  meta: GameMeta;
  defaultOptions: TOptions;
  optionFields: GameOptionField[];
  undoPolicy: UndoPolicy;

  setup(players: PlayerSeat[], options: TOptions, rng: SeededRNG): TState;
  getActivePlayers(state: TState): string[];
  validateAction(
    state: TState,
    playerId: string,
    action: TAction,
  ): ValidationResult | ValidationFailure;
  applyAction(
    state: TState,
    playerId: string,
    action: TAction,
    rng: SeededRNG,
  ): ApplyActionResult<TState>;
  maskState(state: TState, viewerId: string | null): TView;
  isGameOver(state: TState): boolean;
  getScores(state: TState): GameScore[];
  botAction(
    state: TState,
    playerId: string,
    rng: SeededRNG,
    difficulty?: BotDifficulty,
  ): TAction | null;
}
