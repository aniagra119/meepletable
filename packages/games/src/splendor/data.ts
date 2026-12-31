import type { CardTier, GemColor, GemCost, SplendorCard, SplendorNoble } from './types.js';

function cost(white = 0, blue = 0, green = 0, red = 0, black = 0): GemCost {
  return { white, blue, green, red, black };
}

/**
 * Rotate cost distribution cleanly across the 5 gem colors so all 5 bonus colors
 * have balanced, official-style Splendor cost curves (90 cards total: 40/30/20).
 */
const RING: readonly GemColor[] = ['white', 'blue', 'green', 'red', 'black'];

function makeRotatedCost(bonus: GemColor, offsets: Array<[number, number]>): GemCost {
  const idx = RING.indexOf(bonus);
  const c = cost();
  for (const [step, amount] of offsets) {
    const color = RING[(idx + step + 5) % 5]!;
    c[color] += amount;
  }
  return c;
}

interface CardTemplate {
  points: number;
  offsets: Array<[number, number]>;
}

// 8 cards per bonus color × 5 = 40 Level 1 cards (exact official cost patterns)
const TIER_1_TEMPLATES: readonly CardTemplate[] = [
  { points: 0, offsets: [[1, 1], [2, 1], [3, 1], [4, 1]] },
  { points: 0, offsets: [[1, 2], [2, 1], [3, 1], [4, 1]] },
  { points: 0, offsets: [[1, 2], [2, 2], [3, 1]] },
  { points: 0, offsets: [[0, 1], [2, 3], [3, 1]] },
  { points: 0, offsets: [[2, 2], [4, 2]] },
  { points: 0, offsets: [[1, 2], [4, 1]] },
  { points: 0, offsets: [[1, 3]] },
  { points: 1, offsets: [[3, 4]] },
];

// 6 cards per bonus color × 5 = 30 Level 2 cards (exact official cost patterns)
const TIER_2_TEMPLATES: readonly CardTemplate[] = [
  { points: 1, offsets: [[2, 3], [3, 2], [4, 2]] },
  { points: 1, offsets: [[0, 2], [1, 3], [4, 3]] },
  { points: 2, offsets: [[3, 5]] },
  { points: 2, offsets: [[2, 1], [3, 4], [4, 2]] },
  { points: 2, offsets: [[1, 3], [2, 5]] },
  { points: 3, offsets: [[0, 6]] },
];

// 4 cards per bonus color × 5 = 20 Level 3 cards
const TIER_3_TEMPLATES: readonly CardTemplate[] = [
  { points: 3, offsets: [[1, 3], [2, 3], [3, 5], [4, 3]] },
  { points: 4, offsets: [[4, 7]] },
  { points: 4, offsets: [[0, 3], [3, 3], [4, 6]] },
  { points: 5, offsets: [[0, 3], [4, 7]] },
];

function buildTier(tier: CardTier, templates: readonly CardTemplate[]): SplendorCard[] {
  const out: SplendorCard[] = [];
  let seq = 1;
  for (const bonus of RING) {
    for (const tpl of templates) {
      out.push({
        id: `sp-t${tier}-${seq++}`,
        tier,
        bonus,
        points: tpl.points,
        cost: makeRotatedCost(bonus, tpl.offsets),
      });
    }
  }
  return out;
}

export const SPLENDOR_DECK_DATA: readonly SplendorCard[] = [
  ...buildTier(1, TIER_1_TEMPLATES),
  ...buildTier(2, TIER_2_TEMPLATES),
  ...buildTier(3, TIER_3_TEMPLATES),
];

// 10 Official Base-Game Noble Tiles (5 × 4-4, 5 × 3-3-3; 3 Prestige Points each)
export const SPLENDOR_NOBLES_DATA: readonly SplendorNoble[] = [
  { id: 'sp-n1', name: 'Anne of Brittany', points: 3, req: cost(4, 4, 0, 0, 0) },
  { id: 'sp-n2', name: 'Catherine de Medici', points: 3, req: cost(0, 4, 4, 0, 0) },
  { id: 'sp-n3', name: 'Charles Quint', points: 3, req: cost(0, 0, 4, 4, 0) },
  { id: 'sp-n4', name: 'Elizabeth of Austria', points: 3, req: cost(0, 0, 0, 4, 4) },
  { id: 'sp-n5', name: 'Francis I', points: 3, req: cost(4, 0, 0, 0, 4) },
  { id: 'sp-n6', name: 'Henry VIII', points: 3, req: cost(3, 3, 3, 0, 0) },
  { id: 'sp-n7', name: 'Isabella of Castile', points: 3, req: cost(0, 3, 3, 3, 0) },
  { id: 'sp-n8', name: 'Mary Stuart', points: 3, req: cost(0, 0, 3, 3, 3) },
  { id: 'sp-n9', name: 'Niccolo Machiavelli', points: 3, req: cost(3, 0, 0, 3, 3) },
  { id: 'sp-n10', name: 'Suleiman the Magnificent', points: 3, req: cost(3, 3, 0, 0, 3) },
];
