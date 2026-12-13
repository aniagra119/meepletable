import type { MerchantCard, PointCard, SpiceBag, SpiceType } from './types.js';

export const SPICE_ORDER: readonly SpiceType[] = ['yellow', 'red', 'green', 'brown'];

export function emptyBag(): SpiceBag {
  return { yellow: 0, red: 0, green: 0, brown: 0 };
}

export function bag(y = 0, r = 0, g = 0, b = 0): SpiceBag {
  return { yellow: y, red: r, green: g, brown: b };
}

export function totalSpices(b: SpiceBag): number {
  return b.yellow + b.red + b.green + b.brown;
}

export function createStarterHand(playerId: string): MerchantCard[] {
  return [
    {
      id: `starter-prod-${playerId}`,
      isStarter: true,
      kind: 'produce',
      label: 'Create 2 Yellow',
      produce: { yellow: 2 },
    },
    {
      id: `starter-upg-${playerId}`,
      isStarter: true,
      kind: 'upgrade',
      label: 'Upgrade 2',
      upgradeSteps: 2,
    },
  ];
}

export const MERCHANT_DECK_DATA: readonly MerchantCard[] = [
  // Produce cards
  { id: 'm01', kind: 'produce', label: '3 Yellow', produce: { yellow: 3 } },
  { id: 'm02', kind: 'produce', label: '4 Yellow', produce: { yellow: 4 } },
  { id: 'm03', kind: 'produce', label: '1 Red, 1 Yellow', produce: { red: 1, yellow: 1 } },
  { id: 'm04', kind: 'produce', label: '1 Red, 2 Yellow', produce: { red: 1, yellow: 2 } },
  { id: 'm05', kind: 'produce', label: '2 Red', produce: { red: 2 } },
  { id: 'm06', kind: 'produce', label: '1 Green', produce: { green: 1 } },
  { id: 'm07', kind: 'produce', label: '1 Green, 1 Yellow', produce: { green: 1, yellow: 1 } },
  { id: 'm08', kind: 'produce', label: '1 Brown', produce: { brown: 1 } },
  // Upgrade card (1× Upgrade 3 in official 43-card deck)
  { id: 'm11', kind: 'upgrade', label: 'Upgrade 3', upgradeSteps: 3 },
  // Trade cards (34 unique trades)
  { id: 'm09', kind: 'trade', label: '2R → 1B, 1Y', give: { red: 2 }, receive: { brown: 1, yellow: 1 } },
  { id: 'm10', kind: 'trade', label: '1R, 1G → 1B, 2Y', give: { red: 1, green: 1 }, receive: { brown: 1, yellow: 2 } },
  { id: 'm12', kind: 'trade', label: '1B → 2R, 2Y', give: { brown: 1 }, receive: { red: 2, yellow: 2 } },
  { id: 'm13', kind: 'trade', label: '2Y → 2R', give: { yellow: 2 }, receive: { red: 2 } },
  { id: 'm14', kind: 'trade', label: '2Y → 1G', give: { yellow: 2 }, receive: { green: 1 } },
  { id: 'm15', kind: 'trade', label: '3Y → 3R', give: { yellow: 3 }, receive: { red: 3 } },
  { id: 'm16', kind: 'trade', label: '3Y → 1G, 1R', give: { yellow: 3 }, receive: { green: 1, red: 1 } },
  { id: 'm17', kind: 'trade', label: '3Y → 1B', give: { yellow: 3 }, receive: { brown: 1 } },
  { id: 'm18', kind: 'trade', label: '4Y → 2G', give: { yellow: 4 }, receive: { green: 2 } },
  { id: 'm19', kind: 'trade', label: '4Y → 1B, 1R', give: { yellow: 4 }, receive: { brown: 1, red: 1 } },
  { id: 'm20', kind: 'trade', label: '5Y → 2B', give: { yellow: 5 }, receive: { brown: 2 } },
  { id: 'm21', kind: 'trade', label: '5Y → 3G', give: { yellow: 5 }, receive: { green: 3 } },
  { id: 'm22', kind: 'trade', label: '1R → 3Y', give: { red: 1 }, receive: { yellow: 3 } },
  { id: 'm23', kind: 'trade', label: '2R → 2G', give: { red: 2 }, receive: { green: 2 } },
  { id: 'm24', kind: 'trade', label: '2R → 1B, 2Y', give: { red: 2 }, receive: { brown: 1, yellow: 2 } },
  { id: 'm25', kind: 'trade', label: '2R → 1G, 3Y', give: { red: 2 }, receive: { green: 1, yellow: 3 } },
  { id: 'm26', kind: 'trade', label: '3R → 2B', give: { red: 3 }, receive: { brown: 2 } },
  { id: 'm27', kind: 'trade', label: '3R → 3G', give: { red: 3 }, receive: { green: 3 } },
  { id: 'm28', kind: 'trade', label: '3R → 1B, 1G, 1Y', give: { red: 3 }, receive: { brown: 1, green: 1, yellow: 1 } },
  { id: 'm29', kind: 'trade', label: '1G → 1R, 4Y', give: { green: 1 }, receive: { red: 1, yellow: 4 } },
  { id: 'm30', kind: 'trade', label: '1G → 2R, 1Y', give: { green: 1 }, receive: { red: 2, yellow: 1 } },
  { id: 'm31', kind: 'trade', label: '1G → 3R', give: { green: 1 }, receive: { red: 3 } },
  { id: 'm32', kind: 'trade', label: '2G → 2B', give: { green: 2 }, receive: { brown: 2 } },
  { id: 'm33', kind: 'trade', label: '2G → 1B, 2R', give: { green: 2 }, receive: { brown: 1, red: 2 } },
  { id: 'm34', kind: 'trade', label: '2G → 2B, 1Y', give: { green: 2 }, receive: { brown: 2, yellow: 1 } },
  { id: 'm35', kind: 'trade', label: '3G → 3B', give: { green: 3 }, receive: { brown: 3 } },
  { id: 'm36', kind: 'trade', label: '1B → 2G', give: { brown: 1 }, receive: { green: 2 } },
  { id: 'm37', kind: 'trade', label: '1B → 1G, 3Y', give: { brown: 1 }, receive: { green: 1, yellow: 3 } },
  { id: 'm38', kind: 'trade', label: '1B → 1G, 1R, 1Y', give: { brown: 1 }, receive: { green: 1, red: 1, yellow: 1 } },
  { id: 'm39', kind: 'trade', label: '1B → 3R', give: { brown: 1 }, receive: { red: 3 } },
  { id: 'm40', kind: 'trade', label: '2B → 3G, 2R', give: { brown: 2 }, receive: { green: 3, red: 2 } },
  { id: 'm41', kind: 'trade', label: '1Y, 1R → 1B', give: { yellow: 1, red: 1 }, receive: { brown: 1 } },
  { id: 'm42', kind: 'trade', label: '2Y, 1R → 2G', give: { yellow: 2, red: 1 }, receive: { green: 2 } },
  { id: 'm43', kind: 'trade', label: '1Y, 1G → 1B, 1R', give: { yellow: 1, green: 1 }, receive: { brown: 1, red: 1 } },
];

