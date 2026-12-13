import { describe, expect, it } from 'vitest';
import { SeededRNG, type PlayerSeat } from '@meepletable/engine';
import {
  buildSkullKingDeck,
  getLegalCardIds,
  resolveTrick,
  skullKingGame,
} from './rules.js';
import type { SkullCard } from './types.js';

function makeSeats(count: number): PlayerSeat[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Corsair ${i + 1}`,
    avatar: 'pirate',
    color: '#ef4444',
    isBot: i > 0,
    connected: true,
    seatIndex: i,
  }));
}

function playFullGame(playerCount: number, totalRounds: 5 | 10, seed: number) {
  const rng = new SeededRNG(seed);
  const seats = makeSeats(playerCount);
  let state = skullKingGame.setup(seats, { totalRounds }, rng);
  let steps = 0;

  while (!skullKingGame.isGameOver(state)) {
    const activeIds = skullKingGame.getActivePlayers(state);
    expect(activeIds.length).toBeGreaterThan(0);

    // Mask check for every player on every turn
    for (const seat of seats) {
      const view = skullKingGame.maskState(state, seat.id);
      for (const vp of view.players) {
        if (vp.id === seat.id) {
          expect(vp.hand).not.toBeNull();
          expect(vp.bid).toBe(state.players.find((p) => p.id === seat.id)!.bid);
        } else {
          expect(vp.hand).toBeNull();
          if (state.phase === 'BIDDING') {
            expect(vp.bid).toBeNull();
          }
        }
      }
    }

    const actorId = activeIds[0]!;
    const action = skullKingGame.botAction(state, actorId, rng);
    expect(action).not.toBeNull();
    const valid = skullKingGame.validateAction(state, actorId, action!);
    expect(valid.ok).toBe(true);
    state = skullKingGame.applyAction(state, actorId, action!, rng).state;
    steps += 1;
    expect(steps).toBeLessThan(1500);
  }

  return state;
}

describe('Skull King rules & invariants', () => {
  it('builds 70-card deck with 56 suit cards + 14 specials and sorts dealt hands', () => {
    const deck = buildSkullKingDeck();
    expect(deck.length).toBe(70);
    expect(deck.filter((c) => c.kind === 'number').length).toBe(56);
    expect(deck.filter((c) => c.kind === 'pirate').length).toBe(5);
    expect(deck.filter((c) => c.kind === 'mermaid').length).toBe(2);
    expect(deck.filter((c) => c.kind === 'escape').length).toBe(5);
    expect(deck.filter((c) => c.kind === 'skull_king').length).toBe(1);
    expect(deck.filter((c) => c.kind === 'tigress').length).toBe(1);

    const rng = new SeededRNG(42);
    const state = skullKingGame.setup(makeSeats(4), { totalRounds: 10 }, rng);
    expect(state.roundNumber).toBe(1);
    expect(state.players.every((p) => p.hand.length === 1)).toBe(true);
    expect(state.lastTrick).toBeNull();
  });

  it('resolves rock-paper-scissors hierarchy, Tigress modes, Escapes, Trump & 14 bonuses', () => {
    const sk: SkullCard = { id: 'sk-king', kind: 'skull_king', label: 'Skull King' };
    const p1: SkullCard = { id: 'sk-pirate-1', kind: 'pirate', label: "Rosie D'Laney" };
    const m1: SkullCard = { id: 'sk-mermaid-1', kind: 'mermaid', label: 'Sirena' };
    const tigress: SkullCard = { id: 'sk-tigress', kind: 'tigress', label: 'Tigress' };
    const esc: SkullCard = { id: 'sk-escape-1', kind: 'escape', label: 'Escape' };
    const blk14: SkullCard = {
      id: 'sk-jolly_roger-14',
      kind: 'number',
      suit: 'jolly_roger',
      value: 14,
      label: 'Jolly Roger 14',
    };
    const par14: SkullCard = {
      id: 'sk-parrot-14',
      kind: 'number',
      suit: 'parrot',
      value: 14,
      label: 'Parrot 14',
    };

    // Mermaid lures Skull King (+40) + Black 14 (+20)
    const r1 = resolveTrick(
      [
        { playerId: 'p1', card: blk14 },
        { playerId: 'p2', card: sk },
        { playerId: 'p3', card: m1 },
      ],
      'jolly_roger',
    );
    expect(r1.winnerId).toBe('p3');
    expect(r1.bonusPoints).toBe(60);

    // Skull King beats Pirate (+30) & Tigress as Pirate (+30) & Parrot 14 (+10)
    const r2 = resolveTrick(
      [
        { playerId: 'p1', card: p1 },
        { playerId: 'p2', card: tigress, tigressAs: 'pirate' },
        { playerId: 'p3', card: sk },
        { playerId: 'p4', card: par14 },
      ],
      'parrot',
    );
    expect(r2.winnerId).toBe('p3');
    expect(r2.bonusPoints).toBe(70);

    // Tigress played as Pirate beats Mermaid (+20); Tigress played as Escape loses to numbered card
    const r3 = resolveTrick(
      [
        { playerId: 'p1', card: m1 },
        { playerId: 'p2', card: tigress, tigressAs: 'pirate' },
      ],
      null,
    );
    expect(r3.winnerId).toBe('p2');
    expect(r3.bonusPoints).toBe(20);

    const r4 = resolveTrick(
      [
        { playerId: 'p1', card: tigress, tigressAs: 'escape' },
        { playerId: 'p2', card: par14 },
      ],
      null,
    );
    expect(r4.winnerId).toBe('p2');
    expect(r4.bonusPoints).toBe(10);

    // All-escape: first played wins
    const r5 = resolveTrick(
      [
        { playerId: 'p2', card: esc },
        { playerId: 'p3', card: tigress, tigressAs: 'escape' },
      ],
      null,
    );
    expect(r5.winnerId).toBe('p2');
  });

  it('enforces led-suit legality, starter-only NEXT_ROUND, and 8-player round 10 capped 0-bid scoring', () => {
    const hand: SkullCard[] = [
      { id: 'sk-parrot-5', kind: 'number', suit: 'parrot', value: 5, label: 'Parrot 5' },
      { id: 'sk-jolly_roger-11', kind: 'number', suit: 'jolly_roger', value: 11, label: 'Jolly Roger 11' },
      { id: 'sk-escape-1', kind: 'escape', label: 'Escape' },
      { id: 'sk-pirate-1', kind: 'pirate', label: "Rosie D'Laney" },
    ];
    // Must follow parrot or play special (jolly_roger is excluded while holding parrot)
    const legal = getLegalCardIds(hand, 'parrot', false);
    expect(legal).toEqual(['sk-parrot-5', 'sk-escape-1', 'sk-pirate-1']);
    // If led suit locked to none by a character card, everything is legal
    expect(getLegalCardIds(hand, null, true).length).toBe(4);

    // Round Summary validation: only roundStarterIndex can press NEXT_ROUND
    const rng = new SeededRNG(17);
    let state = skullKingGame.setup(makeSeats(3), { totalRounds: 5 }, rng);
    state = skullKingGame.applyAction(state, 'p1', { type: 'SUBMIT_BID', bid: 0 }, rng).state;
    state = skullKingGame.applyAction(state, 'p2', { type: 'SUBMIT_BID', bid: 0 }, rng).state;
    state = skullKingGame.applyAction(state, 'p3', { type: 'SUBMIT_BID', bid: 0 }, rng).state;
    expect(state.phase).toBe('TRICK_PLAY');

    for (let i = 0; i < 3; i++) {
      const actor = skullKingGame.getActivePlayers(state)[0]!;
      const act = skullKingGame.botAction(state, actor, rng)!;
      state = skullKingGame.applyAction(state, actor, act, rng).state;
    }
    expect(state.phase).toBe('ROUND_SUMMARY');
    expect(state.lastTrick?.length).toBe(3);
    expect(skullKingGame.validateAction(state, 'p2', { type: 'NEXT_ROUND' }).ok).toBe(false);
    expect(skullKingGame.validateAction(state, 'p1', { type: 'NEXT_ROUND' }).ok).toBe(true);

    // 8-player Round 10 zero-bid scoring: 70 / 8 = 8 dealt cards -> +-80 pts, not +-100
    const state8 = playFullGame(8, 10, 99);
    expect(state8.roundNumber).toBe(10);
    for (const p of state8.players) {
      const r10 = p.history[9]!;
      if (r10.bid === 0) {
        expect(Math.abs(r10.basePoints)).toBe(80);
      }
    }
  });

  it('completes full 2p (5r), 4p (10r), and 8p (10r) games deterministically', () => {
    const s2 = playFullGame(2, 5, 101);
    const s4 = playFullGame(4, 10, 202);
    const s8 = playFullGame(8, 10, 303);

    expect(s2.players.every((p) => p.history.length === 5)).toBe(true);
    expect(s4.players.every((p) => p.history.length === 10)).toBe(true);
    expect(s8.players.every((p) => p.history.length === 10)).toBe(true);
    expect(skullKingGame.getScores(s8).length).toBe(8);
  });
});
