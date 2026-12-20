import { describe, expect, it } from 'vitest';
import { GameRunner, SeededRNG, type PlayerSeat } from '@meepletable/engine';
import { BET_SLOTS, buildClassicArtDeck, classicArtGame, EXHIBITIONS } from './index.js';
import type { ClassicArtOptions, ClassicArtState } from './types.js';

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

function playToFinish(playerCount: number, options: ClassicArtOptions, seed = 600 + playerCount) {
  const rng = new SeededRNG(seed);
  let state = classicArtGame.setup(makeSeats(playerCount), options, rng);
  let guard = 0;

  while (!classicArtGame.isGameOver(state)) {
    guard++;
    if (guard > 1600) {
      throw new Error(
        `Classic Art ${playerCount}p stalled at season ${state.seasonNumber} phase ${state.phase}`,
      );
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

describe('Classic Art official CMON rules, masking & scoring', () => {
  it('deals official hand sizes (2p: 11+10 House, 3p: 11, 4p: 9, 5p: 7), reveals 2 starters, and uses 8 cumulative slots', () => {
    expect(buildClassicArtDeck()).toHaveLength(65);
    expect(BET_SLOTS.map((s) => [s.id, s.label, s.points])).toEqual([
      ['le1', '1−', 5],
      ['le2', '2−', 3],
      ['le3', '3−', 2],
      ['le4', '4−', 1],
      ['ge5', '5+', 1],
      ['ge6', '6+', 2],
      ['ge7', '7+', 3],
      ['ge8', '8+', 5],
    ]);

    // Verify cumulative threshold semantics
    const le2 = BET_SLOTS.find((s) => s.id === 'le2')!;
    expect([0, 1, 2].every((n) => le2.matches(n))).toBe(true);
    expect([3, 4, 5].some((n) => le2.matches(n))).toBe(false);
    const ge6 = BET_SLOTS.find((s) => s.id === 'ge6')!;
    expect([4, 5].some((n) => ge6.matches(n))).toBe(false);
    expect([6, 7, 8, 9].every((n) => ge6.matches(n))).toBe(true);

    const expected: Array<[number, number, number, number]> = [
      // [playerCount, handSize, houseDeck, hiddenRemaining]
      [2, 11, 10, 65 - 2 - 22 - 10],
      [3, 11, 0, 65 - 2 - 33],
      [4, 9, 0, 65 - 2 - 36],
      [5, 7, 0, 65 - 2 - 35],
    ];
    for (const [count, handSize, houseSize, hidden] of expected) {
      const st = classicArtGame.setup(makeSeats(count), { mode: 'official' }, new SeededRNG(42 + count));
      const starters = Object.values(st.gallery).reduce((s, arr) => s + arr.length, 0);
      expect(starters).toBe(2);
      expect(st.houseDeck ?? []).toHaveLength(houseSize);
      expect(st.hiddenRemovedCount).toBe(hidden);
      for (const p of st.players) {
        expect(p.hand).toHaveLength(handSize);
        expect(p.tokensRemaining).toBe(6);
      }
    }
  });

  it('runs Opening High-Risk clockwise, masks rival hands, and enforces exclusive betting slots', () => {
    const runner = new GameRunner(classicArtGame);
    let snap = runner.init(makeSeats(3), { mode: 'official' }, 77);

    const p1View = runner.maskForViewer(snap, 'p1');
    expect(p1View.activePlayerIds).toEqual(['p1']); // clockwise, NOT simultaneous
    expect(p1View.players[0]!.hand).toHaveLength(11);
    expect(p1View.players[1]!.hand).toBeNull();
    expect(p1View.hiddenRemovedCount).toBe(65 - 2 - 33);
    expect(runner.maskForViewer(snap, null).players[0]!.hand).toBeNull();

    // p2 cannot act out of turn during clockwise Opening Wager
    const outOfTurn = runner.dispatch(snap, 'p2', { type: 'SKIP_HIGH_RISK' }, true);
    expect(outOfTurn.ok).toBe(false);

    const b1 = runner.dispatch(
      snap,
      'p1',
      { type: 'PLACE_HIGH_RISK', exhibition: 'portraits', slotId: 'ge5' },
      true,
    );
    expect(b1.ok).toBe(true);
    if (!b1.ok) return;
    snap = b1.snapshot;

    // Now p2 is active, and cannot reuse occupied slot ge5
    expect(runner.maskForViewer(snap, 'p2').activePlayerIds).toEqual(['p2']);
    const b2 = runner.dispatch(
      snap,
      'p2',
      { type: 'PLACE_HIGH_RISK', exhibition: 'portraits', slotId: 'ge5' },
      true,
    );
    expect(b2.ok).toBe(false);
  });

  it('supports 2-token Double Down (3x Opening / 2x Regular), 2p House reveals, simultaneous Final Round, 0-10 track cap, and 5+ qualification', () => {
    const rng = new SeededRNG(15);
    let state = classicArtGame.setup(makeSeats(2), { mode: 'official' }, rng);

    // Controlled 2p setup: 5 cards in hand each, 4 House cards left (1 per regular turn * 2 + 2 final reveal)
    const makeHouse = (id: string, ex: 'still_life' | 'sculptures' | 'mythology') => ({
      id,
      exhibition: ex,
      value: 1 as const,
      title: `House ${id}`,
    });

    state = {
      ...state,
      hiddenRemovedCount: 38,
      houseDeck: [
        makeHouse('h1', 'still_life'),
        makeHouse('h2', 'sculptures'),
        makeHouse('h3', 'mythology'),
        makeHouse('h4', 'mythology'),
      ],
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
          { id: `${p.id}-c2`, exhibition: 'portraits', value: -1, title: 'Loan A' },
          { id: `${p.id}-c3`, exhibition: 'portraits', value: 1, title: 'Study B' },
          { id: `${p.id}-c4`, exhibition: 'portraits', value: -1, title: 'Loan B' },
          { id: `${p.id}-disc`, exhibition: 'landscapes', value: 1, title: 'Secret Discard' },
        ],
      })),
    };

    // P1 places Double Down (2 tokens) + High-Risk (3x) on Portraits 1- (5 * 3 = 15 -> capped at 10!)
    state = classicArtGame.applyAction(
      state,
      'p1',
      { type: 'PLACE_HIGH_RISK', exhibition: 'portraits', slotId: 'le1', useDoubleChip: true },
      rng,
    ).state;
    expect(state.players[0]!.tokensRemaining).toBe(4);
    expect(state.players[0]!.usedDoubleDownThisSeason).toBe(true);
    expect(state.players[1]!.hasResolvedHighRisk).toBe(false);

    // P2 skips opening wager -> enters SEASON_PLAY at starterIndex (p1)
    state = classicArtGame.applyAction(state, 'p2', { type: 'SKIP_HIGH_RISK' }, rng).state;
    expect(state.phase).toBe('SEASON_PLAY');
    expect(classicArtGame.getActivePlayers(state)).toEqual(['p1']);

    // P1 cannot Double Down again this season
    expect(
      classicArtGame.validateAction(state, 'p1', {
        type: 'PLAY_TURN',
        cardIds: ['p1-c1', 'p1-c2'],
        bet: { exhibition: 'landscapes', slotId: 'le2', useDoubleChip: true },
      }).ok,
    ).toBe(false);

    // P1 regular turn: hangs 2 artworks + places 1-token bet on Landscapes 4- (1 pt -> stays unqualified <5!)
    // House reveals h1 (still_life)
    state = classicArtGame.applyAction(
      state,
      'p1',
      {
        type: 'PLAY_TURN',
        cardIds: ['p1-c1', 'p1-c2'],
        bet: { exhibition: 'landscapes', slotId: 'le4' },
      },
      rng,
    ).state;
    expect(state.gallery.still_life).toHaveLength(1);
    expect(state.houseDeck).toHaveLength(3);

    // Give P2 only 2 tokens left -> Double Down miss drops to 0 -> auto-recover to 6 at season end
    state = {
      ...state,
      players: state.players.map((p, i) => (i === 1 ? { ...p, tokensRemaining: 2 } : p)),
    };

    // P2 regular turn: hangs 2 artworks + misses 2-token Double Down on Portraits 8+
    // House reveals h2 (sculptures). Both players now have 3 cards -> enters simultaneous FINAL_ROUND!
    state = classicArtGame.applyAction(
      state,
      'p2',
      {
        type: 'PLAY_TURN',
        cardIds: ['p2-c1', 'p2-c2'],
        bet: { exhibition: 'portraits', slotId: 'ge8', useDoubleChip: true },
      },
      rng,
    ).state;
    expect(state.phase).toBe('FINAL_ROUND');
    expect(state.gallery.sculptures).toHaveLength(1);
    expect(state.houseDeck).toHaveLength(2);
    expect(classicArtGame.getActivePlayers(state)).toEqual(['p1', 'p2']);

    // FINAL_ROUND forbids betting
    expect(
      classicArtGame.validateAction(state, 'p1', {
        type: 'PLAY_TURN',
        cardIds: ['p1-c3', 'p1-c4'],
        discardCardId: 'p1-disc',
        bet: { exhibition: 'portraits', slotId: 'le2' },
      }).ok,
    ).toBe(false);

    // P1 submits secret final choice -> NOT revealed in gallery yet!
    state = classicArtGame.applyAction(
      state,
      'p1',
      { type: 'PLAY_TURN', cardIds: ['p1-c3', 'p1-c4'], discardCardId: 'p1-disc' },
      rng,
    ).state;
    expect(state.phase).toBe('FINAL_ROUND');
    expect(state.gallery.portraits).toHaveLength(5); // starter(1) + p1(2) + p2(2); p1's final 2 not revealed yet!
    expect(classicArtGame.maskState(state, 'p2').players[0]!.hasSubmittedFinal).toBe(true);
    expect(classicArtGame.getActivePlayers(state)).toEqual(['p2']);

    // P2 submits -> simultaneous reveal + remaining 2 House cards (mythology) + scoreSeason!
    state = classicArtGame.applyAction(
      state,
      'p2',
      { type: 'PLAY_TURN', cardIds: ['p2-c3', 'p2-c4'], discardCardId: 'p2-disc' },
      rng,
    ).state;

    expect(state.gallery.landscapes).toHaveLength(0);
    expect(state.gallery.mythology).toHaveLength(2);
    expect(state.houseDeck).toHaveLength(0);
    expect(state.hiddenRemovedCount).toBe(40);
    expect(state.phase).toBe('SEASON_SUMMARY'); // only 1 of 5 tracks >= 5!

    const p1 = state.players[0]!;
    const p2 = state.players[1]!;
    expect(p1.categoryPrestige?.portraits).toBe(10); // 15 capped at 10!
    expect(p1.categoryPrestige?.landscapes).toBe(1); // <5 so unqualified!
    expect(p1.prestige).toBe(10); // only 5-10 tracks count in official mode
    expect(p1.rawPrestige).toBe(11);
    expect(p1.tokensRemaining).toBe(6); // spent 2 + 1 = 3, won back all 3!

    expect(p2.tokensRemaining).toBe(6); // lost 2 tokens -> 0 left -> auto-recovered to 6!
    expect(p2.prestige).toBe(0);

    // Non-starter (p2) cannot call NEXT_SEASON
    expect(classicArtGame.validateAction(state, 'p2', { type: 'NEXT_SEASON' }).ok).toBe(false);
    const s2 = classicArtGame.applyAction(state, 'p1', { type: 'NEXT_SEASON' }, rng).state;
    expect(s2.seasonNumber).toBe(2);
    expect(s2.starterIndex).toBe(1);
    expect(s2.turnIndex).toBe(1);
    expect(s2.houseDeck).toHaveLength(10);
  });

  it('ends official game only once all 5 categories reach 5+, and ignores 1-4 tracks in final score', () => {
    const rng = new SeededRNG(21);
    let state = classicArtGame.setup(makeSeats(2), { mode: 'official' }, rng);
    state = {
      ...state,
      phase: 'FINAL_ROUND',
      houseDeck: [],
      gallery: {
        portraits: [],
        landscapes: [],
        still_life: [],
        sculptures: [],
        mythology: [],
      },
      players: state.players.map((p, idx) => ({
        ...p,
        categoryPrestige:
          idx === 0
            ? { portraits: 5, landscapes: 6, still_life: 5, sculptures: 5, mythology: 4 }
            : { portraits: 4, landscapes: 4, still_life: 4, sculptures: 4, mythology: 4 },
        hand: [
          { id: `${p.id}-a`, exhibition: 'mythology', value: -1, title: 'L1' },
          { id: `${p.id}-b`, exhibition: 'mythology', value: -1, title: 'L2' },
          { id: `${p.id}-c`, exhibition: 'portraits', value: 1, title: 'D1' },
        ],
      })),
      bets: [
        // p1 lands mythology 1- (5 pts) -> pushes mythology from 4 to 9 -> ALL 5 tracks >= 5 -> GAME_OVER!
        { playerId: 'p1', exhibition: 'mythology', slotId: 'le1', isHighRisk: false, tokenCount: 1, multiplier: 1 },
      ],
    };

    state = classicArtGame.applyAction(
      state,
      'p1',
      { type: 'PLAY_TURN', cardIds: ['p1-a', 'p1-b'], discardCardId: 'p1-c' },
      rng,
    ).state;
    state = classicArtGame.applyAction(
      state,
      'p2',
      { type: 'PLAY_TURN', cardIds: ['p2-a', 'p2-b'], discardCardId: 'p2-c' },
      rng,
    ).state;

    expect(state.phase).toBe('GAME_OVER');
    expect(state.players[0]!.prestige).toBe(5 + 6 + 5 + 5 + 9);
    // p2 has five 4s -> 0 qualified Prestige!
    expect(state.players[1]!.prestige).toBe(0);
    expect(state.players[1]!.rawPrestige).toBe(20);
    const scores = classicArtGame.getScores(state);
    expect(scores[0]!.playerId).toBe('p1');
    expect(scores[0]!.score).toBe(30);
    expect(scores[1]!.score).toBe(0);
  });

  it('completes full official and quick games across 2p, 3p, 4p, and 5p cleanly', () => {
    for (const [count, opts] of [
      [2, { mode: 'official' as const }],
      [3, { mode: 'official' as const }],
      [4, { mode: 'official' as const }],
      [5, { mode: 'official' as const }],
      [2, { mode: 'quick' as const }],
    ] as const) {
      const done = playToFinish(count, opts, 800 + count);
      expect(done.phase).toBe('GAME_OVER');
      const scores = classicArtGame.getScores(done);
      expect(scores).toHaveLength(count);
      expect(scores[0]!.rank).toBe(1);
      if (opts.mode === 'quick') {
        expect(done.seasonNumber).toBe(2);
      } else {
        const allFive = EXHIBITIONS.every((ex) =>
          done.players.some((p) => (p.categoryPrestige?.[ex.id] ?? 0) >= 5),
        );
        expect(allFive || done.seasonNumber >= 12).toBe(true);
      }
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