export const POINT_DECK_DATA: readonly PointCard[] = [
  { id: 'p01', points: 6, cost: bag(2, 2, 0, 0) },
  { id: 'p02', points: 7, cost: bag(3, 2, 0, 0) },
  { id: 'p03', points: 8, cost: bag(2, 3, 0, 0) },
  { id: 'p04', points: 8, cost: bag(0, 4, 0, 0) },
  { id: 'p05', points: 9, cost: bag(2, 0, 2, 0) },
  { id: 'p06', points: 9, cost: bag(0, 2, 2, 0) },
  { id: 'p07', points: 10, cost: bag(0, 5, 0, 0) },
  { id: 'p08', points: 10, cost: bag(2, 2, 1, 0) },
  { id: 'p09', points: 11, cost: bag(3, 0, 2, 0) },
  { id: 'p10', points: 11, cost: bag(0, 3, 2, 0) },
  { id: 'p11', points: 12, cost: bag(0, 0, 4, 0) },
  { id: 'p12', points: 12, cost: bag(2, 0, 0, 2) },
  { id: 'p13', points: 12, cost: bag(0, 2, 2, 1) },
  { id: 'p14', points: 13, cost: bag(0, 2, 3, 0) },
  { id: 'p15', points: 13, cost: bag(2, 1, 1, 1) },
  { id: 'p16', points: 14, cost: bag(0, 0, 2, 2) },
  { id: 'p17', points: 14, cost: bag(0, 3, 0, 2) },
  { id: 'p18', points: 14, cost: bag(3, 1, 1, 1) },
  { id: 'p19', points: 15, cost: bag(0, 0, 5, 0) },
  { id: 'p20', points: 15, cost: bag(2, 2, 0, 2) },
  { id: 'p21', points: 15, cost: bag(0, 2, 0, 3) },
  { id: 'p22', points: 16, cost: bag(0, 0, 0, 4) },
  { id: 'p23', points: 16, cost: bag(0, 2, 3, 1) },
  { id: 'p24', points: 16, cost: bag(1, 3, 1, 1) },
  { id: 'p25', points: 17, cost: bag(0, 0, 3, 2) },
  { id: 'p26', points: 17, cost: bag(2, 0, 2, 2) },
  { id: 'p27', points: 18, cost: bag(0, 0, 2, 3) },
  { id: 'p28', points: 18, cost: bag(0, 3, 2, 2) },
  { id: 'p29', points: 18, cost: bag(1, 1, 3, 1) },
  { id: 'p30', points: 19, cost: bag(0, 2, 2, 2) },
  { id: 'p31', points: 19, cost: bag(1, 1, 1, 3) },
  { id: 'p32', points: 20, cost: bag(0, 0, 0, 5) },
  { id: 'p33', points: 20, cost: bag(0, 2, 0, 4) },
  { id: 'p34', points: 20, cost: bag(0, 0, 3, 3) },
  { id: 'p35', points: 12, cost: bag(1, 1, 1, 1) },
  { id: 'p36', points: 14, cost: bag(2, 0, 1, 2) },
];
