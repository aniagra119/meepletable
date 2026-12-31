export type VengeanceActionKind = 'flip_four' | 'just_one_more' | 'steal' | 'swap' | 'discard';
export type VengeanceModifierKind = 'div_2' | 'minus_2' | 'minus_4' | 'minus_6' | 'minus_8' | 'minus_10';
export type VengeanceNumberSpecial = 'zero_curse' | 'unlucky_7' | 'lucky_13';

export type VengeanceCard =
  | {
      id: string;
      kind: 'number';
      value: number;
      label: string;
      special?: VengeanceNumberSpecial;
    }
  | {
      id: string;
      kind: 'modifier';
      mod: VengeanceModifierKind;
      label: string;
      amount: number;
    }
  | {
      id: string;
      kind: 'action';
      action: VengeanceActionKind;
      label: string;
    };

export type VengeancePlayerStatus = 'active' | 'stayed' | 'busted';

export interface VengeanceRoundHistory {
  round: number;
  rawNumberSum: number;
  zeroed: boolean;
  halved: boolean;
  penaltyTotal: number;
  flip7Bonus: number;
  roundTotal: number;
  cumulative: number;
  busted: boolean;
  flipped7: boolean;
}

export interface VengeancePlayerState {
  id: string;
  name: string;
  avatar: string;
  color: string;
  status: VengeancePlayerStatus;
  numbers: Extract<VengeanceCard, { kind: 'number' }>[];
  modifiers: Extract<VengeanceCard, { kind: 'modifier' }>[];
  lastRoundScore: number;
  score: number;
  history: VengeanceRoundHistory[];
}

export type PendingVengeanceItem =
  | {
      kind: 'modifier';
      ownerId: string;
      card: Extract<VengeanceCard, { kind: 'modifier' }>;
      resumeDeal?: boolean;
    }
  | {
      kind: 'action';
      ownerId: string;
      card: Extract<VengeanceCard, { kind: 'action' }>;
      resumeDeal?: boolean;
    };

export type VengeancePhase =
  | 'TURN'
  | 'RESOLVE_MODIFIER'
  | 'RESOLVE_ACTION'
  | 'ROUND_SUMMARY'
  | 'GAME_OVER';

export interface VengeanceOptions {
  targetScore: number;
}

export interface VengeanceState {
  players: VengeancePlayerState[];
  dealerIndex: number;
  turnIndex: number;
  roundNumber: number;
  phase: VengeancePhase;
  deck: VengeanceCard[];
  discard: VengeanceCard[];
  dealingQueue: string[];
  pendingQueue: PendingVengeanceItem[];
  roundEndedByFlip7: string | null;
  targetScore: number;
  lastEvent: string | null;
}

export type VengeanceAction =
  | { type: 'HIT' }
  | { type: 'STAY' }
  | { type: 'ASSIGN_MODIFIER'; targetPlayerId: string }
  | {
      type: 'RESOLVE_ACTION';
      targetPlayerId?: string;
      cardId?: string;
      playerAId?: string;
      cardAId?: string;
      playerBId?: string;
      cardBId?: string;
    }
  | { type: 'NEXT_ROUND' };

export interface VengeanceView {
  players: Array<{
    id: string;
    name: string;
    avatar: string;
    color: string;
    status: VengeancePlayerStatus;
    numbers: Extract<VengeanceCard, { kind: 'number' }>[];
    modifiers: Extract<VengeanceCard, { kind: 'modifier' }>[];
    hasZeroCurse: boolean;
    liveRoundScore: number;
    lastRoundScore: number;
    score: number;
    history: VengeanceRoundHistory[];
  }>;
  dealerId: string;
  roundStarterId: string;
  currentPlayerId: string | null;
  roundNumber: number;
  phase: VengeancePhase;
  deckCount: number;
  discardCount: number;
  discardCountsByValue: Record<string, number>;
  pendingItem:
    | {
        kind: 'modifier';
        ownerId: string;
        card: Extract<VengeanceCard, { kind: 'modifier' }>;
        validTargetIds: string[];
      }
    | {
        kind: 'action';
        ownerId: string;
        card: Extract<VengeanceCard, { kind: 'action' }>;
        validTargetIds: string[];
      }
    | null;
  roundEndedByFlip7: string | null;
  targetScore: number;
  lastEvent: string | null;
}
