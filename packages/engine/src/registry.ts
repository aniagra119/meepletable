import type { GameDefinition, GameMeta } from './types.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyGameDefinition = GameDefinition<any, any, any, any>;

export class GameRegistry {
  private readonly games = new Map<string, AnyGameDefinition>();

  register(game: AnyGameDefinition): this {
    if (this.games.has(game.meta.id)) {
      throw new Error(`Duplicate game registration: ${game.meta.id}`);
    }
    this.games.set(game.meta.id, game);
    return this;
  }

  has(id: string): boolean {
    return this.games.has(id);
  }

  get(id: string): AnyGameDefinition {
    const game = this.games.get(id);
    if (!game) {
      throw new Error(`Unknown game: ${id}`);
    }
    return game;
  }

  list(): AnyGameDefinition[] {
    return Array.from(this.games.values());
  }

  listMeta(): GameMeta[] {
    return this.list().map((g) => g.meta);
  }
}
