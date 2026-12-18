import { describe, expect, it } from 'vitest';
import { GameRunner, SeededRNG, type PlayerSeat } from '@meepletable/engine';
import { buildClassicArtDeck, classicArtGame } from './index.js';
import type { ClassicArtState } from './types.js';

function makeSeats(n: number): PlayerSeat[] {
  const avatars = ['🦊', '🐻', '🐸', '🦉', '🦁'];
  return Array.from({ length: n }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Curator ${i + 1}`,
    avatar: avatars[i % avatars.length]!,
    color: '#ec4899',
    isBot: false,
    connected: true,
  }));
}

function playToFinish(playerCount: number, seasons: number, seed = 600 + playerCount) {
  const rng = new SeededRNG(seed);
  let state = classicArtGame.setup(makeSeats(playerCount), { seasons }, rng);
  let guard = 0;

  while (!classicArtGame.isGameOver(state)) {
    guard++;
    if (guard > 600) {
      throw new Error(`Classic Art ${playerCount}p stalled at season ${state.seasonNumber} phase ${state.phase}`);
    }
    const active = classicArtGame.getActivePlayers(state);
    expect(active.length).toBeGreaterThan(0);
    const actorId = active[0]!;
    const action = classicArtGame.botAction(state, actorId, rng);
    expect(action).not.toBeNull();
    const valid = classicArtGame.validateAction(state, actorId, action!);
    expect(valid).toEqual({ ok: true });
    state = classicArtGame.applyAction(state, actorId, action!, rng).state;
  }

  return state;
}

describe('Classic Art rules, masking & scoring', () => {
  it('has 65 cards (11+2 per exhibition), masks rival hands, and enforces exclusive betting slots', () => {
    expect(buildClassicArtDeck()).toHaveLength(65);

    const runner = new GameRunner(classicArtGame);
    let snap = runner.init(makeSeats(3), { seasons: 3 }, 77);

    const p1View = runner.maskForViewer(snap, 'p1');
    expect(p1View.players[0]!.hand).toHaveLength(10);
    expect(p1View.players[1]!.hand).toBeNull();
    expect(p1View.hiddenRemovedCount).toBe(65 - 5 - 30);
    expect(runner.maskForViewer(snap, null).players[0]!.hand).toBeNull();

    const b1 = runner.dispatch(
      snap,
      'p1',
      { type: 'PLACE_HIGH_RISK', exhibition: 'portraits', slotId: 'eq5' },
      true,
    );
    expect(b1.ok).toBe(true);
    if (!b1.ok) return;
    snap = b1.snapshot;

    // p2 cannot bet on the same slot
    const b2 = runner.dispatch(
      snap,
      'p2',
      { type: 'PLACE_HIGH_RISK', exhibition: 'portraits', slotId: 'eq5' },
      true,
    );
    expect(b2.ok).toBe(false);
  });

  it('doubles High-Risk payouts, cancels negatives, refunds missed tokens to 6 at <=1, and enforces starter NEXT_SEASON', () => {
    const rng = new SeededRNG(15);
    let state = classicArtGame.setup(makeSeats(2), { seasons: 2 }, rng);

    // Clear gallery and deal controlled 2-card hands so Season 1 scores immediately cleanly
    state = {
      ...state,
      gallery: {
        portraits: [{ id: 'g1', exhibition: 'portraits', value: 1, title: 'P1' }],
        landscapes: [],
        still_life: [],
        sculptures: [],
        mythology: [],
      },
      players: state.players.map((p) => ({
        ...p,
        hand: [
          { id: `${p.id}-c1`, exhibition: 'portraits', value: 1, title: 'Study A' },
          { id: `${p.id}-c2`, exhibition: 'portraits', value: -1, title: 'Critique' },
        ],
      })),
    };

    // P1 places 2x high-risk on Portraits <=2 (6 * 2 = 12 pts); net will be 1 + (1-1) + (1-1) = 1 -> matches <=2!
    state = classicArtGame.applyAction(
      state,
      'p1',
      { type: 'PLACE_HIGH_RISK', exhibition: 'portraits', slotId: 'le2' },
      rng,
    ).state;
    state = classicArtGame.applyAction(state, 'p2', { type: 'SKIP_HIGH_RISK' }, rng).state;
    expect(state.phase).toBe('SEASON_PLAY');
    expect(state.recentMoves).toHaveLength(2);
    expect(state.recentMoves?.[0]).toMatchObject({
      playerId: 'p1',
      kind: 'PLACE_HIGH_RISK',
      betPlaced: { exhibition: 'portraits', slotId: 'le2', isHighRisk: true },
    });

    // Give P2 only 1 token left and miss bet -> should drop to 0 -> auto-refund to 6
    state = {
      ...state,
      players: state.players.map((p, i) => (i === 1 ? { ...p, tokensRemaining: 1 } : p)),
    };

    state = classicArtGame.applyAction(
      state,
      'p1',
      { type: 'PLAY_TURN', cardIds: ['p1-c1', 'p1-c2'] },
      rng,
    ).state;
    state = classicArtGame.applyAction(
      state,
      'p2',
      { type: 'PLAY_TURN', cardIds: ['p2-c1', 'p2-c2'], bet: { exhibition: 'portraits', slotId: 'ge8' } },
      rng,
    ).state;

    expect(state.recentMoves).toHaveLength(4);
    expect(state.recentMoves?.[2]?.cardsPlayed).toHaveLength(2);
    expect(state.recentMoves?.[3]).toMatchObject({
      playerId: 'p2',
      kind: 'PLAY_TURN',
      betPlaced: { exhibition: 'portraits', slotId: 'ge8', isHighRisk: false },
    });

    expect(state.phase).toBe('SEASON_SUMMARY');
    const p1 = state.players[0]!;
    const p2 = state.players[1]!;
    expect(p1.prestige).toBe(12);
    expect(p1.tokensRemaining).toBe(6); // spent 1 high-risk, refunded +1
    expect(p2.prestige).toBe(0);
    expect(p2.tokensRemaining).toBe(6); // dropped to 0 -> catch-up refund to 6!

    // Non-starter (p2) cannot call NEXT_SEASON
    expect(classicArtGame.validateAction(state, 'p2', { type: 'NEXT_SEASON' }).ok).toBe(false);
    const s2 = classicArtGame.applyAction(state, 'p1', { type: 'NEXT_SEASON' }, rng).state;
    expect(s2.seasonNumber).toBe(2);
    expect(s2.starterIndex).toBe(1);
    expect(s2.recentMoves).toEqual([]);
    expect((s2.moveSeq ?? 0) >= 4).toBe(true);
  });

  it('completes full 2p (2s), 3p (3s), and 5p (3s) games cleanly', () => {
    for (const [count, seasons] of [
      [2, 2],
      [3, 3],
      [5, 3],
    ] as const) {
      const done = playToFinish(count, seasons, 800 + count);
      expect(done.phase).toBe('GAME_OVER');
      const scores = classicArtGame.getScores(done);
      expect(scores).toHaveLength(count);
      expect(scores[0]!.rank).toBe(1);
      expect(done.seasonNumber).toBe(seasons);
    }
  });
});
