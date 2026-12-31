export type Flip7ActionKind = 'freeze' | 'flip_three' | 'second_chance';
export type Flip7ModifierKind = 'plus_2' | 'plus_4' | 'plus_6' | 'plus_8' | 'plus_10' | 'times_2';

export type Flip7Card =
  | { id: string; kind: 'number'; value: number; label: string }
  | { id: string; kind: 'modifier'; mod: Flip7ModifierKind; label: string; amount: number }
  | { id: string; kind: 'action'; action: Flip7ActionKind; label: string };

export type Flip7PlayerStatus = 'active' | 'stayed' | 'busted';

export interface Flip7RoundHistory {
  round: number;
  numberSum: number;
  multiplier: number;
  modifierBonus: number;
  flip7Bonus: number;
  roundTotal: number;
  cumulative: number;
  busted: boolean;
  flipped7: boolean;
}

export interface Flip7PlayerState {
  id: string;
  name: string;
  avatar: string;
  color: string;
  status: Flip7PlayerStatus;
  numbers: Extract<Flip7Card, { kind: 'number' }>[];
  modifiers: Extract<Flip7Card, { kind: 'modifier' }>[];
  hasSecondChance: boolean;
  secondChanceCard: Extract<Flip7Card, { kind: 'action' }> | null;
  lastRoundScore: number;
  score: number;
  history: Flip7RoundHistory[];
}

export interface PendingFlip7Action {
  ownerId: string;
  card: Extract<Flip7Card, { kind: 'action' }>;
  resumeDeal?: boolean;
}

export type Flip7Phase = 'TURN' | 'RESOLVE_ACTION' | 'ROUND_SUMMARY' | 'GAME_OVER';

export interface Flip7Options {
  targetScore: number;
}

export interface Flip7State {
  players: Flip7PlayerState[];
  dealerIndex: number;
  turnIndex: number;
  roundNumber: number;
  phase: Flip7Phase;
  deck: Flip7Card[];
  discard: Flip7Card[];
  dealingQueue: string[];
  pendingActions: PendingFlip7Action[];
  roundEndedByFlip7: string | null;
  targetScore: number;
  lastEvent: string | null;
}

export type Flip7Action =
  | { type: 'HIT' }
  | { type: 'STAY' }
  | { type: 'RESOLVE_ACTION'; targetPlayerId: string }
  | { type: 'NEXT_ROUND' };

export interface Flip7View {
  players: Array<{
    id: string;
    name: string;
    avatar: string;
    color: string;
    status: Flip7PlayerStatus;
    numbers: Extract<Flip7Card, { kind: 'number' }>[];
    modifiers: Extract<Flip7Card, { kind: 'modifier' }>[];
    hasSecondChance: boolean;
    liveRoundScore: number;
    lastRoundScore: number;
    score: number;
    history: Flip7RoundHistory[];
  }>;
  dealerId: string;
  roundStarterId: string;
  currentPlayerId: string | null;
  roundNumber: number;
  phase: Flip7Phase;
  deckCount: number;
  discardCount: number;
  discardCountsByValue: Record<string, number>;
  pendingAction: {
    ownerId: string;
    card: Extract<Flip7Card, { kind: 'action' }>;
    validTargetIds: string[];
  } | null;
  roundEndedByFlip7: string | null;
  targetScore: number;
  lastEvent: string | null;
}
