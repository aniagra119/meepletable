export type Habitat = 'forest' | 'grassland' | 'wetland';
export type FoodType = 'invertebrate' | 'seed' | 'fish' | 'fruit' | 'rodent';
export type DieFace = FoodType | 'invertebrate_or_seed';
export type FoodCostSlot = FoodType | 'wild';
export type NestType = 'bowl' | 'cavity' | 'ground' | 'platform' | 'star';
export type PowerColor = 'white' | 'brown' | 'pink';
export type PinkTrigger =
  | 'play_bird_any'
  | 'play_bird_grassland'
  | 'play_bird_wetland'
  | 'lay_eggs'
  | 'predator';

export type BirdPowerEffect =
  | { kind: 'gain_food_supply'; food: FoodType; count: number }
  | { kind: 'gain_food_feeder'; allowed?: readonly FoodType[]; count: number }
  | { kind: 'all_gain_food_supply'; food: FoodType }
  | { kind: 'lay_eggs'; count: number; nestFilter?: NestType }
  | { kind: 'draw_cards'; count: number }
  | { kind: 'draw_and_discard'; draw: number; keep: number }
  | { kind: 'tuck_from_hand_draw'; draw: number }
  | { kind: 'tuck_from_hand_egg'; eggs: number }
  | { kind: 'predator_wingspan'; maxWingspanCm: number }
  | { kind: 'predator_die'; targetFood: FoodType };

export interface BirdCard {
  id: string;
  name: string;
  scientificName: string;
  habitats: readonly Habitat[];
  foodCost: readonly FoodCostSlot[];
  points: number;
  nest: NestType;
  eggLimit: number;
  wingspanCm: number;
  powerColor: PowerColor | null;
  pinkTrigger?: PinkTrigger;
  powerText: string;
  powerEffect: BirdPowerEffect | null;
}

export interface PlacedBird {
  card: BirdCard;
  eggs: number;
  cachedFood: number;
  tuckedCards: number;
}

export interface BonusCard {
  id: string;
  name: string;
  description: string;
  tiers: readonly { minCount: number; points: number }[];
  predicateId: string;
}

export interface RoundGoal {
  id: string;
  name: string;
  description: string;
  metricId: string;
}

export type FoodSupply = Record<FoodType, number>;

export interface WingspanPlayerState {
  id: string;
  name: string;
  avatar: string;
  color: string;
  hand: BirdCard[];
  bonusCards: BonusCard[];
  food: FoodSupply;
  habitats: Record<Habitat, PlacedBird[]>;
  actionCubesRemaining: number;
  roundGoalPoints: number[];
  pinkUsedThisCycle: Record<string, boolean>;
  /** Opening draft tracking */
  draftPool: BirdCard[] | null;
  bonusDraftPool: BonusCard[] | null;
  draftDone: boolean;
}

export type PendingStep =
  | {
      kind: 'PICK_FEEDER_DICE';
      playerId: string;
      remaining: number;
      allowed?: readonly FoodType[];
      sourceLabel: string;
    }
  | {
      kind: 'LAY_EGGS';
      playerId: string;
      remaining: number;
      nestFilter?: NestType;
      sourceLabel: string;
    }
  | {
      kind: 'DRAW_CARDS';
      playerId: string;
      remaining: number;
      sourceLabel: string;
    }
  | {
      kind: 'KEEP_DRAWN_CARDS';
      playerId: string;
      drawn: BirdCard[];
      keepCount: number;
      sourceLabel: string;
    }
  | {
      kind: 'OPTIONAL_TUCK';
      playerId: string;
      habitat: Habitat;
      slotIndex: number;
      reward: 'draw' | 'egg';
      rewardCount: number;
      sourceLabel: string;
    };

export interface BrownQueueItem {
  habitat: Habitat;
  slotIndex: number;
}

export interface WingspanOptions {
  totalRounds: number; // 4 (standard) or 2 (quick)
}

export type WingspanPhase = 'OPENING_DRAFT' | 'TURN' | 'RESOLVING' | 'GAME_OVER';

export interface WingspanState {
  players: WingspanPlayerState[];
  roundNumber: number;
  totalRounds: number;
  firstPlayerIndex: number;
  turnIndex: number;
  phase: WingspanPhase;
  birdDeck: BirdCard[];
  birdDiscard: BirdCard[];
  birdTray: BirdCard[]; // up to 3 face-up cards
  bonusDeck: BonusCard[];
  birdfeeder: DieFace[];
  roundGoals: RoundGoal[];
  pendingStep: PendingStep | null;
  brownQueue: BrownQueueItem[];
  activeHabitatTurn: Habitat | null;
  lastEventText: string | null;
}

export type WingspanAction =
  | {
      type: 'SUBMIT_OPENING_DRAFT';
      keepBirdIds: string[];
      discardFoods: FoodType[];
      bonusCardId: string;
    }
  | {
      type: 'PLAY_BIRD';
      cardId: string;
      habitat: Habitat;
      foodSpent: FoodType[];
      eggPayments: Array<{ habitat: Habitat; slotIndex: number }>;
    }
  | {
      type: 'ACTIVATE_HABITAT';
      habitat: Habitat;
      /** Optional 1-for-1 trade on rows 1 or 3 */
      tradeBonus?: boolean;
      tradeFood?: FoodType;
      tradeCardId?: string;
      tradeEggFrom?: { habitat: Habitat; slotIndex: number };
    }
  | { type: 'TAKE_FEEDER_DIE'; dieIndex: number; asFood?: FoodType }
  | { type: 'REROLL_FEEDER' }
  | { type: 'PLACE_EGGS'; targets: Array<{ habitat: Habitat; slotIndex: number }> }
  | { type: 'DRAW_BIRD_CARD'; source: 'deck' | 'tray'; trayIndex?: number }
  | { type: 'KEEP_CARDS'; keepIds: string[] }
  | { type: 'TUCK_CARD'; cardId: string }
  | { type: 'SKIP_STEP' };

export interface WingspanView {
  players: Array<{
    id: string;
    name: string;
    avatar: string;
    color: string;
    handCount: number;
    hand: BirdCard[] | null;
    bonusCardCount: number;
    bonusCards: BonusCard[] | null;
    food: FoodSupply;
    habitats: Record<Habitat, PlacedBird[]>;
    actionCubesRemaining: number;
    roundGoalPoints: number[];
    draftDone: boolean;
    draftPool: BirdCard[] | null;
    bonusDraftPool: BonusCard[] | null;
  }>;
  roundNumber: number;
  totalRounds: number;
  firstPlayerIndex: number;
  turnIndex: number;
  currentPlayerId: string;
  activePlayerIds: string[];
  phase: WingspanPhase;
  birdDeckCount: number;
  birdDiscardCount: number;
  birdTray: BirdCard[];
  birdfeeder: DieFace[];
  canRerollFeeder: boolean;
  roundGoals: RoundGoal[];
  pendingStep: PendingStep | null;
  lastEventText: string | null;
}
