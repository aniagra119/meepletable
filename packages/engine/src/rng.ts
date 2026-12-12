/**
 * Deterministic serializable Mulberry32 PRNG.
 * All game state randomness flows through this generator so games are
 * reproducible, debuggable, and cleanly snapshot-restorable in SQLite.
 */
export class SeededRNG {
  private _state: number;

  constructor(seed: number) {
    this._state = seed >>> 0;
  }

  get state(): number {
    return this._state;
  }

  clone(): SeededRNG {
    return new SeededRNG(this._state);
  }

  /** Returns a float in [0, 1). */
  next(): number {
    this._state = (this._state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(this._state ^ (this._state >>> 15), 1 | this._state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Returns an integer in [0, max). */
  nextInt(max: number): number {
    if (max <= 0) {
      throw new RangeError(`nextInt(max) requires max > 0, received ${max}`);
    }
    return Math.floor(this.next() * max);
  }

  /** Returns an integer in [min, max] inclusive. */
  range(min: number, max: number): number {
    if (max < min) {
      throw new RangeError(`range(min, max) requires max >= min`);
    }
    return min + this.nextInt(max - min + 1);
  }

  /** Returns a new shuffled copy of the array (Fisher-Yates). */
  shuffle<T>(items: readonly T[]): T[] {
    const copy = items.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = this.nextInt(i + 1);
      const tmp = copy[i]!;
      copy[i] = copy[j]!;
      copy[j] = tmp;
    }
    return copy;
  }

  /** Picks a random item from a non-empty array. */
  pick<T>(items: readonly T[]): T {
    if (items.length === 0) {
      throw new RangeError('Cannot pick from empty array');
    }
    return items[this.nextInt(items.length)]!;
  }
}
