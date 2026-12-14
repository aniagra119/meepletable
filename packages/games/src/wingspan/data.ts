import type {
  BirdCard,
  BirdPowerEffect,
  BonusCard,
  DieFace,
  FoodCostSlot,
  FoodSupply,
  FoodType,
  Habitat,
  NestType,
  PinkTrigger,
  PowerColor,
  RoundGoal,
  WingspanPlayerState,
} from './types.js';

export const FOOD_TYPES: readonly FoodType[] = [
  'invertebrate',
  'seed',
  'fish',
  'fruit',
  'rodent',
];

export const DIE_FACES: readonly DieFace[] = [
  'invertebrate',
  'seed',
  'fish',
  'fruit',
  'rodent',
  'invertebrate_or_seed',
];

export const EGG_COST_BY_COL = [0, 1, 1, 2, 2] as const;
export const CUBES_PER_ROUND = [8, 7, 6, 5] as const;
export const FOREST_YIELD = [1, 1, 2, 2, 3, 3] as const;
export const GRASSLAND_YIELD = [2, 2, 3, 3, 4, 4] as const;
export const WETLAND_YIELD = [1, 1, 2, 2, 3, 3] as const;

export function emptyFood(): FoodSupply {
  return { invertebrate: 0, seed: 0, fish: 0, fruit: 0, rodent: 0 };
}

export function starterFood(): FoodSupply {
  return { invertebrate: 1, seed: 1, fish: 1, fruit: 1, rodent: 1 };
}

interface BirdSeedSpec {
  name: string;
  sci: string;
  hab: readonly Habitat[];
  cost: readonly FoodCostSlot[];
  pts: number;
  nest: NestType;
  eggs: number;
  span: number;
  color: PowerColor | null;
  pinkTrigger?: PinkTrigger;
  text: string;
  eff: BirdPowerEffect | null;
}

