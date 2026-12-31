import { describe, expect, it } from 'vitest';
import { GameRunner, type PlayerSeat } from '@meepletable/engine';
import { buildVengeanceDeck, VENGEANCE_DECK_SIZE } from './data.js';
import { computeVengeanceRoundBreakdown, flip7VengeanceGame } from './rules.js';
import type { VengeanceCard } from './types.js';

function seats(n: number): PlayerSeat[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `p${i + 1}`,
    name: `P${i + 1}`,
    avatar: '🔥',
    color: '#f43f5e',
    isBot: false,
    connected: true,
  }));
}

describe('Flip 7: With a Vengeance rules & invariants', () => {
  it('builds the exact official 108-card deck (92 numbers, 6 red mods, 10 actions)', () => {
    const deck = buildVengeanceDeck();
    expect(deck).toHaveLength(VENGEANCE_DECK_SIZE);
    expect(deck.filter((c) => c.kind === 'number')).toHaveLength(92);
    expect(deck.filter((c) => c.kind === 'modifier')).toHaveLength(6);
    expect(deck.filter((c) => c.kind === 'action')).toHaveLength(10);
    expect(deck.filter((c) => c.kind === 'number' && c.special === 'unlucky_7')).toHaveLength(1);
    expect(deck.filter((c) => c.kind === 'number' && c.special === 'lucky_13')).toHaveLength(1);
  });

  it('enforces Zero curse (cannot stay & scores 0 unless Flip 7) and divides before subtracting', () => {
    const runner = new GameRunner(flip7VengeanceGame);
    const base = runner.init(seats(2), undefined, 1).state;
    const zero: Extract<VengeanceCard, { kind: 'number' }> = {
      id: 'z',
      kind: 'number',
      value: 0,
      label: '0',
      special: 'zero_curse',
    };
    const ten: Extract<VengeanceCard, { kind: 'number' }> = {
      id: 't10',
      kind: 'number',
      value: 10,
      label: '10',
    };
    // Holding 0 with < 7 numbers -> cannot STAY and scores 0
    expect(computeVengeanceRoundBreakdown({ status: 'stayed', numbers: [zero, ten], modifiers: [] }).roundTotal).toBe(0);
    const stayAttempt = runner.dispatch(
      {
        state: {
          ...base,
          phase: 'TURN',
          turnIndex: 0,
          pendingQueue: [],
          dealingQueue: [],
          deck: [ten],
          players: [
            { ...base.players[0]!, status: 'active', numbers: [zero, ten], modifiers: [] },
            base.players[1]!,
          ],
        },
        rngState: 1,
        undoStack: [],
        log: [],
        version: 0,
      },
      'p1',
      { type: 'STAY' },
      false,
    );
    expect(stayAttempt.ok).toBe(false);

    // ÷2 floors before flat penalties: floor(25 / 2) - 4 = 8
    const b = computeVengeanceRoundBreakdown({
      status: 'stayed',
      numbers: [
        { id: 'a', kind: 'number', value: 12, label: '12' },
        { id: 'b', kind: 'number', value: 13, label: '13' },
      ],
      modifiers: [
        { id: 'm1', kind: 'modifier', mod: 'div_2', label: '÷2', amount: 2 },
        { id: 'm2', kind: 'modifier', mod: 'minus_4', label: '-4', amount: 4 },
      ],
    });
    expect(b.roundTotal).toBe(8);
  });

  it('handles Unlucky 7 wipe without busting and Lucky 13 pair-safe (busts on 3rd 13)', () => {
    const runner = new GameRunner(flip7VengeanceGame);
    const base = runner.init(seats(2), undefined, 5).state;
    const u7: Extract<VengeanceCard, { kind: 'number' }> = {
      id: 'u7',
      kind: 'number',
      value: 7,
      label: 'Unlucky 7',
      special: 'unlucky_7',
    };
    const r7 = runner.dispatch(
      {
        state: {
          ...base,
          phase: 'TURN',
          turnIndex: 0,
          pendingQueue: [],
          dealingQueue: [],
          deck: [u7],
          players: [
            {
              ...base.players[0]!,
              status: 'active',
              numbers: [
                { id: 'n7', kind: 'number', value: 7, label: '7' },
                { id: 'n12', kind: 'number', value: 12, label: '12' },
              ],
              modifiers: [{ id: 'm', kind: 'modifier', mod: 'minus_6', label: '-6', amount: 6 }],
            },
            base.players[1]!,
          ],
        },
        rngState: 1,
        undoStack: [],
        log: [],
        version: 0,
      },
      'p1',
      { type: 'HIT' },
      false,
    );
    expect(r7.ok).toBe(true);
    if (!r7.ok) return;
    expect(r7.snapshot.state.players[0]!.status).toBe('active');
    expect(r7.snapshot.state.players[0]!.numbers).toEqual([u7]);
    expect(r7.snapshot.state.players[0]!.modifiers).toEqual([]);

    // Lucky 13 allows two 13s; a 3rd 13 busts
    const l13: Extract<VengeanceCard, { kind: 'number' }> = {
      id: 'l13',
      kind: 'number',
      value: 13,
      label: 'Lucky 13',
      special: 'lucky_13',
    };
    const r13 = runner.dispatch(
      {
        state: {
          ...base,
          phase: 'TURN',
          turnIndex: 0,
          pendingQueue: [],
          dealingQueue: [],
          deck: [l13],
          players: [
            {
              ...base.players[0]!,
              status: 'active',
              numbers: [{ id: 'n13-1', kind: 'number', value: 13, label: '13' }],
              modifiers: [],
            },
            base.players[1]!,
          ],
        },
        rngState: 1,
        undoStack: [],
        log: [],
        version: 0,
      },
      'p1',
      { type: 'HIT' },
      false,
    );
    expect(r13.ok).toBe(true);
    if (!r13.ok) return;
    expect(r13.snapshot.state.players[0]!.status).toBe('active');
    expect(r13.snapshot.state.players[0]!.numbers).toHaveLength(2);

    const r13Bust = runner.dispatch(
      {
        state: {
          ...r13.snapshot.state,
          turnIndex: 0,
          deck: [{ id: 'n13-3', kind: 'number', value: 13, label: '13' }],
        },
        rngState: 1,
        undoStack: [],
        log: [],
        version: 0,
      },
      'p1',
      { type: 'HIT' },
      false,
    );
    expect(r13Bust.ok).toBe(true);
    if (!r13Bust.ok) return;
    expect(r13Bust.snapshot.state.players[0]!.status).toBe('busted');
  });

  it('allows targeting stayed players with red modifiers and supports Swap double-bust', () => {
    const runner = new GameRunner(flip7VengeanceGame);
    const base = runner.init(seats(2), undefined, 13).state;
    const modRes = runner.dispatch(
      {
        state: {
          ...base,
          phase: 'RESOLVE_MODIFIER',
          turnIndex: 0,
          dealingQueue: [],
          pendingQueue: [
            {
              kind: 'modifier',
              ownerId: 'p1',
              card: { id: 'm10', kind: 'modifier', mod: 'minus_10', label: '-10', amount: 10 },
            },
          ],
          players: [
            { ...base.players[0]!, status: 'active', numbers: [{ id: 'a1', kind: 'number', value: 5, label: '5' }], modifiers: [] },
            { ...base.players[1]!, status: 'stayed', numbers: [{ id: 'b1', kind: 'number', value: 12, label: '12' }], modifiers: [] },
          ],
        },
        rngState: 1,
        undoStack: [],
        log: [],
        version: 0,
      },
      'p1',
      { type: 'ASSIGN_MODIFIER', targetPlayerId: 'p2' },
      false,
    );
    expect(modRes.ok).toBe(true);
    if (!modRes.ok) return;
    expect(modRes.snapshot.state.players[1]!.modifiers).toHaveLength(1);
    expect(modRes.snapshot.state.players[1]!.status).toBe('stayed');

    // Swap double-bust: p1 holds [5, 12], p2 holds [12, 5]; swapping p1's 12 <-> p2's 5 busts BOTH!
    const swapRes = runner.dispatch(
      {
        state: {
          ...base,
          phase: 'RESOLVE_ACTION',
          turnIndex: 0,
          dealingQueue: [],
          pendingQueue: [
            {
              kind: 'action',
              ownerId: 'p1',
              card: { id: 'sw1', kind: 'action', action: 'swap', label: 'Swap' },
            },
          ],
          players: [
            {
              ...base.players[0]!,
              status: 'active',
              numbers: [
                { id: 'a5', kind: 'number', value: 5, label: '5' },
                { id: 'a12', kind: 'number', value: 12, label: '12' },
              ],
              modifiers: [],
            },
            {
              ...base.players[1]!,
              status: 'stayed',
              numbers: [
                { id: 'b12', kind: 'number', value: 12, label: '12' },
                { id: 'b5', kind: 'number', value: 5, label: '5' },
              ],
              modifiers: [],
            },
          ],
        },
        rngState: 1,
        undoStack: [],
        log: [],
        version: 0,
      },
      'p1',
      { type: 'RESOLVE_ACTION', playerAId: 'p1', cardAId: 'a12', playerBId: 'p2', cardBId: 'b5' },
      false,
    );
    expect(swapRes.ok).toBe(true);
    if (!swapRes.ok) return;
    expect(swapRes.snapshot.state.players[0]!.status).toBe('busted');
    expect(swapRes.snapshot.state.players[1]!.status).toBe('busted');
  });

  it('plays tiebreaker round when leaders tie at >= targetScore, ends when sole leader emerges', () => {
    const runner = new GameRunner(flip7VengeanceGame);
    const base = runner.init(seats(2), { targetScore: 200 }, 23).state;
    const twelve: Extract<VengeanceCard, { kind: 'number' }> = {
      id: 'n12',
      kind: 'number',
      value: 12,
      label: '12',
    };
    const tiedRes = runner.dispatch(
      {
        state: {
          ...base,
          phase: 'TURN',
          turnIndex: 0,
          pendingQueue: [],
          dealingQueue: [],
          players: [
            { ...base.players[0]!, status: 'active', score: 188, numbers: [twelve], modifiers: [] },
            { ...base.players[1]!, status: 'stayed', score: 188, numbers: [twelve], modifiers: [] },
          ],
        },
        rngState: 1,
        undoStack: [],
        log: [],
        version: 0,
      },
      'p1',
      { type: 'STAY' },
      false,
    );
    expect(tiedRes.ok).toBe(true);
    if (!tiedRes.ok) return;
    expect(tiedRes.snapshot.state.phase).toBe('ROUND_SUMMARY');
    expect(tiedRes.snapshot.state.lastEvent).toContain('tiebreaker round');

    const soleRes = runner.dispatch(
      {
        state: {
          ...base,
          phase: 'TURN',
          turnIndex: 0,
          pendingQueue: [],
          dealingQueue: [],
          players: [
            { ...base.players[0]!, status: 'active', score: 190, numbers: [twelve], modifiers: [] },
            { ...base.players[1]!, status: 'stayed', score: 188, numbers: [twelve], modifiers: [] },
          ],
        },
        rngState: 1,
        undoStack: [],
        log: [],
        version: 0,
      },
      'p1',
      { type: 'STAY' },
      false,
    );
    expect(soleRes.ok).toBe(true);
    if (!soleRes.ok) return;
    expect(soleRes.snapshot.state.phase).toBe('GAME_OVER');
  });
});
