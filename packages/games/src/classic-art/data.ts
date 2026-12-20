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
  { id: 'le1', label: '1−', points: 5, matches: (n) => n <= 1 },
  { id: 'le2', label: '2−', points: 3, matches: (n) => n <= 2 },
  { id: 'le3', label: '3−', points: 2, matches: (n) => n <= 3 },
  { id: 'le4', label: '4−', points: 1, matches: (n) => n <= 4 },
  { id: 'ge5', label: '5+', points: 1, matches: (n) => n >= 5 },
  { id: 'ge6', label: '6+', points: 2, matches: (n) => n >= 6 },
  { id: 'ge7', label: '7+', points: 3, matches: (n) => n >= 7 },
  { id: 'ge8', label: '8+', points: 5, matches: (n) => n >= 8 },
];

interface ArtworkSpec {
  slug: string;
  title: string;
  artist: string;
  year: string;
  focal?: 'top' | 'center';
}

const POSITIVE_WORKS: Record<ExhibitionId, ArtworkSpec[]> = {
  portraits: [
    { slug: 'mona-lisa', title: 'Mona Lisa', artist: 'Leonardo da Vinci', year: 'c. 1503', focal: 'top' },
    { slug: 'girl-with-a-pearl-earring', title: 'Girl with a Pearl Earring', artist: 'Johannes Vermeer', year: 'c. 1665', focal: 'top' },
    { slug: 'the-scream', title: 'The Scream', artist: 'Edvard Munch', year: '1893', focal: 'top' },
    { slug: 'adele-bloch-bauer', title: 'Portrait of Adele Bloch-Bauer I', artist: 'Gustav Klimt', year: '1907', focal: 'top' },
    { slug: 'van-gogh-self-portrait', title: 'Self-Portrait', artist: 'Vincent van Gogh', year: '1889', focal: 'top' },
    { slug: 'lady-with-an-ermine', title: 'Lady with an Ermine', artist: 'Leonardo da Vinci', year: 'c. 1489', focal: 'top' },
    { slug: 'arnolfini-portrait', title: 'Arnolfini Portrait', artist: 'Jan van Eyck', year: '1434', focal: 'top' },
    { slug: 'napoleon-alps', title: 'Napoleon Crossing the Alps', artist: 'Jacques-Louis David', year: '1801', focal: 'top' },
    { slug: 'madame-x', title: 'Portrait of Madame X', artist: 'John Singer Sargent', year: '1884', focal: 'top' },
    { slug: 'whistlers-mother', title: "Whistler's Mother", artist: 'James McNeill Whistler', year: '1871', focal: 'top' },
    { slug: 'las-meninas', title: 'Las Meninas', artist: 'Diego Velázquez', year: '1656', focal: 'top' },
  ],
  landscapes: [
    { slug: 'starry-night', title: 'The Starry Night', artist: 'Vincent van Gogh', year: '1889' },
    { slug: 'great-wave', title: 'The Great Wave off Kanagawa', artist: 'Katsushika Hokusai', year: 'c. 1831' },
    { slug: 'impression-sunrise', title: 'Impression, Sunrise', artist: 'Claude Monet', year: '1872' },
    { slug: 'wanderer-sea-of-fog', title: 'Wanderer above the Sea of Fog', artist: 'Caspar David Friedrich', year: '1818', focal: 'top' },
    { slug: 'fighting-temeraire', title: 'The Fighting Temeraire', artist: 'J. M. W. Turner', year: '1839' },
    { slug: 'water-lily-bridge', title: 'Bridge over a Pond of Water Lilies', artist: 'Claude Monet', year: '1899' },
    { slug: 'grande-jatte', title: 'A Sunday on La Grande Jatte', artist: 'Georges Seurat', year: '1884' },
    { slug: 'hay-wain', title: 'The Hay Wain', artist: 'John Constable', year: '1821' },
    { slug: 'view-of-delft', title: 'View of Delft', artist: 'Johannes Vermeer', year: 'c. 1660' },
    { slug: 'hunters-in-the-snow', title: 'The Hunters in the Snow', artist: 'Pieter Bruegel the Elder', year: '1565' },
    { slug: 'ninth-wave', title: 'The Ninth Wave', artist: 'Ivan Aivazovsky', year: '1850' },
  ],
  still_life: [
    { slug: 'sunflowers', title: 'Sunflowers', artist: 'Vincent van Gogh', year: '1888' },
    { slug: 'basket-of-fruit', title: 'Basket of Fruit', artist: 'Caravaggio', year: 'c. 1599' },
    { slug: 'basket-of-apples', title: 'The Basket of Apples', artist: 'Paul Cézanne', year: 'c. 1893' },
    { slug: 'almond-blossoms', title: 'Almond Blossoms', artist: 'Vincent van Gogh', year: '1890' },
    { slug: 'quince-cabbage-melon', title: 'Still Life with Quince, Cabbage, Melon and Cucumber', artist: 'Juan Sánchez Cotán', year: '1602' },
    { slug: 'lemons-oranges-rose', title: 'Still Life with Lemons, Oranges and a Rose', artist: 'Francisco de Zurbarán', year: '1633' },
    { slug: 'cheeses-almonds-pretzels', title: 'Still Life with Cheeses, Almonds and Pretzels', artist: 'Clara Peeters', year: '1615' },
    { slug: 'gilt-cup', title: 'Still Life with a Gilt Cup', artist: 'Willem Claesz. Heda', year: '1635' },
    { slug: 'vanitas-allegory', title: 'Allegory of the Vanities of Human Life', artist: 'Harmen Steenwijck', year: 'c. 1640' },
    { slug: 'the-goldfinch', title: 'The Goldfinch', artist: 'Carel Fabritius', year: '1654' },
    { slug: 'harmony-in-red', title: 'The Dessert: Harmony in Red', artist: 'Henri Matisse', year: '1908' },
  ],
  sculptures: [
    { slug: 'david', title: 'David', artist: 'Michelangelo', year: '1504', focal: 'top' },
    { slug: 'venus-de-milo', title: 'Venus de Milo', artist: 'Alexandros of Antioch', year: 'c. 150 BC', focal: 'top' },
    { slug: 'winged-victory', title: 'Winged Victory of Samothrace', artist: 'Ancient Greek', year: 'c. 190 BC', focal: 'top' },
    { slug: 'the-thinker', title: 'The Thinker', artist: 'Auguste Rodin', year: '1904', focal: 'top' },
    { slug: 'pieta', title: 'Pietà', artist: 'Michelangelo', year: '1499', focal: 'top' },
    { slug: 'nefertiti-bust', title: 'Bust of Nefertiti', artist: 'Thutmose', year: 'c. 1345 BC', focal: 'top' },
    { slug: 'laocoon', title: 'Laocoön and His Sons', artist: 'Ancient Greek', year: 'c. 40 BC', focal: 'top' },
    { slug: 'apollo-and-daphne', title: 'Apollo and Daphne', artist: 'Gian Lorenzo Bernini', year: '1625', focal: 'top' },
    { slug: 'discobolus', title: 'Discobolus', artist: 'Myron', year: 'c. 450 BC', focal: 'top' },
    { slug: 'the-kiss-rodin', title: 'The Kiss', artist: 'Auguste Rodin', year: '1882', focal: 'top' },
    { slug: 'psyche-cupid', title: "Psyche Revived by Cupid's Kiss", artist: 'Antonio Canova', year: '1793', focal: 'top' },
  ],
  mythology: [
    { slug: 'birth-of-venus', title: 'The Birth of Venus', artist: 'Sandro Botticelli', year: 'c. 1485' },
    { slug: 'primavera', title: 'Primavera', artist: 'Sandro Botticelli', year: 'c. 1482' },
    { slug: 'creation-of-adam', title: 'The Creation of Adam', artist: 'Michelangelo', year: 'c. 1512' },
    { slug: 'school-of-athens', title: 'The School of Athens', artist: 'Raphael', year: '1511' },
    { slug: 'saturn-devouring', title: 'Saturn Devouring His Son', artist: 'Francisco Goya', year: 'c. 1823', focal: 'top' },
    { slug: 'bacchus-and-ariadne', title: 'Bacchus and Ariadne', artist: 'Titian', year: '1523' },
    { slug: 'fall-of-icarus', title: 'Landscape with the Fall of Icarus', artist: 'Pieter Bruegel the Elder', year: 'c. 1560' },
    { slug: 'narcissus', title: 'Narcissus', artist: 'Caravaggio', year: 'c. 1599' },
    { slug: 'medusa', title: 'Medusa', artist: 'Caravaggio', year: '1597' },
    { slug: 'ulysses-sirens', title: 'Ulysses and the Sirens', artist: 'John William Waterhouse', year: '1891' },
    { slug: 'triumph-of-galatea', title: 'The Triumph of Galatea', artist: 'Raphael', year: '1512' },
  ],
};