const BIRD_SPECS: readonly BirdSeedSpec[] = [
  // Forest & Multi-habitat food engines
  { name: 'Acorn Woodpecker', sci: 'Melanerpes formicivorus', hab: ['forest'], cost: ['seed'], pts: 5, nest: 'cavity', eggs: 4, span: 46, color: 'brown', text: 'Gain 1 seed from supply.', eff: { kind: 'gain_food_supply', food: 'seed', count: 1 } },
  { name: 'Blue Jay', sci: 'Cyanocitta cristata', hab: ['forest'], cost: ['seed', 'wild'], pts: 3, nest: 'bowl', eggs: 4, span: 38, color: 'brown', text: 'Gain 1 seed from feeder if available.', eff: { kind: 'gain_food_feeder', allowed: ['seed'], count: 1 } },
  { name: 'Red-Bellied Woodpecker', sci: 'Melanerpes carolinus', hab: ['forest'], cost: ['invertebrate', 'seed'], pts: 4, nest: 'cavity', eggs: 3, span: 41, color: 'brown', text: 'Gain 1 seed from birdfeeder.', eff: { kind: 'gain_food_feeder', allowed: ['seed'], count: 1 } },
  { name: 'Baltimore Oriole', sci: 'Icterus galbula', hab: ['forest'], cost: ['invertebrate', 'fruit'], pts: 9, nest: 'bowl', eggs: 2, span: 30, color: 'brown', text: 'All players gain 1 fruit from supply.', eff: { kind: 'all_gain_food_supply', food: 'fruit' } },
  { name: 'Ruby-Throated Hummingbird', sci: 'Archilochus colubris', hab: ['forest', 'grassland', 'wetland'], cost: ['wild'], pts: 4, nest: 'bowl', eggs: 2, span: 11, color: 'brown', text: 'All players gain 1 fruit from supply.', eff: { kind: 'all_gain_food_supply', food: 'fruit' } },
  { name: 'Eastern Screech-Owl', sci: 'Megascops asio', hab: ['forest'], cost: ['invertebrate', 'rodent'], pts: 4, nest: 'cavity', eggs: 3, span: 53, color: 'brown', text: 'Roll outside feeder: if rodent, cache 1.', eff: { kind: 'predator_die', targetFood: 'rodent' } },
  { name: 'Great Horned Owl', sci: 'Bubo virginianus', hab: ['forest'], cost: ['rodent', 'rodent'], pts: 8, nest: 'platform', eggs: 2, span: 112, color: 'brown', text: 'Predator: look at deck card; if wingspan < 100cm, tuck it.', eff: { kind: 'predator_wingspan', maxWingspanCm: 100 } },
  { name: 'Barred Owl', sci: 'Strix varia', hab: ['forest'], cost: ['rodent'], pts: 3, nest: 'cavity', eggs: 2, span: 107, color: 'brown', text: 'Predator: if deck card wingspan < 75cm, tuck it.', eff: { kind: 'predator_wingspan', maxWingspanCm: 75 } },
  { name: 'Black-Capped Chickadee', sci: 'Poecile atricapillus', hab: ['forest'], cost: ['invertebrate', 'seed'], pts: 4, nest: 'cavity', eggs: 4, span: 21, color: 'brown', text: 'Gain 1 food from feeder.', eff: { kind: 'gain_food_feeder', count: 1 } },
  { name: 'Tufted Titmouse', sci: 'Baeolophus bicolor', hab: ['forest'], cost: ['invertebrate', 'seed', 'fruit'], pts: 5, nest: 'cavity', eggs: 4, span: 25, color: 'brown', text: 'Gain 1 seed from supply.', eff: { kind: 'gain_food_supply', food: 'seed', count: 1 } },
  { name: 'Rose-Breasted Grosbeak', sci: 'Pheucticus ludovicianus', hab: ['forest'], cost: ['invertebrate', 'seed', 'fruit'], pts: 6, nest: 'bowl', eggs: 3, span: 32, color: 'brown', text: 'Tuck 1 card from hand to lay 1 egg.', eff: { kind: 'tuck_from_hand_egg', eggs: 1 } },
  { name: 'Cedar Waxwing', sci: 'Bombycilla cedrorum', hab: ['forest', 'grassland'], cost: ['fruit', 'fruit'], pts: 3, nest: 'bowl', eggs: 3, span: 26, color: 'brown', text: 'Tuck 1 card from hand to lay 1 egg.', eff: { kind: 'tuck_from_hand_egg', eggs: 1 } },
  { name: 'Downy Woodpecker', sci: 'Dryobates pubescens', hab: ['forest'], cost: ['invertebrate', 'seed'], pts: 3, nest: 'cavity', eggs: 4, span: 30, color: 'white', text: 'When played: draw 2 bird cards.', eff: { kind: 'draw_cards', count: 2 } },
  { name: 'Pileated Woodpecker', sci: 'Dryocopus pileatus', hab: ['forest'], cost: ['invertebrate', 'fruit'], pts: 4, nest: 'cavity', eggs: 3, span: 71, color: 'brown', text: 'Lay 1 egg on any bird with a cavity nest.', eff: { kind: 'lay_eggs', count: 1, nestFilter: 'cavity' } },
  { name: 'Northern Cardinal', sci: 'Cardinalis cardinalis', hab: ['forest'], cost: ['seed', 'fruit'], pts: 3, nest: 'bowl', eggs: 5, span: 28, color: 'brown', text: 'Gain 1 fruit from supply.', eff: { kind: 'gain_food_supply', food: 'fruit', count: 1 } },
  { name: 'American Goldfinch', sci: 'Spinus tristis', hab: ['forest', 'grassland'], cost: ['seed', 'seed'], pts: 3, nest: 'bowl', eggs: 3, span: 20, color: 'white', text: 'When played: gain 3 seed from supply.', eff: { kind: 'gain_food_supply', food: 'seed', count: 3 } },
  { name: 'Scarlet Tanager', sci: 'Piranga olivacea', hab: ['forest'], cost: ['invertebrate', 'fruit'], pts: 4, nest: 'bowl', eggs: 3, span: 29, color: 'white', text: 'When played: draw 2 cards.', eff: { kind: 'draw_cards', count: 2 } },
  { name: 'Spotted Owl', sci: 'Strix occidentalis', hab: ['forest'], cost: ['rodent', 'rodent'], pts: 5, nest: 'cavity', eggs: 2, span: 102, color: 'white', text: 'When played: draw 3 cards, keep 1.', eff: { kind: 'draw_and_discard', draw: 3, keep: 1 } },
  { name: 'Cooper’s Hawk', sci: 'Accipiter cooperii', hab: ['forest'], cost: ['rodent', 'rodent'], pts: 3, nest: 'platform', eggs: 3, span: 79, color: 'brown', text: 'Predator: if deck card wingspan < 50cm, tuck it.', eff: { kind: 'predator_wingspan', maxWingspanCm: 50 } },
  { name: 'Broad-Winged Hawk', sci: 'Buteo platypterus', hab: ['forest'], cost: ['rodent', 'wild'], pts: 4, nest: 'platform', eggs: 2, span: 91, color: 'brown', text: 'Roll outside feeder: if rodent, cache 1.', eff: { kind: 'predator_die', targetFood: 'rodent' } },
  { name: 'Blue-Gray Gnatcatcher', sci: 'Polioptila caerulea', hab: ['forest'], cost: ['invertebrate'], pts: 1, nest: 'bowl', eggs: 4, span: 16, color: 'brown', text: 'Tuck 1 card from hand to draw 1 card.', eff: { kind: 'tuck_from_hand_draw', draw: 1 } },
  { name: 'Wild Turkey', sci: 'Meleagris gallopavo', hab: ['forest', 'grassland'], cost: ['seed', 'seed', 'fruit'], pts: 8, nest: 'ground', eggs: 3, span: 145, color: null, text: 'No power — high VP.', eff: null },

  // Grassland & Egg / Tuck engines
  { name: 'Meadowlark', sci: 'Sturnella magna', hab: ['grassland'], cost: ['invertebrate', 'seed'], pts: 3, nest: 'ground', eggs: 4, span: 36, color: 'brown', text: 'Lay 1 egg on any bird.', eff: { kind: 'lay_eggs', count: 1 } },
  { name: 'Grasshopper Sparrow', sci: 'Ammodramus savannarum', hab: ['grassland'], cost: ['invertebrate', 'seed'], pts: 2, nest: 'ground', eggs: 4, span: 20, color: 'brown', text: 'Lay 1 egg on any ground nest.', eff: { kind: 'lay_eggs', count: 1, nestFilter: 'ground' } },
  { name: 'Bobolink', sci: 'Dolichonyx oryzivorus', hab: ['grassland'], cost: ['invertebrate', 'seed'], pts: 4, nest: 'ground', eggs: 3, span: 29, color: 'white', text: 'When played: lay 3 eggs.', eff: { kind: 'lay_eggs', count: 3 } },
  { name: 'Barn Swallow', sci: 'Hirundo rustica', hab: ['grassland', 'wetland'], cost: ['invertebrate'], pts: 1, nest: 'bowl', eggs: 4, span: 33, color: 'brown', text: 'Tuck 1 card from hand to draw 1 card.', eff: { kind: 'tuck_from_hand_draw', draw: 1 } },
  { name: 'Barn Owl', sci: 'Tyto alba', hab: ['grassland'], cost: ['rodent', 'rodent'], pts: 5, nest: 'cavity', eggs: 4, span: 107, color: 'brown', text: 'Roll outside feeder: if rodent, cache 1.', eff: { kind: 'predator_die', targetFood: 'rodent' } },
  { name: 'American Kestrel', sci: 'Falco sparverius', hab: ['grassland'], cost: ['invertebrate', 'rodent'], pts: 5, nest: 'cavity', eggs: 3, span: 56, color: 'brown', text: 'Roll outside feeder: if rodent, cache 1.', eff: { kind: 'predator_die', targetFood: 'rodent' } },
  { name: 'Loggerhead Shrike', sci: 'Lanius ludovicianus', hab: ['grassland'], cost: ['invertebrate', 'rodent'], pts: 3, nest: 'bowl', eggs: 4, span: 30, color: 'pink', pinkTrigger: 'predator', text: 'Between turns: when predator succeeds, gain 1 rodent.', eff: { kind: 'gain_food_supply', food: 'rodent', count: 1 } },
  { name: 'Killdeer', sci: 'Charadrius vociferus', hab: ['grassland', 'wetland'], cost: ['invertebrate', 'seed'], pts: 1, nest: 'ground', eggs: 3, span: 48, color: 'brown', text: 'Draw 2 cards and keep 1.', eff: { kind: 'draw_and_discard', draw: 2, keep: 1 } },
  { name: 'Mourning Dove', sci: 'Zenaida macroura', hab: ['grassland'], cost: ['seed'], pts: 0, nest: 'platform', eggs: 5, span: 45, color: 'brown', text: 'Lay 1 egg on any bird.', eff: { kind: 'lay_eggs', count: 1 } },
  { name: 'Greater Prairie-Chicken', sci: 'Tympanuchus cupido', hab: ['grassland'], cost: ['seed', 'seed', 'wild'], pts: 5, nest: 'ground', eggs: 4, span: 71, color: 'white', text: 'When played: draw 2 bird cards.', eff: { kind: 'draw_cards', count: 2 } },
  { name: 'Chipping Sparrow', sci: 'Spizella passerina', hab: ['grassland', 'forest'], cost: ['invertebrate', 'seed'], pts: 1, nest: 'bowl', eggs: 3, span: 21, color: 'brown', text: 'Lay 1 egg on any bird.', eff: { kind: 'lay_eggs', count: 1 } },
  { name: 'Burrowing Owl', sci: 'Athene cunicularia', hab: ['grassland'], cost: ['invertebrate', 'rodent'], pts: 5, nest: 'ground', eggs: 4, span: 55, color: 'brown', text: 'Roll outside feeder: if rodent, cache 1.', eff: { kind: 'predator_die', targetFood: 'rodent' } },
  { name: 'Swainson’s Hawk', sci: 'Buteo swainsoni', hab: ['grassland'], cost: ['invertebrate', 'rodent'], pts: 5, nest: 'platform', eggs: 2, span: 130, color: 'brown', text: 'Predator: if deck card wingspan < 75cm, tuck it.', eff: { kind: 'predator_wingspan', maxWingspanCm: 75 } },
  { name: 'Golden Eagle', sci: 'Aquila chrysaetos', hab: ['grassland'], cost: ['rodent', 'rodent', 'wild'], pts: 8, nest: 'platform', eggs: 2, span: 210, color: 'brown', text: 'Predator: if deck card wingspan < 100cm, tuck it.', eff: { kind: 'predator_wingspan', maxWingspanCm: 100 } },
  { name: 'California Quail', sci: 'Callipepla californica', hab: ['grassland'], cost: ['seed', 'fruit'], pts: 3, nest: 'ground', eggs: 6, span: 36, color: 'brown', text: 'Lay 1 egg on any bird.', eff: { kind: 'lay_eggs', count: 1 } },
  { name: 'Northern Bobwhite', sci: 'Colinus virginianus', hab: ['grassland'], cost: ['seed', 'seed'], pts: 2, nest: 'ground', eggs: 6, span: 33, color: 'white', text: 'When played: lay 2 eggs.', eff: { kind: 'lay_eggs', count: 2 } },
  { name: 'Eastern Kingbird', sci: 'Tyrannus tyrannus', hab: ['grassland'], cost: ['invertebrate', 'fruit'], pts: 2, nest: 'bowl', eggs: 3, span: 36, color: 'pink', pinkTrigger: 'play_bird_grassland', text: 'Between turns: when opponent plays grassland bird, lay 1 egg.', eff: { kind: 'lay_eggs', count: 1 } },
  { name: 'Horned Lark', sci: 'Eremophila alpestris', hab: ['grassland'], cost: ['seed', 'wild'], pts: 5, nest: 'ground', eggs: 4, span: 32, color: 'pink', pinkTrigger: 'play_bird_any', text: 'Between turns: when opponent plays bird, gain 1 seed.', eff: { kind: 'gain_food_supply', food: 'seed', count: 1 } },
  { name: 'Sandhill Crane', sci: 'Antigone canadensis', hab: ['grassland', 'wetland'], cost: ['seed', 'seed', 'wild'], pts: 1, nest: 'ground', eggs: 2, span: 195, color: 'brown', text: 'Tuck 1 card from hand to draw 1 card.', eff: { kind: 'tuck_from_hand_draw', draw: 1 } },
  { name: 'Vaux’s Swift', sci: 'Chaetura vauxi', hab: ['grassland', 'forest'], cost: ['invertebrate'], pts: 2, nest: 'cavity', eggs: 4, span: 30, color: 'brown', text: 'Tuck 1 card from hand to draw 1 card.', eff: { kind: 'tuck_from_hand_draw', draw: 1 } },
  { name: 'Say’s Phoebe', sci: 'Sayornis saya', hab: ['grassland'], cost: ['invertebrate', 'invertebrate'], pts: 5, nest: 'bowl', eggs: 4, span: 33, color: 'brown', text: 'Lay 1 egg on any bowl nest.', eff: { kind: 'lay_eggs', count: 1, nestFilter: 'bowl' } },
  { name: 'Greater Roadrunner', sci: 'Geococcyx californianus', hab: ['grassland'], cost: ['invertebrate', 'rodent'], pts: 7, nest: 'platform', eggs: 3, span: 56, color: null, text: 'No power — high VP.', eff: null },

  // Wetland & Card Draw / Fish engines
  { name: 'Mallard', sci: 'Anas platyrhynchos', hab: ['wetland'], cost: ['invertebrate', 'seed'], pts: 0, nest: 'ground', eggs: 4, span: 89, color: 'brown', text: 'Draw 1 card.', eff: { kind: 'draw_cards', count: 1 } },
  { name: 'Wood Duck', sci: 'Aix sponsa', hab: ['wetland', 'forest'], cost: ['seed', 'fruit'], pts: 4, nest: 'cavity', eggs: 4, span: 74, color: 'brown', text: 'Draw 2 cards and keep 1.', eff: { kind: 'draw_and_discard', draw: 2, keep: 1 } },
  { name: 'Great Blue Heron', sci: 'Ardea herodias', hab: ['wetland'], cost: ['fish', 'wild'], pts: 5, nest: 'platform', eggs: 2, span: 183, color: 'white', text: 'When played: draw 2 bird cards.', eff: { kind: 'draw_cards', count: 2 } },
  { name: 'Belted Kingfisher', sci: 'Megaceryle alcyon', hab: ['wetland'], cost: ['fish'], pts: 4, nest: 'cavity', eggs: 4, span: 53, color: 'pink', pinkTrigger: 'play_bird_wetland', text: 'Between turns: when opponent plays wetland bird, gain 1 fish.', eff: { kind: 'gain_food_supply', food: 'fish', count: 1 } },
  { name: 'Osprey', sci: 'Pandion haliaetus', hab: ['wetland'], cost: ['fish'], pts: 5, nest: 'platform', eggs: 2, span: 160, color: 'brown', text: 'All players gain 1 fish from supply.', eff: { kind: 'all_gain_food_supply', food: 'fish' } },
  { name: 'Bald Eagle', sci: 'Haliaeetus leucocephalus', hab: ['wetland'], cost: ['fish', 'fish', 'rodent'], pts: 9, nest: 'platform', eggs: 2, span: 203, color: 'white', text: 'When played: gain 2 fish from supply.', eff: { kind: 'gain_food_supply', food: 'fish', count: 2 } },
  { name: 'Great Egret', sci: 'Ardea alba', hab: ['wetland'], cost: ['fish', 'fish', 'wild'], pts: 7, nest: 'platform', eggs: 3, span: 131, color: 'white', text: 'When played: draw 2 cards.', eff: { kind: 'draw_cards', count: 2 } },
  { name: 'Canada Goose', sci: 'Branta canadensis', hab: ['wetland'], cost: ['seed', 'seed'], pts: 3, nest: 'ground', eggs: 3, span: 152, color: 'brown', text: 'Tuck 1 card from hand to draw 1 card.', eff: { kind: 'tuck_from_hand_draw', draw: 1 } },
  { name: 'American White Pelican', sci: 'Pelecanus erythrorhynchos', hab: ['wetland'], cost: ['fish', 'fish'], pts: 5, nest: 'ground', eggs: 2, span: 275, color: 'brown', text: 'Tuck 1 card from hand to lay 1 egg.', eff: { kind: 'tuck_from_hand_egg', eggs: 1 } },
  { name: 'Anhinga', sci: 'Anhinga anhinga', hab: ['wetland'], cost: ['fish', 'fish'], pts: 6, nest: 'platform', eggs: 3, span: 114, color: 'brown', text: 'Roll outside feeder: if fish, cache 1.', eff: { kind: 'predator_die', targetFood: 'fish' } },
  { name: 'Common Loon', sci: 'Gavia immer', hab: ['wetland'], cost: ['fish', 'invertebrate'], pts: 6, nest: 'ground', eggs: 2, span: 132, color: 'brown', text: 'Predator: if deck card wingspan < 75cm, tuck it.', eff: { kind: 'predator_wingspan', maxWingspanCm: 75 } },
  { name: 'Franklin’s Gull', sci: 'Leucophaeus pipixcan', hab: ['wetland', 'grassland'], cost: ['fish', 'invertebrate'], pts: 3, nest: 'ground', eggs: 2, span: 91, color: 'brown', text: 'Draw 2 cards and keep 1.', eff: { kind: 'draw_and_discard', draw: 2, keep: 1 } },
  { name: 'Purple Martin', sci: 'Progne subis', hab: ['wetland', 'grassland'], cost: ['invertebrate'], pts: 2, nest: 'cavity', eggs: 3, span: 40, color: 'brown', text: 'Tuck 1 card from hand to draw 1 card.', eff: { kind: 'tuck_from_hand_draw', draw: 1 } },
  { name: 'Tree Swallow', sci: 'Tachycineta bicolor', hab: ['wetland'], cost: ['invertebrate', 'fruit'], pts: 3, nest: 'cavity', eggs: 4, span: 33, color: 'brown', text: 'Tuck 1 card from hand to draw 1 card.', eff: { kind: 'tuck_from_hand_draw', draw: 1 } },
  { name: 'Pied-Billed Grebe', sci: 'Podilymbus podiceps', hab: ['wetland'], cost: ['invertebrate', 'fish'], pts: 0, nest: 'platform', eggs: 4, span: 46, color: 'brown', text: 'Draw 2 cards and keep 1.', eff: { kind: 'draw_and_discard', draw: 2, keep: 1 } },
  { name: 'Snowy Egret', sci: 'Egretta thula', hab: ['wetland'], cost: ['fish', 'invertebrate'], pts: 4, nest: 'platform', eggs: 3, span: 100, color: 'white', text: 'When played: gain 2 fish from supply.', eff: { kind: 'gain_food_supply', food: 'fish', count: 2 } },
  { name: 'Roseate Spoonbill', sci: 'Platalea ajaja', hab: ['wetland'], cost: ['invertebrate', 'fish', 'seed'], pts: 6, nest: 'platform', eggs: 2, span: 127, color: 'white', text: 'When played: draw 3 cards and keep 2.', eff: { kind: 'draw_and_discard', draw: 3, keep: 2 } },
  { name: 'American Avocet', sci: 'Recurvirostra americana', hab: ['wetland'], cost: ['invertebrate', 'invertebrate'], pts: 6, nest: 'ground', eggs: 2, span: 79, color: 'pink', pinkTrigger: 'lay_eggs', text: 'Between turns: when opponent lays eggs, lay 1 egg.', eff: { kind: 'lay_eggs', count: 1 } },
  { name: 'Canvasback', sci: 'Aythya valisineria', hab: ['wetland'], cost: ['seed', 'invertebrate'], pts: 4, nest: 'ground', eggs: 5, span: 84, color: 'brown', text: 'Draw 1 bird card.', eff: { kind: 'draw_cards', count: 1 } },
  { name: 'Trumpeter Swan', sci: 'Cygnus buccinator', hab: ['wetland'], cost: ['seed', 'seed', 'wild'], pts: 9, nest: 'ground', eggs: 2, span: 203, color: null, text: 'No power — high VP.', eff: null },
  { name: 'Atlantic Puffin', sci: 'Fratercula arctica', hab: ['wetland'], cost: ['fish', 'fish'], pts: 8, nest: 'cavity', eggs: 1, span: 55, color: 'white', text: 'When played: draw 2 cards.', eff: { kind: 'draw_cards', count: 2 } },
  { name: 'Black-Necked Stilt', sci: 'Himantopus mexicanus', hab: ['wetland'], cost: ['invertebrate', 'invertebrate'], pts: 4, nest: 'ground', eggs: 3, span: 74, color: 'white', text: 'When played: draw 2 cards.', eff: { kind: 'draw_cards', count: 2 } },
];

