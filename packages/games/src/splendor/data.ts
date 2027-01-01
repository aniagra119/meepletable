import type { CardTier, GemColor, GemCost, SplendorCard, SplendorNoble } from './types.js';

function cost(white = 0, blue = 0, green = 0, red = 0, black = 0): GemCost {
  return { white, blue, green, red, black };
}

function card(
  id: string,
  tier: CardTier,
  bonus: GemColor,
  points: number,
  white: number,
  blue: number,
  green: number,
  red: number,
  black: number,
): SplendorCard {
  return { id, tier, bonus, points, cost: cost(white, blue, green, red, black) };
}

/**
 * Exact 90 development cards from the printed Space Cowboys base game (40 / 30 / 20).
 * Helper arguments: (id, tier, bonus, points, white, blue, green, red, black).
 */
export const SPLENDOR_DECK_DATA: readonly SplendorCard[] = [
  // Tier 1 (40 cards: 8 per bonus color)
  // Black (Onyx)
  card('sp-t1-1', 1, 'black', 0, 1, 1, 1, 1, 0),
  card('sp-t1-2', 1, 'black', 0, 1, 2, 1, 1, 0),
  card('sp-t1-3', 1, 'black', 0, 2, 2, 0, 1, 0),
  card('sp-t1-4', 1, 'black', 0, 0, 0, 1, 3, 1),
  card('sp-t1-5', 1, 'black', 0, 0, 0, 2, 1, 0),
  card('sp-t1-6', 1, 'black', 0, 2, 0, 2, 0, 0),
  card('sp-t1-7', 1, 'black', 0, 0, 0, 3, 0, 0),
  card('sp-t1-8', 1, 'black', 1, 0, 4, 0, 0, 0),
  // Blue (Sapphire)
  card('sp-t1-9', 1, 'blue', 0, 1, 0, 1, 1, 1),
  card('sp-t1-10', 1, 'blue', 0, 1, 0, 1, 2, 1),
  card('sp-t1-11', 1, 'blue', 0, 1, 0, 2, 2, 0),
  card('sp-t1-12', 1, 'blue', 0, 0, 1, 3, 1, 0),
  card('sp-t1-13', 1, 'blue', 0, 1, 0, 0, 0, 2),
  card('sp-t1-14', 1, 'blue', 0, 0, 0, 2, 0, 2),
  card('sp-t1-15', 1, 'blue', 0, 0, 0, 0, 0, 3),
  card('sp-t1-16', 1, 'blue', 1, 0, 0, 0, 4, 0),
  // White (Diamond)
  card('sp-t1-17', 1, 'white', 0, 0, 1, 1, 1, 1),
  card('sp-t1-18', 1, 'white', 0, 0, 1, 2, 1, 1),
  card('sp-t1-19', 1, 'white', 0, 0, 2, 2, 0, 1),
  card('sp-t1-20', 1, 'white', 0, 3, 1, 0, 0, 1),
  card('sp-t1-21', 1, 'white', 0, 0, 0, 0, 2, 1),
  card('sp-t1-22', 1, 'white', 0, 0, 2, 0, 0, 2),
  card('sp-t1-23', 1, 'white', 0, 0, 3, 0, 0, 0),
  card('sp-t1-24', 1, 'white', 1, 0, 0, 4, 0, 0),
  // Green (Emerald)
  card('sp-t1-25', 1, 'green', 0, 1, 1, 0, 1, 1),
  card('sp-t1-26', 1, 'green', 0, 1, 1, 0, 1, 2),
  card('sp-t1-27', 1, 'green', 0, 0, 1, 0, 2, 2),
  card('sp-t1-28', 1, 'green', 0, 1, 3, 1, 0, 0),
  card('sp-t1-29', 1, 'green', 0, 2, 1, 0, 0, 0),
  card('sp-t1-30', 1, 'green', 0, 0, 2, 0, 2, 0),
  card('sp-t1-31', 1, 'green', 0, 0, 0, 0, 3, 0),
  card('sp-t1-32', 1, 'green', 1, 0, 0, 0, 0, 4),
  // Red (Ruby)
  card('sp-t1-33', 1, 'red', 0, 1, 1, 1, 0, 1),
  card('sp-t1-34', 1, 'red', 0, 2, 1, 1, 0, 1),
  card('sp-t1-35', 1, 'red', 0, 2, 0, 1, 0, 2),
  card('sp-t1-36', 1, 'red', 0, 1, 0, 0, 1, 3),
  card('sp-t1-37', 1, 'red', 0, 0, 2, 1, 0, 0),
  card('sp-t1-38', 1, 'red', 0, 2, 0, 0, 2, 0),
  card('sp-t1-39', 1, 'red', 0, 3, 0, 0, 0, 0),
  card('sp-t1-40', 1, 'red', 1, 4, 0, 0, 0, 0),

  // Tier 2 (30 cards: 6 per bonus color)
  // Black (Onyx)
  card('sp-t2-1', 2, 'black', 1, 3, 2, 2, 0, 0),
  card('sp-t2-2', 2, 'black', 1, 3, 0, 3, 0, 2),
  card('sp-t2-3', 2, 'black', 2, 0, 1, 4, 2, 0),
  card('sp-t2-4', 2, 'black', 2, 0, 0, 5, 3, 0),
  card('sp-t2-5', 2, 'black', 2, 5, 0, 0, 0, 0),
  card('sp-t2-6', 2, 'black', 3, 0, 0, 0, 0, 6),
  // Blue (Sapphire)
  card('sp-t2-7', 2, 'blue', 1, 0, 2, 2, 3, 0),
  card('sp-t2-8', 2, 'blue', 1, 0, 2, 3, 0, 3),
  card('sp-t2-9', 2, 'blue', 2, 5, 3, 0, 0, 0),
  card('sp-t2-10', 2, 'blue', 2, 2, 0, 0, 1, 4),
  card('sp-t2-11', 2, 'blue', 2, 0, 5, 0, 0, 0),
  card('sp-t2-12', 2, 'blue', 3, 0, 6, 0, 0, 0),
  // White (Diamond)
  card('sp-t2-13', 2, 'white', 1, 0, 0, 3, 2, 2),
  card('sp-t2-14', 2, 'white', 1, 2, 3, 0, 3, 0),
  card('sp-t2-15', 2, 'white', 2, 0, 0, 1, 4, 2),
  card('sp-t2-16', 2, 'white', 2, 0, 0, 0, 5, 3),
  card('sp-t2-17', 2, 'white', 2, 0, 0, 0, 5, 0),
  card('sp-t2-18', 2, 'white', 3, 6, 0, 0, 0, 0),
  // Green (Emerald)
  card('sp-t2-19', 2, 'green', 1, 3, 0, 2, 3, 0),
  card('sp-t2-20', 2, 'green', 1, 2, 3, 0, 0, 2),
  card('sp-t2-21', 2, 'green', 2, 4, 2, 0, 0, 1),
  card('sp-t2-22', 2, 'green', 2, 0, 5, 3, 0, 0),
  card('sp-t2-23', 2, 'green', 2, 0, 0, 5, 0, 0),
  card('sp-t2-24', 2, 'green', 3, 0, 0, 6, 0, 0),
  // Red (Ruby)
  card('sp-t2-25', 2, 'red', 1, 2, 0, 0, 2, 3),
  card('sp-t2-26', 2, 'red', 1, 0, 3, 0, 2, 3),
  card('sp-t2-27', 2, 'red', 2, 1, 4, 2, 0, 0),
  card('sp-t2-28', 2, 'red', 2, 3, 0, 0, 0, 5),
  card('sp-t2-29', 2, 'red', 2, 0, 0, 0, 0, 5),
  card('sp-t2-30', 2, 'red', 3, 0, 0, 0, 6, 0),

  // Tier 3 (20 cards: 4 per bonus color)
  // Black (Onyx)
  card('sp-t3-1', 3, 'black', 3, 3, 3, 5, 3, 0),
  card('sp-t3-2', 3, 'black', 4, 0, 0, 0, 7, 0),
  card('sp-t3-3', 3, 'black', 4, 0, 0, 3, 6, 3),
  card('sp-t3-4', 3, 'black', 5, 0, 0, 0, 7, 3),
  // Blue (Sapphire)
  card('sp-t3-5', 3, 'blue', 3, 3, 0, 3, 3, 5),
  card('sp-t3-6', 3, 'blue', 4, 7, 0, 0, 0, 0),
  card('sp-t3-7', 3, 'blue', 4, 6, 3, 0, 0, 3),
  card('sp-t3-8', 3, 'blue', 5, 7, 3, 0, 0, 0),
  // White (Diamond)
  card('sp-t3-9', 3, 'white', 3, 0, 3, 3, 5, 3),
  card('sp-t3-10', 3, 'white', 4, 0, 0, 0, 0, 7),
  card('sp-t3-11', 3, 'white', 4, 3, 0, 0, 3, 6),
  card('sp-t3-12', 3, 'white', 5, 3, 0, 0, 0, 7),
  // Green (Emerald)
  card('sp-t3-13', 3, 'green', 3, 5, 3, 0, 3, 3),
  card('sp-t3-14', 3, 'green', 4, 0, 7, 0, 0, 0),
  card('sp-t3-15', 3, 'green', 4, 3, 6, 3, 0, 0),
  card('sp-t3-16', 3, 'green', 5, 0, 7, 3, 0, 0),
  // Red (Ruby)
  card('sp-t3-17', 3, 'red', 3, 3, 5, 3, 0, 3),
  card('sp-t3-18', 3, 'red', 4, 0, 0, 7, 0, 0),
  card('sp-t3-19', 3, 'red', 4, 0, 3, 6, 3, 0),
  card('sp-t3-20', 3, 'red', 5, 0, 0, 7, 3, 0),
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
