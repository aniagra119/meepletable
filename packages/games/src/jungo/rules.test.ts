import { describe, expect, it } from 'vitest';
import { GameRunner, SeededRNG, type PlayerSeat } from '@meepletable/engine';
import { buildJungoDeck, canBeatTable, handSizeForPlayers, jungoGame } from './rules.js';
import type { JungoState } from './types.js';

function makeSeats(count: number): PlayerSeat[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Explorer ${i + 1}`,
    avatar: '🦜',
    color: '#10b981',
    isBot: i > 0,
    connected: true,
    seatIndex: i,
  }));
}

function playFullGame(playerCount: number, targetWins: number, seed: number) {
  const rng = new SeededRNG(seed);
  const seats = makeSeats(playerCount);
  let state = jungoGame.setup(seats, { targetWins }, rng);
  let steps = 0;

  while (!jungoGame.isGameOver(state)) {
    const active = jungoGame.getActivePlayers(state);
    expect(active.length).toBe(1);
    const actorId = active[0]!;

    // Verify per-seat hidden-info masking at every single step
    for (const seat of seats) {
      const view = jungoGame.maskState(state, seat.id);
      for (const vp of view.players) {
        if (vp.id === seat.id) {
          expect(vp.hand).not.toBeNull();
        } else {
          expect(vp.hand).toBeNull();
        }
      }
      if (seat.id === actorId) {
        expect(view.drawnCard).toEqual(state.drawnCard);
      } else {
        expect(view.drawnCard).toBeNull();
      }
    }

    const action = jungoGame.botAction(state, actorId, rng);
    expect(action).not.toBeNull();
    const check = jungoGame.validateAction(state, actorId, action!);
    expect(check.ok).toBe(true);
    state = jungoGame.applyAction(state, actorId, action!, rng).state;
    steps += 1;
    expect(steps).toBeLessThan(2000);
  }

  return state;
}

describe('Jungo rules & invariants', () => {
  it('builds 72-card deck (64 singles + 8 duals) and deals proper opening hand sizes', () => {
    const deck = buildJungoDeck();
    expect(deck).toHaveLength(72);
    expect(deck.filter((c) => c.values.length === 1)).toHaveLength(64);
    expect(deck.filter((c) => c.values.length === 2)).toHaveLength(8);
    expect(handSizeForPlayers(2)).toBe(10);
    expect(handSizeForPlayers(3)).toBe(10);
    expect(handSizeForPlayers(4)).toBe(8);
    expect(handSizeForPlayers(5)).toBe(8);

    const runner = new GameRunner(jungoGame);
    const snap = runner.init(makeSeats(5), { targetWins: 2 }, 17);
    expect(snap.state.players.every((p) => p.hand.length === 8)).toBe(true);
    expect(snap.state.lastEvent).toBeNull();
  });

  it('rejects DRAW_CARD on empty table and validates adjacent dual combos + Resolve Beaten + JUNGO', () => {
    const rng = new SeededRNG(9);
    const state: JungoState = {
      players: [
        {
          id: 'p1',
          name: 'Ava',
          avatar: '🦜',
          color: '#10b981',
          roundWins: 0,
          hand: [
            { id: 'c1', values: [3] },
            { id: 'c2', values: [3, 4] },
            { id: 'c3', values: [4] },
            { id: 'c4', values: [7] },
          ],
        },
        {
          id: 'p2',
          name: 'Ben',
          avatar: '🐯',
          color: '#f59e0b',
          roundWins: 0,
          hand: [
            { id: 'c5', values: [6] },
            { id: 'c6', values: [5, 6] },
            { id: 'c7', values: [1] },
          ],
        },
      ],
      turnIndex: 0,
      roundNumber: 1,
      phase: 'TURN',
      deck: [{ id: 'd1', values: [5, 6] }, { id: 'd2', values: [8] }],
      discard: [],
      table: null,
      pendingBeaten: null,
      drawnCard: null,
      roundWinnerId: null,
      targetWins: 2,
      lastEvent: null,
    };

    // Cannot draw when table is clear
    expect(jungoGame.validateAction(state, 'p1', { type: 'DRAW_CARD' }).ok).toBe(false);

    // Non-matching range [0..2] rejected; adjacent matching dual [1..2] as 4s accepted
    expect(
      jungoGame.validateAction(state, 'p1', {
        type: 'PLAY_COMBO',
        startIndex: 0,
        endIndex: 2,
        declaredValue: 4,
      }).ok,
    ).toBe(false);

    const lead = jungoGame.applyAction(
      state,
      'p1',
      { type: 'PLAY_COMBO', startIndex: 1, endIndex: 2, declaredValue: 4 },
      rng,
    ).state;
    expect(lead.table?.cards.length).toBe(2);
    expect(lead.table?.declaredValue).toBe(4);
    expect(lead.turnIndex).toBe(1);

    // p2 beats 2x 4 with 2x 6 ([0..1]) -> enters RESOLVE_BEATEN
    expect(canBeatTable(2, 6, lead.table)).toBe(true);
    const beat = jungoGame.applyAction(
      lead,
      'p2',
      { type: 'PLAY_COMBO', startIndex: 0, endIndex: 1, declaredValue: 6 },
      rng,
    ).state;
    expect(beat.phase).toBe('RESOLVE_BEATEN');
    expect(beat.pendingBeaten?.length).toBe(2);

    // p2 takes beaten cards into hand sequentially
    const took = jungoGame.applyAction(
      beat,
      'p2',
      { type: 'TAKE_BEATEN', insertPositions: [0, 2] },
      rng,
    ).state;
    expect(took.phase).toBe('TURN');
    expect(took.players[1]!.hand.length).toBe(3); // 1 left + 2 taken
    expect(took.turnIndex).toBe(0); // back to p1

    // p1 draws (top card [5,6]) -> RESOLVE_DRAWN masked to p1 only
    const drawn = jungoGame.applyAction(took, 'p1', { type: 'DRAW_CARD' }, rng).state;
    expect(drawn.phase).toBe('RESOLVE_DRAWN');
    expect(jungoGame.maskState(drawn, 'p1').drawnCard?.id).toBe('d1');
    expect(jungoGame.maskState(drawn, 'p2').drawnCard).toBeNull();

    // p1 discards drawn -> returns to owner (p2), so table clears!
    const cleared = jungoGame.applyAction(drawn, 'p1', { type: 'DISCARD_DRAWN' }, rng).state;
    expect(cleared.table).toBeNull();
    expect(cleared.turnIndex).toBe(1);
    expect(cleared.lastEvent?.kind).toBe('clear');
  });

  it('completes full 2p (target 1), 3p (target 2), and 5p (target 2) matches cleanly', () => {
    const g2 = playFullGame(2, 1, 101);
    const g3 = playFullGame(3, 2, 202);
    const g5 = playFullGame(5, 2, 303);

    expect(g2.players.some((p) => p.roundWins >= 1)).toBe(true);
    expect(g3.players.some((p) => p.roundWins >= 2)).toBe(true);
    expect(g5.players.some((p) => p.roundWins >= 2)).toBe(true);
    expect(jungoGame.getScores(g5)).toHaveLength(5);
  });
});
