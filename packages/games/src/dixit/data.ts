import type { DixitCard, DixitMotif, DixitSky } from './types.js';

const SKIES: readonly DixitSky[] = ['twilight', 'aurora', 'solar', 'storm', 'starfield', 'dawn'];

const MOTIFS: readonly DixitMotif[] = [
  'floating_island',
  'clockwork_owl',
  'paper_boat',
  'stairway_moon',
  'lantern_tree',
  'whale_clouds',
  'mirror_door',
  'hourglass_city',
  'violin_forest',
  'key_constellation',
  'balloon_crown',
  'crystal_lighthouse',
];

const PALETTES: readonly { palette: [string, string, string]; accent: string }[] = [
  { palette: ['#0f172a', '#4338ca', '#c084fc'], accent: '#fde047' },
  { palette: ['#064e3b', '#0d9488', '#6ee7b7'], accent: '#fca5a5' },
  { palette: ['#451a03', '#b45309', '#fbbf24'], accent: '#fef08a' },
  { palette: ['#3b0764', '#9d174d', '#f472b6'], accent: '#a5f3fc' },
  { palette: ['#172554', '#1d4ed8', '#60a5fa'], accent: '#fed7aa' },
  { palette: ['#1e1b4b', '#6d28d9', '#f9a8d4'], accent: '#67e8f9' },
  { palette: ['#0c4a6e', '#0284c7', '#7dd3fc'], accent: '#fde68a' },
];

const ADJECTIVES = [
  'Echoing', 'Glass', 'Silent', 'Velvet', 'Wandering', 'Sunken', 'Clockwork',
  'Crimson', 'Forgotten', 'Luminous', 'Paper', 'Floating', 'Astral', 'Gilded',
];

const NOUNS = [
  'Harbor', 'Labyrinth', 'Solstice', 'Carousel', 'Observatory', 'Mirage',
  'Pendulum', 'Meadow', 'Cathedral', 'Compass', 'Cradle', 'Horizon',
];

export const DIXIT_DECK: readonly DixitCard[] = Array.from({ length: 84 }, (_, i) => {
  const pal = PALETTES[i % PALETTES.length]!;
  return {
    id: `dix-${i + 1}`,
    num: i + 1,
    title: `${ADJECTIVES[i % ADJECTIVES.length]} ${NOUNS[(i * 5 + 3) % NOUNS.length]}`,
    sky: SKIES[i % SKIES.length]!,
    motif: MOTIFS[Math.floor(i / 7) % MOTIFS.length]!,
    palette: pal.palette,
    accent: pal.accent,
    seed: (i + 1) * 977,
  };
});
