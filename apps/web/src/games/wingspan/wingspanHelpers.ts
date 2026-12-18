export type Habitat = 'forest' | 'grassland' | 'wetland';
export type FoodType = 'invertebrate' | 'seed' | 'fish' | 'fruit' | 'rodent';
export type DieFace = FoodType | 'invertebrate_or_seed';
export type FoodCostSlot = FoodType | 'wild';
export type NestType = 'bowl' | 'cavity' | 'ground' | 'platform' | 'star';
export type PowerColor = 'white' | 'brown' | 'pink';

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
  powerText: string;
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

export interface WingspanPlayerView {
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
}

export interface WingspanView {
  players: WingspanPlayerView[];
  roundNumber: number;
  totalRounds: number;
  firstPlayerIndex: number;
  turnIndex: number;
  currentPlayerId: string;
  activePlayerIds: string[];
  phase: 'OPENING_DRAFT' | 'TURN' | 'RESOLVING' | 'GAME_OVER';
  birdDeckCount: number;
  birdDiscardCount?: number;
  birdTray: BirdCard[];
  birdfeeder: DieFace[];
  canRerollFeeder: boolean;
  roundGoals: RoundGoal[];
  pendingStep: PendingStep | null;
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

export const FOOD_TYPES: readonly FoodType[] = [
  'invertebrate',
  'seed',
  'fish',
  'fruit',
  'rodent',
];

export const EGG_COST_BY_COL = [0, 1, 1, 2, 2] as const;
export const FOREST_YIELD = [1, 1, 2, 2, 3, 3] as const;
export const GRASSLAND_YIELD = [2, 2, 3, 3, 4, 4] as const;
export const WETLAND_YIELD = [1, 1, 2, 2, 3, 3] as const;

export function canPayBirdFood(
  supply: FoodSupply,
  costSlots: readonly FoodCostSlot[],
  foodSpent: readonly FoodType[],
): { ok: true } | { ok: false; error: string } {
  const counts = { ...supply };
  const spent = { invertebrate: 0, seed: 0, fish: 0, fruit: 0, rodent: 0 };
  for (const f of foodSpent) {
    if (counts[f] <= 0) return { ok: false, error: `Not enough ${f} in supply` };
    counts[f] -= 1;
    spent[f] += 1;
  }

  let unmatchedSpecific = 0;
  let wildSlots = 0;
  for (const slot of costSlots) {
    if (slot === 'wild') {
      wildSlots += 1;
    } else if (spent[slot] > 0) {
      spent[slot] -= 1;
    } else {
      unmatchedSpecific += 1;
    }
  }

  const remainingSpent =
    spent.invertebrate + spent.seed + spent.fish + spent.fruit + spent.rodent;
  const needed = wildSlots + unmatchedSpecific * 2;
  if (remainingSpent !== needed) {
    return {
      ok: false,
      error: 'Food payment does not match cost (supports 2-for-1 wild substitution)',
    };
  }
  return { ok: true };
}

export function evaluateBonusCardCount(
  bonus: BonusCard,
  player: { habitats: Record<Habitat, PlacedBird[]> },
): number {
  const all = [
    ...player.habitats.forest,
    ...player.habitats.grassland,
    ...player.habitats.wetland,
  ];
  switch (bonus.predicateId) {
    case 'small_span':
      return all.filter((b) => b.card.wingspanCm < 30).length;
    case 'forest_birds':
      return player.habitats.forest.length;
    case 'grassland_birds':
      return player.habitats.grassland.length;
    case 'wetland_birds':
      return player.habitats.wetland.length;
    case 'smallest_habitat':
      return Math.min(
        player.habitats.forest.length,
        player.habitats.grassland.length,
        player.habitats.wetland.length,
      );
    case 'predator_birds':
      return all.filter((b) => {
        if (b.card.powerColor !== 'brown') return false;
        const t = b.card.powerText.toLowerCase();
        return t.includes('predator') || t.includes('roll outside feeder');
      }).length;
    case 'cavity_nests':
      return all.filter((b) => b.card.nest === 'cavity' || b.card.nest === 'star').length;
    case 'ground_nests':
      return all.filter((b) => b.card.nest === 'ground' || b.card.nest === 'star').length;
    case 'bowl_nests':
      return all.filter((b) => b.card.nest === 'bowl' || b.card.nest === 'star').length;
    case 'platform_nests':
      return all.filter((b) => b.card.nest === 'platform' || b.card.nest === 'star').length;
    case 'birds_with_eggs':
      return all.filter((b) => b.eggs > 0).length;
    case 'large_span':
      return all.filter((b) => b.card.wingspanCm >= 65).length;
    case 'tucked_birds':
      return all.filter((b) => b.tuckedCards > 0).length;
    case 'high_vp':
      return all.filter((b) => b.card.points >= 5).length;
    default:
      return 0;
  }
}

export function evaluateBonusCard(
  bonus: BonusCard,
  player: { habitats: Record<Habitat, PlacedBird[]> },
): number {
  const count = evaluateBonusCardCount(bonus, player);
  let best = 0;
  for (const t of bonus.tiers) {
    if (count >= t.minCount) best = Math.max(best, t.points);
  }
  return best;
}

export function evaluateRoundGoalMetric(
  metricId: string,
  player: { habitats: Record<Habitat, PlacedBird[]> },
): number {
  const all = [
    ...player.habitats.forest,
    ...player.habitats.grassland,
    ...player.habitats.wetland,
  ];
  const sumEggs = (arr: PlacedBird[]) => arr.reduce((s, b) => s + b.eggs, 0);

  switch (metricId) {
    case 'birds_forest':
      return player.habitats.forest.length;
    case 'birds_grassland':
      return player.habitats.grassland.length;
    case 'birds_wetland':
      return player.habitats.wetland.length;
    case 'birds_total':
      return all.length;
    case 'eggs_total':
      return sumEggs(all);
    case 'eggs_cavity':
      return sumEggs(all.filter((b) => b.card.nest === 'cavity' || b.card.nest === 'star'));
    case 'eggs_bowl':
      return sumEggs(all.filter((b) => b.card.nest === 'bowl' || b.card.nest === 'star'));
    case 'eggs_ground':
      return sumEggs(all.filter((b) => b.card.nest === 'ground' || b.card.nest === 'star'));
    case 'eggs_platform':
      return sumEggs(all.filter((b) => b.card.nest === 'platform' || b.card.nest === 'star'));
    case 'egg_sets':
      return Math.min(
        sumEggs(player.habitats.forest),
        sumEggs(player.habitats.grassland),
        sumEggs(player.habitats.wetland),
      );
    case 'tucked_birds':
      return all.filter((b) => b.tuckedCards > 0).length;
    case 'costly_birds':
      return all.filter((b) => b.card.foodCost.length >= 3).length;
    default:
      return 0;
  }
}
