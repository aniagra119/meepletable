export type SkullSuit = 'parrot' | 'chest' | 'map' | 'jolly_roger';
export type SpecialCardKind = 'escape' | 'pirate' | 'mermaid' | 'skull_king' | 'tigress';

export type SkullCard =
  | {
      id: string;
      kind: 'number';
      suit: SkullSuit;
      value: number; // 1..14
      label: string;
    }
  | {
      id: string;
      kind: SpecialCardKind;
      label: string;
    };

export interface PlayedTrickCard {
  playerId: string;
  card: SkullCard;
  /** Required when card.kind === 'tigress' */
  tigressAs?: 'pirate' | 'escape';
}

export interface SkullRoundScore {
  round: number;
  bid: number;
  won: number;
  basePoints: number;
  bonusPoints: number;
  roundTotal: number;
  cumulative: number;
}

export interface SkullPlayerState {
  id: string;
  name: string;
  avatar: string;
  color: string;
  hand: SkullCard[];
  bid: number | null;
  tricksWon: number;
  bonusPoints: number;
  score: number;
  history: SkullRoundScore[];
}

export interface SkullKingOptions {
  totalRounds: number; // 10 (standard) or 5 (quick)
}

export type SkullPhase = 'BIDDING' | 'TRICK_PLAY' | 'ROUND_SUMMARY' | 'GAME_OVER';

export interface SkullKingState {
  players: SkullPlayerState[];
  roundNumber: number;
  totalRounds: number;
  roundStarterIndex: number;
  turnIndex: number;
  phase: SkullPhase;
  trick: PlayedTrickCard[];
  ledSuit: SkullSuit | null;
  suitLockedNone: boolean;
  lastTrickWinnerId: string | null;
  lastTrickSummary: string | null;
  lastTrick: PlayedTrickCard[] | null;
}

export type SkullKingAction =
  | { type: 'SUBMIT_BID'; bid: number }
  | { type: 'PLAY_CARD'; cardId: string; tigressAs?: 'pirate' | 'escape' }
  | { type: 'NEXT_ROUND' };

export interface SkullKingView {
  players: Array<{
    id: string;
    name: string;
    avatar: string;
    color: string;
    handCount: number;
    hand: SkullCard[] | null;
    bid: number | null; // hidden during BIDDING for other players
    hasBid: boolean;
    tricksWon: number;
    bonusPoints: number;
    score: number;
    history: SkullRoundScore[];
  }>;
  roundNumber: number;
  totalRounds: number;
  cardsThisRound: number;
  turnIndex: number;
  currentPlayerId: string | null;
  phase: SkullPhase;
  trick: PlayedTrickCard[];
  ledSuit: SkullSuit | null;
  suitLockedNone: boolean;
  lastTrickWinnerId: string | null;
  lastTrickSummary: string | null;
  lastTrick: PlayedTrickCard[] | null;
  legalCardIds: string[];
}
