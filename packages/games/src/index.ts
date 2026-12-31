import { GameRegistry, type AnyGameDefinition } from '@meepletable/engine';
import { centurySpiceRoadGame } from './century-spice-road/index.js';
import { classicArtGame } from './classic-art/index.js';
import { decryptoGame } from './decrypto/index.js';
import { dixitGame } from './dixit/index.js';
import { farawayGame } from './faraway/index.js';
import { flip7Game } from './flip-7/index.js';
import { flip7VengeanceGame } from './flip-7-vengeance/index.js';
import { jungoGame } from './jungo/index.js';
import { skullKingGame } from './skull-king/index.js';
import { splendorGame } from './splendor/index.js';
import { wingspanGame } from './wingspan/index.js';

export * from './century-spice-road/index.js';
export * from './splendor/index.js';
export * from './jungo/index.js';
export * from './skull-king/index.js';
export * from './faraway/index.js';
export * from './decrypto/index.js';
export * from './classic-art/index.js';
export * from './dixit/index.js';
export * from './wingspan/index.js';
export * from './flip-7/index.js';
export * from './flip-7-vengeance/index.js';

export const ALL_GAMES: readonly AnyGameDefinition[] = [
  centurySpiceRoadGame,
  splendorGame,
  wingspanGame,
  decryptoGame,
  farawayGame,
  classicArtGame,
  skullKingGame,
  jungoGame,
  dixitGame,
  flip7Game,
  flip7VengeanceGame,
];

export function createDefaultRegistry(): GameRegistry {
  const registry = new GameRegistry();
  for (const game of ALL_GAMES) {
    registry.register(game);
  }
  return registry;
}
