export type DualPair = readonly [number, number];

export interface JungoCard {
  id: string;
  /** Standard card has [n], dual card has [a, b] */
  values: readonly number[];
}

export interface TableCombo {
  cards: JungoCard[];
  declaredValue: number;
  ownerId: string;
}

export interface JungoPlayerState {
  id: string;
  name: string;
  avatar: string;
  color: string;
  hand: JungoCard[];
  roundWins: number;
}

export interface JungoOptions {
  targetWins: number; // 1 or 2 (default 2)
}

export type JungoPhase = 'TURN' | 'RESOLVE_BEATEN' | 'RESOLVE_DRAWN' | 'ROUND_END' | 'GAME_OVER';

export interface JungoEvent {
  kind: 'play' | 'jungo' | 'clear' | 'draw' | 'take_beaten' | 'round_win';
  text: string;
}

export interface JungoState {
  players: JungoPlayerState[];
  turnIndex: number;
  roundNumber: number;
  phase: JungoPhase;
  deck: JungoCard[];
  discard: JungoCard[];
  table: TableCombo | null;
  pendingBeaten: JungoCard[] | null;
  drawnCard: JungoCard | null;
  roundWinnerId: string | null;
  targetWins: number;
  lastEvent: JungoEvent | null;
}

export type JungoAction =
  | {
      type: 'PLAY_COMBO';
      startIndex: number;
      endIndex: number;
      declaredValue: number;
    }
  | { type: 'DRAW_CARD' }
  | { type: 'PASS_EMPTY_DECK' }
  | { type: 'DISCARD_BEATEN' }
  | {
      type: 'TAKE_BEATEN';
      /** Sequential insertion index for each card in pendingBeaten */
      insertPositions: number[];
    }
  | { type: 'DISCARD_DRAWN' }
  | { type: 'INSERT_DRAWN'; index: number }
  | {
      type: 'PLAY_JUNGO';
      /** Index where drawnCard is placed before extracting contiguous [startIndex..endIndex], or -1 to play drawnCard alone */
      insertDrawnAt: number;
      startIndex: number;
      endIndex: number;
      declaredValue: number;
    }
  | { type: 'START_NEXT_ROUND' };

export interface JungoView {
  players: Array<{
    id: string;
    name: string;
    avatar: string;
    color: string;
    handCount: number;
    hand: JungoCard[] | null; // null for opponents!
    roundWins: number;
  }>;
  turnIndex: number;
  currentPlayerId: string;
  roundNumber: number;
  phase: JungoPhase;
  deckCount: number;
  discardCount: number;
  table: TableCombo | null;
  pendingBeaten: JungoCard[] | null;
  drawnCard: JungoCard | null; // only visible to active player
  roundWinnerId: string | null;
  targetWins: number;
  lastEvent: JungoEvent | null;
}