export const BIRD_DECK: readonly BirdCard[] = BIRD_SPECS.map((s, idx) => ({
  id: `ws-bird-${idx + 1}`,
  name: s.name,
  scientificName: s.sci,
  habitats: s.hab,
  foodCost: s.cost,
  points: s.pts,
  nest: s.nest,
  eggLimit: s.eggs,
  wingspanCm: s.span,
  powerColor: s.color,
  ...(s.pinkTrigger ? { pinkTrigger: s.pinkTrigger } : {}),
  powerText: s.text,
  powerEffect: s.eff,
}));

export const BONUS_CARDS: readonly BonusCard[] = [
  { id: 'bn-anatomist', name: 'Anatomist', description: 'Birds with wingspan < 30cm', tiers: [{ minCount: 2, points: 3 }, { minCount: 4, points: 7 }], predicateId: 'small_span' },
  { id: 'bn-bird-bander', name: 'Bird Bander', description: 'Birds that live in Forest', tiers: [{ minCount: 3, points: 4 }, { minCount: 5, points: 7 }], predicateId: 'forest_birds' },
  { id: 'bn-ecologist', name: 'Ecologist', description: 'Birds in your smallest habitat (min × 2 pts)', tiers: [{ minCount: 1, points: 2 }, { minCount: 2, points: 4 }, { minCount: 3, points: 6 }, { minCount: 4, points: 8 }, { minCount: 5, points: 10 }], predicateId: 'smallest_habitat' },
  { id: 'bn-falconer', name: 'Falconer', description: 'Birds with brown predator powers', tiers: [{ minCount: 2, points: 4 }, { minCount: 3, points: 7 }], predicateId: 'predator_birds' },
  { id: 'bn-forester', name: 'Forester', description: 'Birds with Cavity nests', tiers: [{ minCount: 3, points: 4 }, { minCount: 5, points: 8 }], predicateId: 'cavity_nests' },
  { id: 'bn-prairie', name: 'Prairie Manager', description: 'Birds with Ground nests', tiers: [{ minCount: 3, points: 4 }, { minCount: 5, points: 8 }], predicateId: 'ground_nests' },
  { id: 'bn-bowl', name: 'Basket Weaver', description: 'Birds with Bowl nests', tiers: [{ minCount: 3, points: 4 }, { minCount: 5, points: 8 }], predicateId: 'bowl_nests' },
  { id: 'bn-platform', name: 'Platform Builder', description: 'Birds with Platform nests', tiers: [{ minCount: 2, points: 4 }, { minCount: 4, points: 7 }], predicateId: 'platform_nests' },
  { id: 'bn-oologist', name: 'Oologist', description: 'Birds with at least 1 egg laid on them', tiers: [{ minCount: 4, points: 3 }, { minCount: 6, points: 6 }], predicateId: 'birds_with_eggs' },
  { id: 'bn-wetland', name: 'Wetland Scientist', description: 'Birds placed in Wetland', tiers: [{ minCount: 3, points: 4 }, { minCount: 5, points: 7 }], predicateId: 'wetland_birds' },
  { id: 'bn-grassland', name: 'Grassland Ranger', description: 'Birds placed in Grassland', tiers: [{ minCount: 3, points: 4 }, { minCount: 5, points: 7 }], predicateId: 'grassland_birds' },
  { id: 'bn-large', name: 'Large Bird Specialist', description: 'Birds with wingspan ≥ 65cm', tiers: [{ minCount: 3, points: 4 }, { minCount: 5, points: 7 }], predicateId: 'large_span' },
  { id: 'bn-flock', name: 'Flock Master', description: 'Birds with tucked cards', tiers: [{ minCount: 2, points: 4 }, { minCount: 4, points: 8 }], predicateId: 'tucked_birds' },
  { id: 'bn-highvp', name: 'Ornithologist', description: 'Birds worth 5+ base VP', tiers: [{ minCount: 3, points: 4 }, { minCount: 5, points: 7 }], predicateId: 'high_vp' },
];

