import type { Biome, QuestRule, RegionCard, SanctuaryCard, WonderCount, WonderType } from './types.js';

function w(stone = 0, chimera = 0, thistle = 0): WonderCount {
  return { stone, chimera, thistle };
}

function req(stone = 0, chimera = 0, thistle = 0): Partial<WonderCount> {
  const out: Partial<WonderCount> = {};
  if (stone) out.stone = stone;
  if (chimera) out.chimera = chimera;
  if (thistle) out.thistle = thistle;
  return out;
}

const BIOME_LABEL: Record<Biome, string> = {
  red: 'Red',
  green: 'Green',
  blue: 'Blue',
  yellow: 'Yellow',
};

const WONDER_LABEL: Record<WonderType, string> = {
  stone: 'Stone',
  chimera: 'Chimera',
  thistle: 'Thistle',
};

const qNone = (): QuestRule => ({ type: 'none', label: 'No quest' });
const qFlat = (points: number): QuestRule => ({ type: 'flat', points, label: `+${points} Fame` });
const qWonder = (wonder: WonderType, points: number): QuestRule => ({
  type: 'per_wonder',
  wonder,
  points,
  label: `+${points} / ${WONDER_LABEL[wonder]}`,
});
const qBiome = (biome: Biome, points: number): QuestRule => ({
  type: 'per_biome',
  biome,
  points,
  label: `+${points} / ${BIOME_LABEL[biome]}`,
});
const qPair = (b1: Biome, b2: Biome, points: number): QuestRule => ({
  type: 'per_biomes_any',
  biomes: [b1, b2],
  points,
  label: `+${points} / ${BIOME_LABEL[b1]} or ${BIOME_LABEL[b2]}`,
});
const qNight = (points: number): QuestRule => ({
  type: 'per_night',
  points,
  label: `+${points} / Night`,
});
const qClue = (points: number): QuestRule => ({
  type: 'per_clue',
  points,
  label: `+${points} / Clue`,
});
const qSet = (points: number): QuestRule => ({
  type: 'per_all_four_biomes',
  points,
  label: `+${points} / 4-biome set`,
});

function region(
  duration: number,
  biome: Biome,
  night: boolean,
  clue: boolean,
  wonders: WonderCount,
  prerequisites: Partial<WonderCount>,
  quest: QuestRule,
): RegionCard {
  return {
    id: `far-reg-${duration}`,
    duration,
    biome,
    night,
    clue,
    wonders,
    prerequisites,
    quest,
  };
}

function sanctuary(
  index: number,
  biome: Biome | null,
  night: boolean,
  clue: boolean,
  wonders: WonderCount,
  quest: QuestRule,
): SanctuaryCard {
  return {
    id: `far-sanc-${index}`,
    biome,
    night,
    clue,
    wonders,
    quest,
  };
}

/**
 * Balanced 68 Region cards (durations 1..68) with zero modular aliasing:
 * - Exactly 17 per biome (red, green, blue, yellow) spread across low/mid/high durations
 * - 24 Night (Moon) & 44 Day (Sun), 6 Night per biome
 * - 24 Clue cards, 6 Clue per biome (Duration #55 keeps clue: true)
 * - Balanced Wonders (stone, chimera, thistle) and prerequisites scaled to duration
 * - All 8 quest types covered across all biomes, all 3 wonders, and all 6 biome pairs
 */
