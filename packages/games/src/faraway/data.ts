import type { Biome, QuestRule, RegionCard, SanctuaryCard, WonderCount, WonderType } from './types.js';

function w(stone = 0, chimera = 0, thistle = 0): WonderCount {
  return { stone, chimera, thistle };
}

function pre(stone = 0, chimera = 0, thistle = 0): Partial<WonderCount> {
  const out: Partial<WonderCount> = {};
  if (stone) out.stone = stone;
  if (chimera) out.chimera = chimera;
  if (thistle) out.thistle = thistle;
  return out;
}

const BIOMES: readonly Biome[] = ['red', 'green', 'blue', 'yellow'];
const WONDERS: readonly WonderType[] = ['stone', 'chimera', 'thistle'];

function makeQuest(idx: number, duration: number): QuestRule {
  if (duration <= 10 && idx % 3 === 0) {
    return { type: 'none', label: 'No quest (fast travel)' };
  }
  const mod = idx % 8;
  switch (mod) {
    case 0:
      return { type: 'flat', points: 4 + (duration % 9), label: `+${4 + (duration % 9)} Fame` };
    case 1: {
      const wonder = WONDERS[idx % 3]!;
      const pts = 2 + (idx % 2);
      return { type: 'per_wonder', wonder, points: pts, label: `+${pts} / ${wonder}` };
    }
    case 2: {
      const biome = BIOMES[idx % 4]!;
      const pts = 2 + (idx % 2);
      return { type: 'per_biome', biome, points: pts, label: `+${pts} / ${biome} card` };
    }
    case 3: {
      const b1 = BIOMES[idx % 4]!;
      const b2 = BIOMES[(idx + 1) % 4]!;
      return { type: 'per_biomes_any', biomes: [b1, b2], points: 2, label: `+2 / ${b1} or ${b2}` };
    }
    case 4:
      return { type: 'per_night', points: 3, label: '+3 / Night card' };
    case 5:
      return { type: 'per_clue', points: 3, label: '+3 / Clue' };
    case 6:
      return { type: 'per_all_four_biomes', points: 10, label: '+10 / all 4 biomes set' };
    default:
      return { type: 'flat', points: 6 + (duration % 7), label: `+${6 + (duration % 7)} Fame` };
  }
}

/**
 * Complete 68 Region cards (durations 1..68) balanced across the 4 biomes,
 * nighttime/clue distributions, wonder resources, and reverse-order quests.
 */
export const REGION_CARDS: readonly RegionCard[] = Array.from({ length: 68 }, (_, i) => {
  const duration = i + 1;
  const biome = BIOMES[i % 4]!;
  const night = duration >= 12 && i % 3 === 1;
  const clue = i % 4 === 2 || (duration <= 18 && i % 5 === 0);

  // Early low-duration cards have fewer prerequisites & fewer wonders; higher durations carry harder quests & richer icons
  const wonders =
    duration <= 16
      ? w(i % 2 === 0 ? 1 : 0, i % 3 === 0 ? 1 : 0, i % 5 === 0 ? 1 : 0)
      : duration <= 44
        ? w(i % 3 === 0 ? 1 : 0, i % 3 === 1 ? 1 : 0, i % 3 === 2 ? 1 : 0)
        : w(i % 2 === 0 ? 1 : 0, i % 4 === 1 ? 1 : 0, i % 4 === 3 ? 1 : 0);

  const prerequisites =
    duration <= 15
      ? pre()
      : duration <= 36
        ? pre(i % 3 === 0 ? 1 : 0, i % 3 === 1 ? 1 : 0, i % 3 === 2 ? 1 : 0)
        : duration <= 54
          ? pre(i % 2 === 0 ? 2 : 1, i % 3 === 1 ? 1 : 0, i % 3 === 2 ? 1 : 0)
          : pre(1 + (i % 2), (i + 1) % 2, 1);

  return {
    id: `far-reg-${duration}`,
    duration,
    biome,
    night,
    clue,
    wonders,
    prerequisites,
    quest: makeQuest(i, duration),
  };
});

/**
 * 45 Sanctuary cards providing retroactive biomes, night icons, clues,
 * wonders, and bonus endgame scoring quests.
 */
export const SANCTUARY_CARDS: readonly SanctuaryCard[] = Array.from({ length: 45 }, (_, i) => {
  const biome = i % 5 === 4 ? null : BIOMES[i % 4]!;
  const night = i % 4 === 1;
  const clue = i % 3 === 0;
  const wonders = w(
    i % 4 === 0 ? 1 : 0,
    i % 4 === 1 ? 1 : 0,
    i % 4 === 2 ? 1 : 0,
  );
  let quest: QuestRule;
  if (i % 4 === 0) {
    quest = { type: 'flat', points: 2 + (i % 4), label: `+${2 + (i % 4)} Fame` };
  } else if (i % 4 === 1) {
    const won = WONDERS[i % 3]!;
    quest = { type: 'per_wonder', wonder: won, points: 1, label: `+1 / ${won}` };
  } else if (i % 4 === 2) {
    quest = { type: 'per_clue', points: 1, label: '+1 / Clue' };
  } else {
    quest = { type: 'per_night', points: 1, label: '+1 / Night' };
  }

  return {
    id: `far-sanc-${i + 1}`,
    biome,
    night,
    clue,
    wonders,
    quest,
  };
});