export const ROUND_GOALS: readonly RoundGoal[] = [
  { id: 'rg-forest', name: 'Birds in Forest', description: 'Count birds in your Forest row', metricId: 'birds_forest' },
  { id: 'rg-grassland', name: 'Birds in Grassland', description: 'Count birds in your Grassland row', metricId: 'birds_grassland' },
  { id: 'rg-wetland', name: 'Birds in Wetland', description: 'Count birds in your Wetland row', metricId: 'birds_wetland' },
  { id: 'rg-total-birds', name: 'Total Birds', description: 'Total birds played across all habitats', metricId: 'birds_total' },
  { id: 'rg-total-eggs', name: 'Total Eggs', description: 'Total eggs on all your birds', metricId: 'eggs_total' },
  { id: 'rg-cavity-eggs', name: 'Eggs in Cavity Nests', description: 'Eggs on cavity-nest birds', metricId: 'eggs_cavity' },
  { id: 'rg-bowl-eggs', name: 'Eggs in Bowl Nests', description: 'Eggs on bowl-nest birds', metricId: 'eggs_bowl' },
  { id: 'rg-ground-eggs', name: 'Eggs in Ground Nests', description: 'Eggs on ground-nest birds', metricId: 'eggs_ground' },
  { id: 'rg-platform-eggs', name: 'Eggs in Platform Nests', description: 'Eggs on platform-nest birds', metricId: 'eggs_platform' },
  { id: 'rg-egg-sets', name: 'Sets of Eggs in All 3 Habitats', description: 'Min eggs among Forest, Grassland, Wetland', metricId: 'egg_sets' },
  { id: 'rg-tucked', name: 'Birds with Tucked Cards', description: 'Count birds with ≥1 tucked card', metricId: 'tucked_birds' },
  { id: 'rg-food-cost', name: 'Beak & Claw (High Food Cost)', description: 'Birds costing 3+ food', metricId: 'costly_birds' },
];