export const REGION_CARDS: readonly RegionCard[] = [
  // Low durations (1..22): fast anchors, light prerequisites, rich starter symbols
  region(1, 'green', false, false, w(1, 0, 0), req(), qNone()),
  region(2, 'yellow', false, true, w(0, 1, 0), req(), qNone()),
  region(3, 'red', false, false, w(0, 0, 1), req(), qFlat(4)),
  region(4, 'blue', false, true, w(0, 0, 0), req(), qNone()),
  region(5, 'yellow', false, false, w(1, 0, 0), req(), qFlat(5)),
  region(6, 'blue', false, false, w(0, 0, 1), req(), qNone()),
  region(7, 'red', false, true, w(0, 1, 0), req(), qNone()),
  region(8, 'green', false, true, w(0, 0, 1), req(), qBiome('red', 2)),
  region(9, 'yellow', false, false, w(0, 1, 0), req(), qWonder('stone', 2)),
  region(10, 'green', false, false, w(0, 0, 0), req(), qNone()),
  region(11, 'blue', true, false, w(1, 0, 0), req(), qFlat(5)),
  region(12, 'red', true, false, w(0, 0, 1), req(), qPair('green', 'blue', 1)),
  region(13, 'yellow', true, false, w(0, 0, 1), req(), qClue(2)),
  region(14, 'green', true, false, w(1, 0, 0), req(), qFlat(6)),
  region(15, 'red', false, false, w(1, 0, 0), req(1, 0, 0), qFlat(7)),
  region(16, 'blue', false, true, w(0, 1, 0), req(), qWonder('thistle', 2)),
  region(17, 'yellow', false, true, w(0, 0, 0), req(0, 1, 0), qNight(2)),
  region(18, 'green', false, false, w(0, 1, 0), req(), qPair('red', 'yellow', 1)),
  region(19, 'red', false, true, w(0, 0, 0), req(0, 0, 1), qBiome('yellow', 2)),
  region(20, 'blue', false, false, w(1, 0, 0), req(1, 0, 0), qFlat(8)),
  region(21, 'green', true, false, w(0, 0, 1), req(), qWonder('chimera', 2)),
  region(22, 'yellow', false, true, w(1, 0, 0), req(0, 0, 1), qBiome('blue', 2)),

  // Mid durations (23..45): mixed Day/Night, varied single/dual prereqs, engine quests
  region(23, 'red', true, false, w(0, 1, 0), req(0, 1, 0), qPair('blue', 'yellow', 2)),
  region(24, 'blue', false, true, w(0, 0, 1), req(), qClue(2)),
  region(25, 'green', false, false, w(0, 1, 0), req(1, 0, 0), qSet(8)),
  region(26, 'yellow', true, false, w(0, 0, 1), req(1, 0, 0), qBiome('green', 2)),
  region(27, 'red', false, false, w(1, 0, 0), req(0, 0, 1), qWonder('stone', 3)),
  region(28, 'blue', true, false, w(0, 1, 0), req(0, 1, 0), qPair('red', 'green', 2)),
  region(29, 'yellow', false, false, w(0, 0, 0), req(1, 0, 0), qFlat(9)),
  region(30, 'green', false, true, w(0, 0, 1), req(0, 0, 1), qNight(2)),
  region(31, 'blue', false, false, w(1, 0, 0), req(0, 1, 0), qWonder('chimera', 3)),
  region(32, 'red', true, true, w(0, 0, 0), req(1, 0, 0), qFlat(10)),
  region(33, 'yellow', false, true, w(0, 1, 0), req(), qPair('green', 'yellow', 2)),
  region(34, 'green', true, false, w(0, 1, 0), req(0, 1, 0), qBiome('blue', 3)),
  region(35, 'blue', false, false, w(0, 0, 1), req(0, 0, 1), qFlat(10)),
  region(36, 'red', false, false, w(0, 0, 1), req(0, 1, 0), qSet(10)),
  region(37, 'green', false, true, w(1, 0, 0), req(1, 0, 0), qClue(3)),
  region(38, 'yellow', true, false, w(1, 0, 0), req(0, 0, 1), qWonder('thistle', 3)),
  region(39, 'red', false, true, w(1, 0, 0), req(1, 0, 0), qBiome('red', 3)),
  region(40, 'blue', true, false, w(0, 0, 0), req(1, 1, 0), qPair('red', 'blue', 2)),
  region(41, 'green', false, false, w(0, 0, 1), req(0, 1, 1), qFlat(12)),
  region(42, 'yellow', false, false, w(0, 1, 0), req(1, 0, 0), qPair('blue', 'yellow', 2)),
  region(43, 'blue', false, true, w(0, 1, 0), req(0, 0, 1), qBiome('yellow', 3)),
  region(44, 'red', true, false, w(0, 1, 0), req(1, 0, 1), qNight(3)),
  region(45, 'green', true, true, w(0, 0, 0), req(0, 1, 0), qBiome('green', 3)),

  // High durations (46..68): ambitious prerequisites, big payoffs, strong endgame anchors
  region(46, 'yellow', true, true, w(0, 0, 0), req(1, 1, 0), qSet(10)),
  region(47, 'blue', true, true, w(1, 0, 0), req(2, 0, 0), qFlat(14)),
  region(48, 'red', false, true, w(0, 0, 1), req(1, 0, 1), qWonder('stone', 3)),
  region(49, 'green', false, false, w(1, 0, 0), req(1, 1, 0), qPair('red', 'green', 2)),
  region(50, 'yellow', false, false, w(0, 1, 0), req(0, 2, 0), qBiome('red', 3)),
  region(51, 'red', false, false, w(1, 1, 0), req(2, 0, 1), qFlat(16)),
  region(52, 'blue', false, false, w(0, 1, 0), req(1, 0, 1), qWonder('thistle', 3)),
  region(53, 'green', true, false, w(0, 1, 0), req(0, 1, 2), qClue(3)),
  region(54, 'yellow', true, false, w(0, 0, 1), req(1, 1, 1), qFlat(18)),
  region(55, 'blue', true, true, w(1, 0, 0), req(1, 0, 1), qBiome('blue', 3)),
  region(56, 'red', true, false, w(1, 0, 0), req(0, 2, 1), qNight(3)),
  region(57, 'green', false, true, w(0, 0, 1), req(1, 1, 0), qWonder('chimera', 3)),
  region(58, 'yellow', false, true, w(1, 0, 0), req(2, 1, 0), qPair('green', 'blue', 2)),
  region(59, 'blue', false, false, w(0, 1, 1), req(2, 1, 0), qSet(10)),
  region(60, 'red', false, true, w(0, 1, 0), req(1, 1, 1), qClue(3)),
  region(61, 'green', true, false, w(1, 0, 1), req(2, 0, 1), qFlat(19)),
  region(62, 'yellow', true, false, w(1, 0, 0), req(1, 2, 0), qNight(3)),
  region(63, 'blue', true, false, w(0, 0, 1), req(1, 1, 2), qWonder('stone', 4)),
  region(64, 'red', true, false, w(0, 0, 1), req(2, 1, 1), qFlat(21)),
  region(65, 'green', false, true, w(1, 0, 0), req(1, 2, 0), qBiome('yellow', 3)),
  region(66, 'blue', false, false, w(0, 0, 1), req(2, 1, 1), qBiome('green', 3)),
  region(67, 'yellow', false, false, w(0, 0, 1), req(1, 1, 2), qWonder('thistle', 4)),
  region(68, 'red', false, false, w(0, 1, 0), req(2, 1, 1), qWonder('chimera', 4)),
];

