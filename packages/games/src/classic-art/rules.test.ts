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
    expect(p1View.players[0]!.hand).toHaveLength(11);
    expect(p1View.players[1]!.hand).toBeNull();
    expect(p1View.hiddenRemovedCount).toBe(65 - 5 - 33);
    expect(p1View.players[0]!.hasDoubleChip).toBe(true);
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

  it('supports 3x Triple opening bet, blocks final-round bets, discards 1 hidden on 3-card hand, and refunds to 6 at <=1', () => {
    const rng = new SeededRNG(15);
    let state = classicArtGame.setup(makeSeats(2), { seasons: 2 }, rng);

    // Clear gallery and deal controlled 5-card hands: Turn 1 regular (5 -> 3 cards, betting allowed),
    // Turn 2 final round (3 cards -> hang 2 & discard 1 hidden, betting forbidden).
    state = {
      ...state,
      hiddenRemovedCount: 38,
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
          { id: `${p.id}-c3`, exhibition: 'portraits', value: 1, title: 'Study B' },
          { id: `${p.id}-c4`, exhibition: 'portraits', value: -1, title: 'Critique 2' },
          { id: `${p.id}-disc`, exhibition: 'landscapes', value: 1, title: 'Secret Discard' },
        ],
      })),
    };

    // P1 places 3x Triple opening bet on Portraits <=2 (6 * 3 = 18 pts); net will be 1 -> matches <=2!
    state = classicArtGame.applyAction(
      state,
      'p1',
      { type: 'PLACE_HIGH_RISK', exhibition: 'portraits', slotId: 'le2', useDoubleChip: true },
      rng,
    ).state;
    state = classicArtGame.applyAction(state, 'p2', { type: 'SKIP_HIGH_RISK' }, rng).state;
    expect(state.phase).toBe('SEASON_PLAY');
    expect(state.players[0]!.doubleChipAvailable).toBe(false);
    expect(state.recentMoves).toHaveLength(2);
    expect(state.recentMoves?.[0]).toMatchObject({
      playerId: 'p1',
      kind: 'PLACE_HIGH_RISK',
      betPlaced: { exhibition: 'portraits', slotId: 'le2', isHighRisk: true, multiplier: 3 },
    });

    // Give P2 only 1 token left on regular turn -> miss bet -> drops to 0 -> auto-refund to 6 at season end
    state = {
      ...state,
      players: state.players.map((p, i) => (i === 1 ? { ...p, tokensRemaining: 1 } : p)),
    };

    // Turn 1 (regular: 5 cards): P1 plays c1,c2 (no bet); P2 plays c1,c2 + misses bet on ge8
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

    expect(state.players[0]!.hand).toHaveLength(3);
    expect(state.players[1]!.hand).toHaveLength(3);

    // Final Round (3 cards): betting MUST be rejected!
    expect(
      classicArtGame.validateAction(state, 'p1', {
        type: 'PLAY_TURN',
        cardIds: ['p1-c3', 'p1-c4'],
        discardCardId: 'p1-disc',
        bet: { exhibition: 'portraits', slotId: 'eq3' },
      }).ok,
    ).toBe(false);

    // Final Round: hang 2 & discard 1 hidden
    state = classicArtGame.applyAction(
      state,
      'p1',
      { type: 'PLAY_TURN', cardIds: ['p1-c3', 'p1-c4'], discardCardId: 'p1-disc' },
      rng,
    ).state;
    state = classicArtGame.applyAction(
      state,
      'p2',
      { type: 'PLAY_TURN', cardIds: ['p2-c3', 'p2-c4'], discardCardId: 'p2-disc' },
      rng,
    ).state;

    // Discarded landscape cards did NOT enter the landscapes gallery; hiddenRemovedCount increased by 2
    expect(state.gallery.landscapes).toHaveLength(0);
    expect(state.hiddenRemovedCount).toBe(40);
    expect(state.recentMoves?.slice(-1)[0]).toMatchObject({
      playerId: 'p2',
      kind: 'PLAY_TURN',
      betPlaced: null,
      discardedHidden: true,
    });

    expect(state.phase).toBe('SEASON_SUMMARY');
    const p1 = state.players[0]!;
    const p2 = state.players[1]!;
    expect(p1.prestige).toBe(18);
    expect(p1.tokensRemaining).toBe(6); // spent 1 triple bet, refunded +1
    expect(p1.hasDoubleChip).toBe(true); // Double chip won & returned
    expect(p2.prestige).toBe(0);
    expect(p2.tokensRemaining).toBe(6); // dropped to 0 -> catch-up refund to 6!
    expect(p2.hasDoubleChip).toBe(true);

    // Non-starter (p2) cannot call NEXT_SEASON
    expect(classicArtGame.validateAction(state, 'p2', { type: 'NEXT_SEASON' }).ok).toBe(false);
    const s2 = classicArtGame.applyAction(state, 'p1', { type: 'NEXT_SEASON' }, rng).state;
    expect(s2.seasonNumber).toBe(2);
    expect(s2.starterIndex).toBe(1);
    expect(s2.recentMoves).toEqual([]);
    expect((s2.moveSeq ?? 0) >= 6).toBe(true);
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

  it('gives all 65 cards unique titles, artist/year metadata, and 55 distinct artwork slugs', () => {
    const deck = buildClassicArtDeck();
    expect(deck).toHaveLength(65);
    const ids = new Set(deck.map((c) => c.id));
    const titles = new Set(deck.map((c) => c.title));
    expect(ids.size).toBe(65);
    expect(titles.size).toBe(65);
    for (const card of deck) {
      expect(card.artist?.trim().length).toBeGreaterThan(0);
      expect(card.year?.trim().length).toBeGreaterThan(0);
      expect(card.artSlug?.trim().length).toBeGreaterThan(0);
      expect(card.artUrl).toBeUndefined();
    }
    const posSlugs = new Set(deck.filter((c) => c.value > 0).map((c) => c.artSlug));
    expect(posSlugs.size).toBe(55);
  });
});