export function evaluateBonusCardCount(
  bonus: BonusCard,
  player: Pick<WingspanPlayerState, 'habitats'>,
): number {
  const all = [
    ...player.habitats.forest,
    ...player.habitats.grassland,
    ...player.habitats.wetland,
  ];
  let count = 0;
  switch (bonus.predicateId) {
    case 'small_span':
      count = all.filter((b) => b.card.wingspanCm < 30).length;
      break;
    case 'forest_birds':
      count = player.habitats.forest.length;
      break;
    case 'grassland_birds':
      count = player.habitats.grassland.length;
      break;
    case 'wetland_birds':
      count = player.habitats.wetland.length;
      break;
    case 'smallest_habitat':
      count = Math.min(
        player.habitats.forest.length,
        player.habitats.grassland.length,
        player.habitats.wetland.length,
      );
      break;
    case 'predator_birds':
      count = all.filter(
        (b) =>
          b.card.powerEffect?.kind === 'predator_die' ||
          b.card.powerEffect?.kind === 'predator_wingspan',
      ).length;
      break;
    case 'cavity_nests':
      count = all.filter((b) => b.card.nest === 'cavity' || b.card.nest === 'star').length;
      break;
    case 'ground_nests':
      count = all.filter((b) => b.card.nest === 'ground' || b.card.nest === 'star').length;
      break;
    case 'bowl_nests':
      count = all.filter((b) => b.card.nest === 'bowl' || b.card.nest === 'star').length;
      break;
    case 'platform_nests':
      count = all.filter((b) => b.card.nest === 'platform' || b.card.nest === 'star').length;
      break;
    case 'birds_with_eggs':
      count = all.filter((b) => b.eggs > 0).length;
      break;
    case 'large_span':
      count = all.filter((b) => b.card.wingspanCm >= 65).length;
      break;
    case 'tucked_birds':
      count = all.filter((b) => b.tuckedCards > 0).length;
      break;
    case 'high_vp':
      count = all.filter((b) => b.card.points >= 5).length;
      break;
  }
  return count;
}

export function evaluateBonusCard(
  bonus: BonusCard,
  player: Pick<WingspanPlayerState, 'habitats'>,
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
  player: Pick<WingspanPlayerState, 'habitats'>,
): number {
  const all = [
    ...player.habitats.forest,
    ...player.habitats.grassland,
    ...player.habitats.wetland,
  ];
  const sumEggs = (arr: typeof all) => arr.reduce((s, b) => s + b.eggs, 0);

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