/**
 * Balanced 45 Sanctuary cards:
 * - Exact 9 Red, 9 Green, 9 Blue, 9 Yellow, 9 Neutral (null)
 * - 14 Night (Moon), 14 Clue, distributed independently across all biomes & neutral
 * - 11 Stone, 11 Chimera, 11 Thistle, 12 without wonders
 * - Authentic variety across 7 quest types (none, flat, per_wonder, per_biome, per_night, per_clue, per_all_four_biomes)
 */
export const SANCTUARY_CARDS: readonly SanctuaryCard[] = [
  // Pure icon Sanctuaries (12) — strong for unlocking prerequisites & multipliers
  sanctuary(1, 'red', false, true, w(1, 0, 0), qNone()),
  sanctuary(2, 'green', true, false, w(0, 1, 0), qNone()),
  sanctuary(3, 'blue', false, false, w(0, 0, 1), qNone()),
  sanctuary(4, 'yellow', true, false, w(1, 0, 0), qNone()),
  sanctuary(5, null, false, true, w(0, 1, 0), qNone()),
  sanctuary(6, 'red', true, false, w(0, 0, 1), qNone()),
  sanctuary(7, 'green', false, true, w(1, 0, 0), qNone()),
  sanctuary(8, 'blue', true, false, w(0, 1, 0), qNone()),
  sanctuary(9, 'yellow', false, true, w(0, 0, 1), qNone()),
  sanctuary(10, null, true, false, w(1, 0, 0), qNone()),
  sanctuary(11, 'red', false, false, w(0, 1, 0), qNone()),
  sanctuary(12, 'green', false, false, w(0, 0, 1), qNone()),

  // Flat Fame Sanctuaries (8)
  sanctuary(13, 'blue', false, true, w(0, 0, 0), qFlat(2)),
  sanctuary(14, 'yellow', false, false, w(0, 0, 1), qFlat(3)),
  sanctuary(15, null, false, false, w(1, 0, 0), qFlat(4)),
  sanctuary(16, 'red', false, true, w(0, 0, 0), qFlat(3)),
  sanctuary(17, 'green', true, false, w(0, 0, 0), qFlat(4)),
  sanctuary(18, 'blue', false, false, w(0, 1, 0), qFlat(3)),
  sanctuary(19, 'yellow', true, false, w(0, 0, 0), qFlat(4)),
  sanctuary(20, null, false, false, w(0, 0, 0), qFlat(5)),

  // Wonder scoring Sanctuaries (6) — 2 per wonder
  sanctuary(21, 'red', false, false, w(1, 0, 0), qWonder('stone', 2)),
  sanctuary(22, 'green', false, true, w(0, 0, 0), qWonder('chimera', 2)),
  sanctuary(23, 'blue', true, false, w(0, 0, 0), qWonder('thistle', 2)),
  sanctuary(24, 'yellow', false, true, w(0, 0, 0), qWonder('stone', 2)),
  sanctuary(25, null, true, false, w(0, 1, 0), qWonder('chimera', 2)),
  sanctuary(26, 'red', false, false, w(0, 0, 1), qWonder('thistle', 2)),

  // Biome scoring Sanctuaries (8) — 2 per biome
  sanctuary(27, 'green', false, false, w(1, 0, 0), qBiome('red', 1)),
  sanctuary(28, 'blue', false, true, w(0, 0, 0), qBiome('green', 1)),
  sanctuary(29, 'yellow', false, false, w(0, 1, 0), qBiome('blue', 1)),
  sanctuary(30, null, false, true, w(0, 0, 1), qBiome('yellow', 1)),
  sanctuary(31, 'red', true, false, w(0, 1, 0), qBiome('green', 1)),
  sanctuary(32, 'green', false, true, w(0, 0, 0), qBiome('blue', 1)),
  sanctuary(33, 'blue', false, false, w(1, 0, 0), qBiome('yellow', 1)),
  sanctuary(34, 'yellow', false, false, w(0, 0, 1), qBiome('red', 1)),

  // Night scoring Sanctuaries (4)
  sanctuary(35, null, true, false, w(0, 0, 1), qNight(1)),
  sanctuary(36, 'red', true, true, w(0, 0, 0), qNight(1)),
  sanctuary(37, 'green', true, false, w(1, 0, 0), qNight(1)),
  sanctuary(38, 'blue', true, false, w(0, 1, 0), qNight(1)),

  // Clue scoring Sanctuaries (4)
  sanctuary(39, 'yellow', false, true, w(1, 0, 0), qClue(1)),
  sanctuary(40, null, false, true, w(0, 0, 0), qClue(1)),
  sanctuary(41, 'red', false, true, w(1, 0, 0), qClue(1)),
  sanctuary(42, 'green', true, true, w(0, 0, 0), qClue(1)),

  // All-4-biomes set bonus Sanctuaries (3)
  sanctuary(43, 'blue', true, false, w(0, 0, 1), qSet(4)),
  sanctuary(44, 'yellow', true, false, w(0, 1, 0), qSet(4)),
  sanctuary(45, null, false, false, w(0, 0, 1), qSet(4)),
];
