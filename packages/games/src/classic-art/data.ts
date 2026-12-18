import type { ArtCard, BetSlotDef, ExhibitionId } from './types.js';

export const EXHIBITIONS: readonly {
  id: ExhibitionId;
  name: string;
  color: string;
  icon: string;
}[] = [
  { id: 'portraits', name: 'Portraits', color: '#f43f5e', icon: '🖼️' },
  { id: 'landscapes', name: 'Landscapes', color: '#10b981', icon: '🏔️' },
  { id: 'still_life', name: 'Still Life', color: '#f59e0b', icon: '🏺' },
  { id: 'sculptures', name: 'Sculptures', color: '#06b6d4', icon: '🗿' },
  { id: 'mythology', name: 'Mythology', color: '#8b5cf6', icon: '🏛️' },
];

export const BET_SLOTS: readonly BetSlotDef[] = [
  { id: 'le2', label: '≤2', points: 6, matches: (n) => n <= 2 },
  { id: 'eq3', label: '3', points: 4, matches: (n) => n === 3 },
  { id: 'eq4', label: '4', points: 2, matches: (n) => n === 4 },
  { id: 'eq5', label: '5', points: 2, matches: (n) => n === 5 },
  { id: 'eq6', label: '6', points: 3, matches: (n) => n === 6 },
  { id: 'eq7', label: '7', points: 5, matches: (n) => n === 7 },
  { id: 'ge8', label: '≥8', points: 7, matches: (n) => n >= 8 },
];

const TITLES: Record<ExhibitionId, string[]> = {
  portraits: ['The Velvet Patron', 'Lady in Ochre', 'Nobleman Study', 'Twin Silhouette', 'Silver Gaze'],
  landscapes: ['Misty Fjord', 'Alpine Dawn', 'Cypress Ridge', 'Golden Estuary', 'Harbor Dusk'],
  still_life: ['Pomegranates & Pewter', 'Sunflowers in Clay', 'Broken Lute', 'Glass & Lemons', 'Copper Kettle'],
  sculptures: ['Marble Torso', 'Bronze Chariot', 'Winged Victory', 'Basalt Bust', 'Terra Cotta Dancer'],
  mythology: ['Icarus Ascending', 'Oracle of Delphi', 'Athena’s Owl', 'Poseidon’s Wake', 'Nymphs at Spring'],
};

export function buildClassicArtDeck(): ArtCard[] {
  const deck: ArtCard[] = [];
  for (const ex of EXHIBITIONS) {
    const names = TITLES[ex.id];
    for (let i = 1; i <= 11; i++) {
      deck.push({
        id: `ca-${ex.id}-pos-${i}`,
        exhibition: ex.id,
        value: 1,
        title: `${names[(i - 1) % names.length]} #${i}`,
      });
    }
    for (let i = 1; i <= 2; i++) {
      deck.push({
        id: `ca-${ex.id}-neg-${i}`,
        exhibition: ex.id,
        value: -1,
        title: `Forgery Critique #${i}`,
      });
    }
  }
  return deck;
}
