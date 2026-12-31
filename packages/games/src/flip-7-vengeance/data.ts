import type { VengeanceCard, VengeanceModifierKind } from './types.js';

export const VENGEANCE_MODIFIER_SPECS: ReadonlyArray<{
  mod: VengeanceModifierKind;
  label: string;
  amount: number;
}> = [
  { mod: 'div_2', label: '÷2', amount: 2 },
  { mod: 'minus_2', label: '-2', amount: 2 },
  { mod: 'minus_4', label: '-4', amount: 4 },
  { mod: 'minus_6', label: '-6', amount: 6 },
  { mod: 'minus_8', label: '-8', amount: 8 },
  { mod: 'minus_10', label: '-10', amount: 10 },
];

/**
 * Official 108-card Flip 7: With a Vengeance deck:
 * - 92 Number cards (1×0 Zero Curse, 1..6, 6×7 + 1×Unlucky 7, 8..12, 12×13 + 1×Lucky 13)
 * - 6 Red Negative Modifiers (÷2, -2, -4, -6, -8, -10)
 * - 10 Vengeance Actions (2 each: Flip Four, Just One More, Steal, Swap, Discard)
 */
export function buildVengeanceDeck(): VengeanceCard[] {
  const deck: VengeanceCard[] = [];
  deck.push({
    id: 'fv-num-0-1',
    kind: 'number',
    value: 0,
    label: '0',
    special: 'zero_curse',
  });
  for (let v = 1; v <= 13; v++) {
    for (let i = 1; i <= v; i++) {
      if (v === 7 && i === v) {
        deck.push({
          id: 'fv-num-7-unlucky',
          kind: 'number',
          value: 7,
          label: 'Unlucky 7',
          special: 'unlucky_7',
        });
      } else if (v === 13 && i === v) {
        deck.push({
          id: 'fv-num-13-lucky',
          kind: 'number',
          value: 13,
          label: 'Lucky 13',
          special: 'lucky_13',
        });
      } else {
        deck.push({ id: `fv-num-${v}-${i}`, kind: 'number', value: v, label: String(v) });
      }
    }
  }
  for (const spec of VENGEANCE_MODIFIER_SPECS) {
    deck.push({ id: `fv-mod-${spec.mod}`, kind: 'modifier', ...spec });
  }
  for (let i = 1; i <= 2; i++) {
    deck.push({ id: `fv-act-flip4-${i}`, kind: 'action', action: 'flip_four', label: 'Flip Four' });
    deck.push({
      id: `fv-act-jom-${i}`,
      kind: 'action',
      action: 'just_one_more',
      label: 'Just One More',
    });
    deck.push({ id: `fv-act-steal-${i}`, kind: 'action', action: 'steal', label: 'Steal' });
    deck.push({ id: `fv-act-swap-${i}`, kind: 'action', action: 'swap', label: 'Swap' });
    deck.push({ id: `fv-act-discard-${i}`, kind: 'action', action: 'discard', label: 'Discard' });
  }
  return deck;
}

export const VENGEANCE_DECK_SIZE = 108;
export const VENGEANCE_VALUE_COUNTS: Readonly<Record<number, number>> = {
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
  13: 13,
};
