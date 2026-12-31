import type { Flip7Card, Flip7ModifierKind } from './types.js';

export const FLIP7_MODIFIER_SPECS: ReadonlyArray<{
  mod: Flip7ModifierKind;
  label: string;
  amount: number;
}> = [
  { mod: 'plus_2', label: '+2', amount: 2 },
  { mod: 'plus_4', label: '+4', amount: 4 },
  { mod: 'plus_6', label: '+6', amount: 6 },
  { mod: 'plus_8', label: '+8', amount: 8 },
  { mod: 'plus_10', label: '+10', amount: 10 },
  { mod: 'times_2', label: '×2', amount: 2 },
];

/** Official 94-card Flip 7 deck: 79 numbers (1×0, n×n for 1..12) + 9 actions (3 each) + 6 modifiers. */
export function buildFlip7Deck(): Flip7Card[] {
  const deck: Flip7Card[] = [];
  deck.push({ id: 'f7-num-0-1', kind: 'number', value: 0, label: '0' });
  for (let v = 1; v <= 12; v++) {
    for (let i = 1; i <= v; i++) {
      deck.push({ id: `f7-num-${v}-${i}`, kind: 'number', value: v, label: String(v) });
    }
  }
  for (const spec of FLIP7_MODIFIER_SPECS) {
    deck.push({ id: `f7-mod-${spec.mod}`, kind: 'modifier', ...spec });
  }
  for (let i = 1; i <= 3; i++) {
    deck.push({ id: `f7-act-freeze-${i}`, kind: 'action', action: 'freeze', label: 'Freeze' });
    deck.push({
      id: `f7-act-flip3-${i}`,
      kind: 'action',
      action: 'flip_three',
      label: 'Flip Three',
    });
    deck.push({
      id: `f7-act-sc-${i}`,
      kind: 'action',
      action: 'second_chance',
      label: 'Second Chance',
    });
  }
  return deck;
}

export const FLIP7_DECK_SIZE = 94;
export const FLIP7_VALUE_COUNTS: Readonly<Record<number, number>> = {
  0: 1,
  1: 1,
  2: 2,
  3: 3,
  4: 4,
  5: 5,
  6: 6,
  7: 7,
  8: 8,
  9: 9,
  10: 10,
  11: 11,
  12: 12,
};
