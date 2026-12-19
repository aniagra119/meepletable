import { drawWithReshuffle, type SeededRNG } from '@meepletable/engine';
import { DIE_FACES } from './data.js';
import type {
  BirdCard,
  DieFace,
  FoodCostSlot,
  FoodSupply,
  FoodType,
  Habitat,
  NestType,
  WingspanPlayerState,
  WingspanState,
} from './types.js';

export function rollFeeder(rng: SeededRNG): DieFace[] {
  return Array.from({ length: 5 }, () => rng.pick(DIE_FACES));
}

export function canRerollBirdfeeder(feeder: readonly DieFace[]): boolean {
  if (feeder.length === 0) return true;
  if (feeder.length === 1) return true;
  return feeder.every((d) => d === feeder[0]);
}

export function dieMatchesFood(die: DieFace, food: FoodType): boolean {
  if (die === 'invertebrate_or_seed') {
    return food === 'invertebrate' || food === 'seed';
  }
  return die === food;
}

export function totalFood(f: FoodSupply): number {
  return f.invertebrate + f.seed + f.fish + f.fruit + f.rodent;
}

export function totalEggsForPlayer(p: WingspanPlayerState): number {
  return (['forest', 'grassland', 'wetland'] as Habitat[]).reduce(
    (sum, h) => sum + p.habitats[h].reduce((s, b) => s + b.eggs, 0),
    0,
  );
}

export function remainingEggCapacity(p: WingspanPlayerState, nestFilter?: NestType): number {
  let cap = 0;
  for (const h of ['forest', 'grassland', 'wetland'] as Habitat[]) {
    for (const b of p.habitats[h]) {
      if (!nestFilter || b.card.nest === nestFilter || b.card.nest === 'star') {
        cap += Math.max(0, b.card.eggLimit - b.eggs);
      }
    }
  }
  return cap;
}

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

  // First match specific slots 1-for-1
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
      error: `Food payment does not match cost (supports 2-for-1 wild substitution)`,
    };
  }
  return { ok: true };
}

export function drawBirdFromDeck(
  state: WingspanState,
  rng: SeededRNG,
): { card: BirdCard | null; state: WingspanState } {
  const res = drawWithReshuffle(state.birdDeck, state.birdDiscard, 1, rng);
  if (res.drawn.length === 0) return { card: null, state };
  return {
    card: res.drawn[0]!,
    state: { ...state, birdDeck: res.deck, birdDiscard: res.discard },
  };
}

export function refillBirdTray(state: WingspanState, rng: SeededRNG): WingspanState {
  let next = state;
  const tray = [...next.birdTray];
  while (tray.length < 3) {
    const res = drawBirdFromDeck(next, rng);
    next = res.state;
    if (!res.card) break;
    tray.push(res.card);
  }
  return { ...next, birdTray: tray };
}
