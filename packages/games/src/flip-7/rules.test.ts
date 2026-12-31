import { describe, expect, it } from 'vitest';
import { GameRunner, type PlayerSeat } from '@meepletable/engine';
import { buildFlip7Deck, FLIP7_DECK_SIZE } from './data.js';
import { computeFlip7RoundBreakdown, flip7Game } from './rules.js';
import type { Flip7Card } from './types.js';

function seats(n: number): PlayerSeat[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `p${i + 1}`,
    name: `P${i + 1}`,
    avatar: '🎲',
    color: '#38bdf8',
    isBot: false,
    connected: true,
  }));
}

describe('Flip 7 rules & invariants', () => {
  it('builds the exact official 94-card deck (79 numbers, 9 actions, 6 modifiers)', () => {
    const deck = buildFlip7Deck();
    expect(deck).toHaveLength(FLIP7_DECK_SIZE);
    expect(deck.filter((c) => c.kind === 'number')).toHaveLength(79);
    expect(deck.filter((c) => c.kind === 'action')).toHaveLength(9);
    expect(deck.filter((c) => c.kind === 'modifier')).toHaveLength(6);
  });

  it('multiplies only number cards with ×2 (not flat modifiers or +15 Flip 7 bonus)', () => {
    const nums = [1, 2, 3, 4, 5, 6, 7].map((v) => ({
      id: `n-${v}`,
      kind: 'number' as const,
      value: v,
      label: String(v),
    }));
    const mods = [
      { id: 'm1', kind: 'modifier' as const, mod: 'times_2' as const, label: '×2', amount: 2 },
      { id: 'm2', kind: 'modifier' as const, mod: 'plus_10' as const, label: '+10', amount: 10 },
    ];
    const b = computeFlip7RoundBreakdown({ status: 'stayed', numbers: nums, modifiers: mods });
    // sum(1..7) = 28 -> * 2 = 56 -> + 10 + 15 = 81
    expect(b.roundTotal).toBe(81);
    expect(b.flipped7).toBe(true);
  });

  it('saves duplicate draw with Second Chance and discards both cards', () => {
    const runner = new GameRunner(flip7Game);
    const base = runner.init(seats(2), undefined, 7).state;
    const scCard: Extract<Flip7Card, { kind: 'action' }> = {
      id: 'sc-test',
      kind: 'action',
      action: 'second_chance',
      label: 'Second Chance',
    };
    const five: Extract<Flip7Card, { kind: 'number' }> = {
      id: 'n5-a',
      kind: 'number',
      value: 5,
      label: '5',
    };
    const fiveDup: Extract<Flip7Card, { kind: 'number' }> = {
      id: 'n5-b',
      kind: 'number',
      value: 5,
      label: '5',
    };
    const res = runner.dispatch(
      {
        state: {
          ...base,
          phase: 'TURN',
          turnIndex: 0,
          pendingActions: [],
          dealingQueue: [],
          deck: [fiveDup, five],
          players: [
            { ...base.players[0]!, status: 'active', numbers: [five], modifiers: [], hasSecondChance: true, secondChanceCard: scCard },
            { ...base.players[1]!, status: 'active', numbers: [], modifiers: [], hasSecondChance: false, secondChanceCard: null },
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
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.snapshot.state.players[0]!.status).toBe('active');
    expect(res.snapshot.state.players[0]!.hasSecondChance).toBe(false);
    expect(res.snapshot.state.players[0]!.numbers).toHaveLength(1);
  });

  it('triggers Flip 7 (+15) immediately on 7 unique numbers and enforces round-starter NEXT_ROUND', () => {
    const runner = new GameRunner(flip7Game);
    const base = runner.init(seats(2), { targetScore: 200 }, 9).state;
    const sixNums = [1, 2, 3, 4, 5, 6].map((v) => ({
      id: `n-${v}`,
      kind: 'number' as const,
      value: v,
      label: String(v),
    }));
    const seven: Extract<Flip7Card, { kind: 'number' }> = {
      id: 'n-7',
      kind: 'number',
      value: 7,
      label: '7',
    };
    const res = runner.dispatch(
      {
        state: {
          ...base,
          dealerIndex: 0,
          phase: 'TURN',
          turnIndex: 0,
          pendingActions: [],
          dealingQueue: [],
          deck: [seven],
          players: [
            { ...base.players[0]!, status: 'active', numbers: sixNums, modifiers: [], hasSecondChance: false, secondChanceCard: null },
            { ...base.players[1]!, status: 'active', numbers: [], modifiers: [], hasSecondChance: false, secondChanceCard: null },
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
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.snapshot.state.phase).toBe('ROUND_SUMMARY');
    expect(res.snapshot.state.players[0]!.lastRoundScore).toBe(43); // 28 + 15
    // Only round starter (nextIndex(dealerIndex=0) -> p2) can deal NEXT_ROUND
    expect(runner.dispatch(res.snapshot, 'p1', { type: 'NEXT_ROUND' }, false).ok).toBe(false);
    expect(runner.dispatch(res.snapshot, 'p2', { type: 'NEXT_ROUND' }, false).ok).toBe(true);
  });

  it('handles Freeze forcing stay and Flip Three stopping immediately on bust', () => {
    const runner = new GameRunner(flip7Game);
    const base = runner.init(seats(2), undefined, 11).state;
    const freezeCard: Extract<Flip7Card, { kind: 'action' }> = {
      id: 'fr-1',
      kind: 'action',
      action: 'freeze',
      label: 'Freeze',
    };
    const frozen = runner.dispatch(
      {
        state: {
          ...base,
          phase: 'RESOLVE_ACTION',
          turnIndex: 0,
          pendingActions: [{ ownerId: 'p1', card: freezeCard }],
          dealingQueue: [],
          players: [
            { ...base.players[0]!, status: 'active', numbers: [], modifiers: [] },
            { ...base.players[1]!, status: 'active', numbers: [{ id: 'n9', kind: 'number', value: 9, label: '9' }], modifiers: [] },
          ],
        },
        rngState: 1,
        undoStack: [],
        log: [],
        version: 0,
      },
      'p1',
      { type: 'RESOLVE_ACTION', targetPlayerId: 'p2' },
      false,
    );
    expect(frozen.ok).toBe(true);
    if (!frozen.ok) return;
    expect(frozen.snapshot.state.players[1]!.status).toBe('stayed');

    const flip3Card: Extract<Flip7Card, { kind: 'action' }> = {
      id: 'f3-1',
      kind: 'action',
      action: 'flip_three',
      label: 'Flip Three',
    };
    const f3 = runner.dispatch(
      {
        state: {
          ...base,
          phase: 'RESOLVE_ACTION',
          turnIndex: 0,
          pendingActions: [{ ownerId: 'p1', card: flip3Card }],
          dealingQueue: [],
          deck: [
            { id: 'c1', kind: 'number', value: 8, label: '8' },
            { id: 'c2', kind: 'number', value: 8, label: '8' },
            { id: 'c3', kind: 'number', value: 12, label: '12' },
          ],
          players: [
            { ...base.players[0]!, status: 'active', numbers: [], modifiers: [] },
            { ...base.players[1]!, status: 'active', numbers: [], modifiers: [] },
          ],
        },
        rngState: 1,
        undoStack: [],
        log: [],
        version: 0,
      },
      'p1',
      { type: 'RESOLVE_ACTION', targetPlayerId: 'p2' },
      false,
    );
    expect(f3.ok).toBe(true);
    if (!f3.ok) return;
    expect(f3.snapshot.state.players[1]!.status).toBe('busted');
    // Third card (12) must remain untouched in deck
    expect(f3.snapshot.state.deck).toHaveLength(1);
  });

  it('plays tiebreaker round when leaders tie at >= targetScore, ends when sole leader emerges', () => {
    const runner = new GameRunner(flip7Game);
    const base = runner.init(seats(2), { targetScore: 200 }, 21).state;
    const ten: Extract<Flip7Card, { kind: 'number' }> = {
      id: 'n10',
      kind: 'number',
      value: 10,
      label: '10',
    };
    const tiedRes = runner.dispatch(
      {
        state: {
          ...base,
          phase: 'TURN',
          turnIndex: 0,
          pendingActions: [],
          dealingQueue: [],
          players: [
            { ...base.players[0]!, status: 'active', score: 190, numbers: [ten], modifiers: [] },
            { ...base.players[1]!, status: 'stayed', score: 190, numbers: [ten], modifiers: [] },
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

    const soleLeaderRes = runner.dispatch(
      {
        state: {
          ...base,
          phase: 'TURN',
          turnIndex: 0,
          pendingActions: [],
          dealingQueue: [],
          players: [
            { ...base.players[0]!, status: 'active', score: 195, numbers: [ten], modifiers: [] },
            { ...base.players[1]!, status: 'stayed', score: 190, numbers: [ten], modifiers: [] },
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
    expect(soleLeaderRes.ok).toBe(true);
    if (!soleLeaderRes.ok) return;
    expect(soleLeaderRes.snapshot.state.phase).toBe('GAME_OVER');
  });

  it('auto-equips deferred Second Chance if owner consumed their first shield mid-Flip Three', () => {
    const runner = new GameRunner(flip7Game);
    const base = runner.init(seats(2), undefined, 22).state;
    const sc1: Extract<Flip7Card, { kind: 'action' }> = {
      id: 'sc-1',
      kind: 'action',
      action: 'second_chance',
      label: 'Second Chance',
    };
    const sc2: Extract<Flip7Card, { kind: 'action' }> = {
      id: 'sc-2',
      kind: 'action',
      action: 'second_chance',
      label: 'Second Chance',
    };
    const f3: Extract<Flip7Card, { kind: 'action' }> = {
      id: 'f3-sc',
      kind: 'action',
      action: 'flip_three',
      label: 'Flip Three',
    };
    const res = runner.dispatch(
      {
        state: {
          ...base,
          phase: 'RESOLVE_ACTION',
          turnIndex: 0,
          dealingQueue: [],
          pendingActions: [{ ownerId: 'p1', card: f3 }],
          deck: [
            sc2, // 1st flip: p2 already has sc1, so sc2 is deferred
            { id: 'c4a', kind: 'number', value: 4, label: '4' }, // 2nd flip: dup 4 consumes sc1
            { id: 'c9', kind: 'number', value: 9, label: '9' }, // 3rd flip: normal card
          ],
          players: [
            { ...base.players[0]!, status: 'active', numbers: [], modifiers: [], hasSecondChance: false, secondChanceCard: null },
            {
              ...base.players[1]!,
              status: 'active',
              numbers: [{ id: 'c4b', kind: 'number', value: 4, label: '4' }],
              modifiers: [],
              hasSecondChance: true,
              secondChanceCard: sc1,
            },
          ],
        },
        rngState: 1,
        undoStack: [],
        log: [],
        version: 0,
      },
      'p1',
      { type: 'RESOLVE_ACTION', targetPlayerId: 'p2' },
      false,
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.snapshot.state.phase).toBe('TURN');
    expect(res.snapshot.state.pendingActions).toHaveLength(0);
    expect(res.snapshot.state.players[1]!.hasSecondChance).toBe(true);
    expect(res.snapshot.state.players[1]!.secondChanceCard?.id).toBe('sc-2');
    expect(res.snapshot.state.lastEvent).toContain('kept their spare Second Chance');
  });
});