const CRITIQUE_WORKS: Record<ExhibitionId, [ArtworkSpec, ArtworkSpec]> = {
  portraits: [
    {
      slug: 'critique-portraits',
      title: 'Disputed Attribution',
      artist: 'Francisco Goya · Etching Study',
      year: '1799',
      focal: 'top',
    },
    {
      slug: 'critique-portraits',
      title: 'Counterfeit Portrait',
      artist: 'Francisco Goya · Etching Study',
      year: '1799',
      focal: 'top',
    },
  ],
  landscapes: [
    {
      slug: 'critique-landscapes',
      title: 'Forged Horizon',
      artist: 'Rembrandt · Drypoint Etching',
      year: '1643',
      focal: 'center',
    },
    {
      slug: 'critique-landscapes',
      title: "Restorer's Blunder",
      artist: 'Rembrandt · Drypoint Etching',
      year: '1643',
      focal: 'center',
    },
  ],
  still_life: [
    {
      slug: 'critique-still-life',
      title: 'Stolen Provenance',
      artist: 'Albrecht Dürer · Engraving',
      year: '1514',
      focal: 'center',
    },
    {
      slug: 'critique-still-life',
      title: 'Altered Still Life',
      artist: 'Albrecht Dürer · Engraving',
      year: '1514',
      focal: 'center',
    },
  ],
  sculptures: [
    {
      slug: 'critique-sculptures',
      title: 'Plaster Cast Forgery',
      artist: 'Leonardo da Vinci · Ink Folio',
      year: 'c. 1490',
      focal: 'center',
    },
    {
      slug: 'critique-sculptures',
      title: 'Broken Provenance',
      artist: 'Leonardo da Vinci · Ink Folio',
      year: 'c. 1490',
      focal: 'center',
    },
  ],
  mythology: [
    {
      slug: 'critique-mythology',
      title: 'Apocryphal Copy',
      artist: 'Albrecht Dürer · Engraving',
      year: '1513',
      focal: 'center',
    },
    {
      slug: 'critique-mythology',
      title: 'Salon Rejection',
      artist: 'Albrecht Dürer · Engraving',
      year: '1513',
      focal: 'center',
    },
  ],
};

export function buildClassicArtDeck(): ArtCard[] {
  const deck: ArtCard[] = [];
  for (const ex of EXHIBITIONS) {
    const works = POSITIVE_WORKS[ex.id];
    works.forEach((work, idx) => {
      deck.push({
        id: `ca-${ex.id}-pos-${idx + 1}`,
        exhibition: ex.id,
        value: 1,
        title: work.title,
        artist: work.artist,
        year: work.year,
        artSlug: work.slug,
        focal: work.focal ?? 'center',
      });
    });

    const critiques = CRITIQUE_WORKS[ex.id];
    critiques.forEach((work, idx) => {
      deck.push({
        id: `ca-${ex.id}-neg-${idx + 1}`,
        exhibition: ex.id,
        value: -1,
        title: work.title,
        artist: work.artist,
        year: work.year,
        artSlug: work.slug,
        focal: work.focal ?? 'center',
      });
    });
  }
  return deck;
}
