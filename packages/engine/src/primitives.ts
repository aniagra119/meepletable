import type { SeededRNG } from './rng.js';

export function nextIndex(current: number, length: number, step = 1): number {
  if (length <= 0) return 0;
  return (((current + step) % length) + length) % length;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function sum(values: readonly number[]): number {
  let total = 0;
  for (const v of values) total += v;
  return total;
}

export function drawFromDeck<T>(
  deck: readonly T[],
  count: number,
): { drawn: T[]; rest: T[] } {
  const actual = Math.max(0, Math.min(count, deck.length));
  return {
    drawn: deck.slice(0, actual),
    rest: deck.slice(actual),
  };
}

export function drawWithReshuffle<T>(
  deck: readonly T[],
  discard: readonly T[],
  count: number,
  rng: SeededRNG,
): { drawn: T[]; deck: T[]; discard: T[]; reshuffled: boolean } {
  let curDeck = deck.slice();
  let curDiscard = discard.slice();
  let reshuffled = false;
  const drawn: T[] = [];

  for (let i = 0; i < count; i++) {
    if (curDeck.length === 0) {
      if (curDiscard.length === 0) break;
      curDeck = rng.shuffle(curDiscard);
      curDiscard = [];
      reshuffled = true;
    }
    drawn.push(curDeck.shift()!);
  }

  return { drawn, deck: curDeck, discard: curDiscard, reshuffled };
}

export function findPlayer<T extends { id: string }>(
  players: readonly T[],
  playerId: string,
): T | undefined {
  return players.find((p) => p.id === playerId);
}

export function pendingPlayers<T extends { id: string }>(
  players: readonly T[],
  submittedIds: ReadonlySet<string> | readonly string[],
): string[] {
  const done = submittedIds instanceof Set ? submittedIds : new Set(submittedIds);
  return players.filter((p) => !done.has(p.id)).map((p) => p.id);
}

export function rankScores(
  entries: Array<{ playerId: string; score: number; tieBreaker?: number; breakdown?: Record<string, number> }>,
): Array<{ playerId: string; score: number; rank: number; breakdown?: Record<string, number> }> {
  const sorted = entries.slice().sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return (b.tieBreaker ?? 0) - (a.tieBreaker ?? 0);
  });

  const out: Array<{ playerId: string; score: number; rank: number; breakdown?: Record<string, number> }> = [];
  let currentRank = 1;
  for (let i = 0; i < sorted.length; i++) {
    const item = sorted[i]!;
    if (i > 0) {
      const prev = sorted[i - 1]!;
      const sameScore = item.score === prev.score;
      const sameTie = (item.tieBreaker ?? 0) === (prev.tieBreaker ?? 0);
      if (!sameScore || !sameTie) {
        currentRank = i + 1;
      }
    }
    out.push({
      playerId: item.playerId,
      score: item.score,
      rank: currentRank,
      breakdown: item.breakdown,
    });
  }
  return out;
}
