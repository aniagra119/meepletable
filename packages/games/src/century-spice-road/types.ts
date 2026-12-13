export type SpiceType = 'yellow' | 'red' | 'green' | 'brown';

export type SpiceBag = Record<SpiceType, number>;

export type MerchantKind = 'produce' | 'upgrade' | 'trade';

export interface MerchantCard {
  id: string;
  isStarter?: boolean;
  kind: MerchantKind;
  label: string;
  /** For 'produce': spices gained */
  produce?: Partial<SpiceBag>;
  /** For 'upgrade': total upgrade steps */
  upgradeSteps?: number;
  /** For 'trade': input -> output */
  give?: Partial<SpiceBag>;
  receive?: Partial<SpiceBag>;
}

export interface MarketSlot {
  card: MerchantCard;
  spices: SpiceBag;
}

export interface PointCard {
  id: string;
  points: number;
  cost: SpiceBag;
}

export interface CenturyPlayerState {
  id: string;
  name: string;
  avatar: string;
  color: string;
  caravan: SpiceBag;
  hand: MerchantCard[];
  discard: MerchantCard[];
  claimedPoints: PointCard[];
  goldCoins: number;
  silverCoins: number;
}

export interface CenturyOptions {
  targetPointsOverride: number; // 0 = standard (6 for 2-3p, 5 for 4-5p)
}

export interface CenturyState {
  players: CenturyPlayerState[];
  turnIndex: number;
  roundNumber: number;
  phase: 'PLAY' | 'DISCARD_EXCESS' | 'GAME_OVER';
  endTriggeredBy: string | null;
  targetPointCards?: number;
  merchantDeck: MerchantCard[];
  merchantRow: MarketSlot[];
  pointDeck: PointCard[];
  pointRow: PointCard[];
  goldCoinsRemaining: number;
  silverCoinsRemaining: number;
}

export type CenturyAction =
  | {
      type: 'PLAY_MERCHANT';
      cardId: string;
      /** For upgrade cards: list of spices to upgrade one step each (can repeat same spice index-wise via sequential steps) */
      upgradeSteps?: SpiceType[];
      /** For trade cards: how many times to repeat the trade (default 1) */
      repeat?: number;
    }
  | {
      type: 'ACQUIRE_MERCHANT';
      rowIndex: number;
      /** One spice per skipped card (length === rowIndex) */
      paymentSpices: SpiceType[];
    }
  | {
      type: 'CLAIM_POINT';
      rowIndex: number;
    }
  | {
      type: 'REST';
    }
  | {
      type: 'DISCARD_EXCESS';
      spices: SpiceType[];
    };

export interface CenturyView {
  players: Array<{
    id: string;
    name: string;
    avatar: string;
    color: string;
    caravan: SpiceBag;
    handCount: number;
    hand: MerchantCard[] | null;
    discardCount: number;
    discard: MerchantCard[];
    claimedCount: number;
    claimedPoints: PointCard[] | null;
    claimedPointsTotal: number | null;
    goldCoins: number;
    silverCoins: number;
  }>;
  turnIndex: number;
  firstPlayerId: string;
  currentPlayerId: string;
  roundNumber: number;
  phase: CenturyState['phase'];
  endTriggeredBy: string | null;
  merchantDeckCount: number;
  merchantRow: MarketSlot[];
  pointDeckCount: number;
  pointRow: PointCard[];
  goldCoinsRemaining: number;
  silverCoinsRemaining: number;
  targetPointCards: number;
}
