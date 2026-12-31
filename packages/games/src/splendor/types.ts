export type GemColor = 'white' | 'blue' | 'green' | 'red' | 'black';
export type TokenColor = GemColor | 'gold';

export const GEM_COLORS: readonly GemColor[] = ['white', 'blue', 'green', 'red', 'black'];
export const TOKEN_COLORS: readonly TokenColor[] = [
  'white',
  'blue',
  'green',
  'red',
  'black',
  'gold',
];

export type GemCost = Record<GemColor, number>;
export type TokenBank = Record<TokenColor, number>;
export type CardTier = 1 | 2 | 3;

export interface SplendorCard {
  id: string;
  tier: CardTier;
  bonus: GemColor;
  points: number;
  cost: GemCost;
}

export interface SplendorNoble {
  id: string;
  name: string;
  points: number;
  req: GemCost;
}

export interface ReservedCard {
  card: SplendorCard;
  isBlind: boolean;
}

export interface SplendorPlayerState {
  id: string;
  name: string;
  avatar: string;
  color: string;
  tokens: TokenBank;
  purchased: SplendorCard[];
  reserved: ReservedCard[];
  nobles: SplendorNoble[];
}

export type SplendorPhase = 'PLAY' | 'RETURN_TOKENS' | 'CHOOSE_NOBLE' | 'GAME_OVER';

export interface SplendorOptions {
  targetPoints: number;
}

export interface SplendorState {
  players: SplendorPlayerState[];
  turnIndex: number;
  roundNumber: number;
  phase: SplendorPhase;
  supply: TokenBank;
  decks: Record<CardTier, SplendorCard[]>;
  market: Record<CardTier, Array<SplendorCard | null>>;
  nobles: SplendorNoble[];
  eligibleNobleIds: string[];
  targetPoints: number;
  endTriggeredBy: string | null;
  lastActionSummary: string | null;
}

export type SplendorAction =
  | { type: 'TAKE_GEMS'; gems: GemColor[] }
  | { type: 'RESERVE_CARD'; tier: CardTier; cardId?: string }
  | { type: 'BUY_CARD'; source: 'market' | 'reserved'; cardId: string; tier?: CardTier }
  | { type: 'RETURN_TOKENS'; tokens: Partial<TokenBank> }
  | { type: 'CHOOSE_NOBLE'; nobleId: string }
  | { type: 'PASS' };

export interface SplendorReservedView {
  id?: string;
  tier: CardTier;
  bonus?: GemColor;
  points?: number;
  cost?: GemCost;
  isBlind: boolean;
  hidden: boolean;
}

export interface SplendorPlayerView {
  id: string;
  name: string;
  avatar: string;
  color: string;
  tokens: TokenBank;
  tokenCount: number;
  bonuses: GemCost;
  purchasedCount: number;
  purchased: SplendorCard[];
  reservedCount: number;
  reserved: SplendorReservedView[];
  nobles: SplendorNoble[];
  points: number;
}

export interface SplendorView {
  players: SplendorPlayerView[];
  currentPlayerId: string;
  roundNumber: number;
  phase: SplendorPhase;
  supply: TokenBank;
  deckCounts: Record<CardTier, number>;
  market: Record<CardTier, Array<SplendorCard | null>>;
  nobles: SplendorNoble[];
  eligibleNobleIds: string[];
  targetPoints: number;
  endTriggeredBy: string | null;
  lastActionSummary: string | null;
}
