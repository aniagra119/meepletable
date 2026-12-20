import { describe, expect, it } from 'vitest';
import { GameRunner, SeededRNG, type PlayerSeat } from '@meepletable/engine';
import { DIXIT_DECK, dixitGame } from './index.js';

function makeSeats(count: number): PlayerSeat[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Dreamer ${i + 1}`,
    avatar: '🌙',
    color: '#a855f7',
    isBot: i > 0,
    connected: true,
    seatIndex: i,
  }));
}

function playFullGame(playerCount: number, targetScore: number, seed: number) {
  const rng = new SeededRNG(seed);
  const seats = makeSeats(playerCount);
  let state = dixitGame.setup(seats, { targetScore }, rng);
  let steps = 0;

  while (!dixitGame.isGameOver(state)) {
    const activeIds = dixitGame.getActivePlayers(state);
    expect(activeIds.length).toBeGreaterThan(0);

    // Mask check on every tick
    for (const seat of seats) {
      const view = dixitGame.maskState(state, seat.id);
      for (const vp of view.players) {
        if (vp.id === seat.id) expect(vp.hand).not.toBeNull();
        else expect(vp.hand).toBeNull();
      }
      if (state.phase === 'VOTE') {
        expect(view.pool.every((e) => e.ownerId === null)).toBe(true);
        expect(view.pool.every((e) => e.voterIds.length === 0)).toBe(true);
      }
    }

    const actorId = activeIds[0]!;
    const action = dixitGame.botAction(state, actorId, rng);
    expect(action).not.toBeNull();
    expect(dixitGame.validateAction(state, actorId, action!).ok).toBe(true);
    state = dixitGame.applyAction(state, actorId, action!, rng).state;
    steps += 1;
    expect(steps).toBeLessThan(2000);
  }

  return state;
}

describe('Dixit rules & invariants', () => {
  it('has 84 unique cards with real visual tags and 3 custom poetic clues each', () => {
    expect(DIXIT_DECK).toHaveLength(84);
    expect(new Set(DIXIT_DECK.map((c) => c.id)).size).toBe(84);
    expect(new Set(DIXIT_DECK.map((c) => c.title)).size).toBe(84);
    for (const card of DIXIT_DECK) {
      expect(card.tags?.length ?? 0, `${card.id} tags`).toBeGreaterThanOrEqual(5);
      expect(card.clues?.length ?? 0, `${card.id} clues`).toBe(3);
    }
  });

  it('uses 84 cards, 7-card/2-decoy 3p rules, hides VOTE owners, and rejects self-votes', () => {
    expect(DIXIT_DECK).toHaveLength(84);

    const runner = new GameRunner(dixitGame);
    let snap = runner.init(makeSeats(3), { targetScore: 30 }, 101);
    expect(snap.state.players[0]!.hand).toHaveLength(7);

    const stCard = snap.state.players[0]!.hand[0]!.id;
    const r1 = runner.dispatch(
      snap,
      'p1',
      { type: 'SUBMIT_STORYTELLER_CLUE', cardId: stCard, clue: 'Beneath glass rain' },
      true,
    );
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    snap = r1.snapshot;

    const r2 = runner.dispatch(
      snap,
      'p2',
      { type: 'SUBMIT_DECOYS', cardIds: snap.state.players[1]!.hand.slice(0, 2).map((c) => c.id) },
      true,
    );
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    snap = r2.snapshot;

    const r3 = runner.dispatch(
      snap,
      'p3',
      { type: 'SUBMIT_DECOYS', cardIds: snap.state.players[2]!.hand.slice(0, 2).map((c) => c.id) },
      true,
    );
    expect(r3.ok).toBe(true);
    if (!r3.ok) return;
    snap = r3.snapshot;

    expect(snap.state.phase).toBe('VOTE');
    expect(snap.state.pool).toHaveLength(5);

    const p2View = runner.maskForViewer(snap, 'p2');
    expect(p2View.pool.every((e) => e.ownerId === null)).toBe(true);
    expect(p2View.pool.filter((e) => e.isYours)).toHaveLength(2);
    expect(p2View.myVotedSlot).toBeNull();

    // Reject self-vote and Storyteller vote
    const p2OwnSlot = snap.state.pool.find((e) => e.ownerId === 'p2')!.slotIndex;
    expect(dixitGame.validateAction(snap.state, 'p2', { type: 'SUBMIT_VOTE', slotIndex: p2OwnSlot }).ok).toBe(false);
    expect(dixitGame.validateAction(snap.state, 'p1', { type: 'SUBMIT_VOTE', slotIndex: 0 }).ok).toBe(false);

    // Partial guess scoring: p2 finds Storyteller p1 (+3 each), p3 falls for p2's decoy (+1 decoy bonus to p2)
    const stSlot = snap.state.pool.find((e) => e.ownerId === 'p1')!.slotIndex;
    const rng = new SeededRNG(9);
    let next = dixitGame.applyAction(snap.state, 'p2', { type: 'SUBMIT_VOTE', slotIndex: stSlot }, rng).state;
    expect(dixitGame.maskState(next, 'p2').myVotedSlot).toBe(stSlot);
    expect(dixitGame.maskState(next, 'p3').myVotedSlot).toBeNull();

    next = dixitGame.applyAction(next, 'p3', { type: 'SUBMIT_VOTE', slotIndex: p2OwnSlot }, rng).state;
    expect(next.phase).toBe('ROUND_REVEAL');
    expect(next.players[0]!.score).toBe(3); // Storyteller +3
    expect(next.players[1]!.score).toBe(4); // Guessed right +3 + 1 decoy bonus!
    expect(next.players[2]!.score).toBe(0);
    expect(next.players[1]!.lastBreakdown?.decoyBonus).toBe(1);
  });

  it('scores 0 to Storyteller and +2 to others when ALL players guess right', () => {
    const runner = new GameRunner(dixitGame);
    let snap = runner.init(makeSeats(4), { targetScore: 30 }, 7);
    expect(snap.state.players[0]!.hand).toHaveLength(6); // 4p -> 6 cards

    const clueRes = runner.dispatch(
      snap,
      'p1',
      { type: 'SUBMIT_STORYTELLER_CLUE', cardId: snap.state.players[0]!.hand[0]!.id, clue: 'Too easy' },
      true,
    );
    expect(clueRes.ok).toBe(true);
    if (clueRes.ok) snap = clueRes.snapshot;
    for (const id of ['p2', 'p3', 'p4']) {
      const p = snap.state.players.find((x) => x.id === id)!;
      const res = runner.dispatch(snap, id, { type: 'SUBMIT_DECOYS', cardIds: [p.hand[0]!.id] }, true);
      expect(res.ok).toBe(true);
      if (res.ok) snap = res.snapshot;
    }

    const stSlot = snap.state.pool.find((e) => e.ownerId === 'p1')!.slotIndex;
    for (const id of ['p2', 'p3', 'p4']) {
      const res = runner.dispatch(snap, id, { type: 'SUBMIT_VOTE', slotIndex: stSlot }, true);
      if (res.ok) snap = res.snapshot;
    }
    expect(snap.state.players[0]!.score).toBe(0);
    expect(snap.state.players[1]!.score).toBe(2);
    expect(snap.state.players[2]!.score).toBe(2);
    expect(snap.state.players[3]!.score).toBe(2);
  });

  it('completes full 3p (20), 5p (30), and 8p (30) matches deterministically to target score', () => {
    const s3 = playFullGame(3, 20, 101);
    const s5 = playFullGame(5, 30, 202);
    const s8 = playFullGame(8, 30, 303);

    expect(dixitGame.isGameOver(s3)).toBe(true);
    expect(Math.max(...s3.players.map((p) => p.score))).toBeGreaterThanOrEqual(20);
    expect(dixitGame.isGameOver(s5)).toBe(true);
    expect(Math.max(...s5.players.map((p) => p.score))).toBeGreaterThanOrEqual(30);
    expect(dixitGame.isGameOver(s8)).toBe(true);
    expect(Math.max(...s8.players.map((p) => p.score))).toBeGreaterThanOrEqual(30);
    expect(dixitGame.getScores(s8)).toHaveLength(8);
  });

  it('awards uncapped decoy bonuses (+4) in 6p base 1-vote rules', () => {
    const runner = new GameRunner(dixitGame);
    let snap = runner.init(makeSeats(6), { targetScore: 30 }, 313);
    const stCard = snap.state.players[0]!.hand[0]!.id;
    let res = runner.dispatch(snap, 'p1', { type: 'SUBMIT_STORYTELLER_CLUE', cardId: stCard, clue: 'Midnight harbor' }, true);
    if (!res.ok) throw new Error(res.error);
    snap = res.snapshot;

    for (const id of ['p2', 'p3', 'p4', 'p5', 'p6']) {
      const p = snap.state.players.find((x) => x.id === id)!;
      res = runner.dispatch(snap, id, { type: 'SUBMIT_DECOYS', cardIds: [p.hand[0]!.id] }, true);
      if (!res.ok) throw new Error(res.error);
      snap = res.snapshot;
    }

    // All 4 non-p2 voters vote for p2's decoy, p2 guesses Storyteller (3 + 4 = 7 pts, uncapped!)
    const p2Slot = snap.state.pool.find((e) => e.ownerId === 'p2')!.slotIndex;
    const stSlot = snap.state.pool.find((e) => e.ownerId === 'p1')!.slotIndex;
    for (const id of ['p3', 'p4', 'p5', 'p6']) {
      res = runner.dispatch(snap, id, { type: 'SUBMIT_VOTE', slotIndex: p2Slot }, true);
      if (!res.ok) throw new Error(res.error);
      snap = res.snapshot;
    }
    res = runner.dispatch(snap, 'p2', { type: 'SUBMIT_VOTE', slotIndex: stSlot }, true);
    if (!res.ok) throw new Error(res.error);
    snap = res.snapshot;

    expect(snap.state.players[1]!.lastBreakdown?.base).toBe(3);
    expect(snap.state.players[1]!.lastBreakdown?.decoyBonus).toBe(4);
    expect(snap.state.players[1]!.score).toBe(7);
    expect(snap.state.phase).toBe('ROUND_REVEAL');
  });

  it('awards +2 plus decoy bonuses when NOBODY guesses the Storyteller card', () => {
    const runner = new GameRunner(dixitGame);
    let snap = runner.init(makeSeats(4), { targetScore: 30 }, 404);
    let res = runner.dispatch(
      snap,
      'p1',
      { type: 'SUBMIT_STORYTELLER_CLUE', cardId: snap.state.players[0]!.hand[0]!.id, clue: 'Cryptic whisper' },
      true,
    );
    if (!res.ok) throw new Error(res.error);
    snap = res.snapshot;

    for (const id of ['p2', 'p3', 'p4']) {
      const p = snap.state.players.find((x) => x.id === id)!;
      res = runner.dispatch(snap, id, { type: 'SUBMIT_DECOYS', cardIds: [p.hand[0]!.id] }, true);
      if (!res.ok) throw new Error(res.error);
      snap = res.snapshot;
    }

    const p2Slot = snap.state.pool.find((e) => e.ownerId === 'p2')!.slotIndex;
    const p3Slot = snap.state.pool.find((e) => e.ownerId === 'p3')!.slotIndex;

    // p3 & p4 vote for p2's decoy (+2 decoy), p2 votes for p3's decoy (+1 decoy); nobody guesses p1
    res = runner.dispatch(snap, 'p2', { type: 'SUBMIT_VOTE', slotIndex: p3Slot }, true);
    if (!res.ok) throw new Error(res.error);
    snap = res.snapshot;
    res = runner.dispatch(snap, 'p3', { type: 'SUBMIT_VOTE', slotIndex: p2Slot }, true);
    if (!res.ok) throw new Error(res.error);
    snap = res.snapshot;
    res = runner.dispatch(snap, 'p4', { type: 'SUBMIT_VOTE', slotIndex: p2Slot }, true);
    if (!res.ok) throw new Error(res.error);
    snap = res.snapshot;

    expect(snap.state.players[0]!.score).toBe(0);
    expect(snap.state.players[1]!.lastBreakdown).toMatchObject({ base: 2, decoyBonus: 2 });
    expect(snap.state.players[1]!.score).toBe(4);
    expect(snap.state.players[2]!.lastBreakdown).toMatchObject({ base: 2, decoyBonus: 1 });
    expect(snap.state.players[2]!.score).toBe(3);
    expect(snap.state.players[3]!.lastBreakdown).toMatchObject({ base: 2, decoyBonus: 0 });
    expect(snap.state.players[3]!.score).toBe(2);
    expect(snap.state.roundSummary).toContain('Nobody guessed');
  });

  it('reshuffles discard pile into deck on refill instead of ending game early', () => {
    const runner = new GameRunner(dixitGame);
    let snap = runner.init(makeSeats(6), { targetScore: 30 }, 515);
    let res = runner.dispatch(
      snap,
      'p1',
      { type: 'SUBMIT_STORYTELLER_CLUE', cardId: snap.state.players[0]!.hand[0]!.id, clue: 'Glass compass' },
      true,
    );
    if (!res.ok) throw new Error(res.error);
    snap = res.snapshot;

    for (const id of ['p2', 'p3', 'p4', 'p5', 'p6']) {
      const p = snap.state.players.find((x) => x.id === id)!;
      res = runner.dispatch(snap, id, { type: 'SUBMIT_DECOYS', cardIds: [p.hand[0]!.id] }, true);
      if (!res.ok) throw new Error(res.error);
      snap = res.snapshot;
    }

    // Move most of the deck to discard, leaving only 2 cards (< 6 needed)
    const remainingDeck = snap.state.deck.slice(0, 2);
    const movedToDiscard = snap.state.deck.slice(2);
    snap = {
      ...snap,
      state: { ...snap.state, deck: remainingDeck, discard: movedToDiscard },
    };

    const stSlot = snap.state.pool.find((e) => e.ownerId === 'p1')!.slotIndex;
    for (const id of ['p2', 'p3', 'p4', 'p5', 'p6']) {
      res = runner.dispatch(snap, id, { type: 'SUBMIT_VOTE', slotIndex: stSlot }, true);
      if (!res.ok) throw new Error(res.error);
      snap = res.snapshot;
    }

    // Must stay in ROUND_REVEAL (not GAME_OVER) since nobody hit 30 pts
    expect(snap.state.phase).toBe('ROUND_REVEAL');

    res = runner.dispatch(snap, 'p1', { type: 'NEXT_ROUND' }, true);
    if (!res.ok) throw new Error(res.error);
    snap = res.snapshot;

    expect(snap.state.phase).toBe('STORYTELLER_CLUE');
    expect(snap.state.roundNumber).toBe(2);
    expect(snap.state.players.every((p) => p.hand.length === 6)).toBe(true);
    const totalCards =
      snap.state.deck.length +
      snap.state.discard.length +
      snap.state.players.reduce((sum, p) => sum + p.hand.length, 0);
    expect(totalCards).toBe(84);
  });
});
