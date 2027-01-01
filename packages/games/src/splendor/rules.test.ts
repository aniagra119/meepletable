import { describe, expect, it } from 'vitest';
import { GameRunner, type PlayerSeat } from '@meepletable/engine';
import { SPLENDOR_DECK_DATA, SPLENDOR_NOBLES_DATA } from './data.js';
import { splendorGame } from './rules.js';

function seats(n: number): PlayerSeat[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `p${i + 1}`,
    name: `P${i + 1}`,
    avatar: '💎',
    color: '#10b981',
    isBot: false,
    connected: true,
  }));
}

describe('Splendor rules & invariants', () => {
  it('has exact official 90-card deck (40/30/20) and 10 base-game nobles', () => {
    expect(SPLENDOR_DECK_DATA).toHaveLength(90);
    expect(SPLENDOR_DECK_DATA.filter((c) => c.tier === 1)).toHaveLength(40);
    expect(SPLENDOR_DECK_DATA.filter((c) => c.tier === 2)).toHaveLength(30);
    expect(SPLENDOR_DECK_DATA.filter((c) => c.tier === 3)).toHaveLength(20);
    expect(SPLENDOR_NOBLES_DATA).toHaveLength(10);
  });

  it('scales gem supply and noble counts correctly for 2, 3, and 4 players', () => {
    const runner = new GameRunner(splendorGame);
    const s2 = runner.init(seats(2), undefined, 1).state;
    expect(s2.supply.white).toBe(4);
    expect(s2.supply.gold).toBe(5);
    expect(s2.nobles).toHaveLength(3);

    const s3 = runner.init(seats(3), undefined, 1).state;
    expect(s3.supply.blue).toBe(5);
    expect(s3.nobles).toHaveLength(4);

    const s4 = runner.init(seats(4), undefined, 1).state;
    expect(s4.supply.red).toBe(7);
    expect(s4.nobles).toHaveLength(5);
  });

  it('requires >=4 in pile to take 2 same gems and enforces 10-token cap return', () => {
    const runner = new GameRunner(splendorGame);
    let snap = runner.init(seats(2), undefined, 42);
    // 2p starts with 4 gems per color -> taking 2 white leaves 2
    let res = runner.dispatch(snap, 'p1', { type: 'TAKE_GEMS', gems: ['white', 'white'] }, false);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    snap = res.snapshot;
    // p2 cannot take 2 white when only 2 remain
    expect(runner.dispatch(snap, 'p2', { type: 'TAKE_GEMS', gems: ['white', 'white'] }, false).ok).toBe(false);

    // Put p1 at 9 tokens and force RETURN_TOKENS on taking 3
    snap = {
      ...snap,
      state: {
        ...snap.state,
        turnIndex: 0,
        players: snap.state.players.map((p, i) =>
          i === 0 ? { ...p, tokens: { white: 2, blue: 2, green: 2, red: 2, black: 1, gold: 0 } } : p,
        ),
        supply: { white: 3, blue: 3, green: 3, red: 3, black: 3, gold: 5 },
      },
    };
    res = runner.dispatch(snap, 'p1', { type: 'TAKE_GEMS', gems: ['blue', 'green', 'red'] }, false);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.snapshot.state.phase).toBe('RETURN_TOKENS');
    const ret = runner.dispatch(
      res.snapshot,
      'p1',
      { type: 'RETURN_TOKENS', tokens: { white: 1, black: 1 } },
      false,
    );
    expect(ret.ok).toBe(true);
    if (!ret.ok) return;
    expect(ret.snapshot.state.phase).toBe('PLAY');
    expect(ret.snapshot.state.turnIndex).toBe(1);
  });

  it('masks blind-reserved cards from opponents and spectators while showing them to owner', () => {
    const runner = new GameRunner(splendorGame);
    const snap = runner.init(seats(2), undefined, 10);
    const res = runner.dispatch(snap, 'p1', { type: 'RESERVE_CARD', tier: 3 }, false);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const ownerView = runner.maskForViewer(res.snapshot, 'p1');
    const oppView = runner.maskForViewer(res.snapshot, 'p2');
    const specView = runner.maskForViewer(res.snapshot, null);

    expect(ownerView.players[0]!.reserved[0]!.hidden).toBe(false);
    expect(ownerView.players[0]!.reserved[0]!.id).toBeTruthy();
    expect(oppView.players[0]!.reserved[0]!.hidden).toBe(true);
    expect(oppView.players[0]!.reserved[0]!.id).toBeUndefined();
    expect(specView.players[0]!.reserved[0]!.hidden).toBe(true);
  });

  it('grants at most 1 noble via CHOOSE_NOBLE and applies fewest-cards tiebreaker', () => {
    const runner = new GameRunner(splendorGame);
    const base = runner.init(seats(2), { targetPoints: 15 }, 99).state;
    const fillerCard = (id: string, bonus: 'white' | 'blue' | 'green' | 'red' | 'black', points = 0) => ({
      id,
      tier: 1 as const,
      bonus,
      points,
      cost: { white: 0, blue: 0, green: 0, red: 0, black: 0 },
    });
    const buyable = { ...fillerCard('buy-me', 'blue', 1), cost: { white: 0, blue: 0, green: 0, red: 0, black: 0 } };
    const snapState = {
      ...base,
      nobles: [SPLENDOR_NOBLES_DATA[0]!, SPLENDOR_NOBLES_DATA[5]!], // W4/B4 and W3/B3/G3
      market: { ...base.market, 1: [buyable, null, null, null] },
      players: [
        {
          ...base.players[0]!,
          purchased: [
            fillerCard('c1', 'white'),
            fillerCard('c2', 'white'),
            fillerCard('c3', 'white'),
            fillerCard('c4', 'white'),
            fillerCard('c5', 'blue'),
            fillerCard('c6', 'blue'),
            fillerCard('c7', 'blue'),
            fillerCard('c8', 'green'),
            fillerCard('c9', 'green'),
            fillerCard('c10', 'green'),
          ],
        },
        base.players[1]!,
      ],
    };
    const res = runner.dispatch(
      { state: snapState, rngState: 1, undoStack: [], version: 0, log: [] },
      'p1',
      { type: 'BUY_CARD', source: 'market', tier: 1, cardId: 'buy-me' },
      false,
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.snapshot.state.phase).toBe('CHOOSE_NOBLE');
    expect(res.snapshot.state.eligibleNobleIds).toHaveLength(2);

    const pick = runner.dispatch(
      res.snapshot,
      'p1',
      { type: 'CHOOSE_NOBLE', nobleId: SPLENDOR_NOBLES_DATA[0]!.id },
      false,
    );
    expect(pick.ok).toBe(true);
    if (!pick.ok) return;
    expect(pick.snapshot.state.players[0]!.nobles).toHaveLength(1);
    expect(pick.snapshot.state.phase).toBe('PLAY');

    // Tiebreaker: equal points -> fewer purchased cards wins
    const tieScores = splendorGame.getScores({
      ...base,
      players: [
        { ...base.players[0]!, purchased: [fillerCard('a', 'white', 5), fillerCard('b', 'blue', 5), fillerCard('c', 'red', 5)] },
        { ...base.players[1]!, purchased: [fillerCard('d', 'white', 5), fillerCard('e', 'blue', 5), fillerCard('f', 'red', 5), fillerCard('g', 'green', 0)] },
      ],
    });
    expect(tieScores[0]!.playerId).toBe('p1');
    expect(tieScores[0]!.rank).toBe(1);
    expect(tieScores[1]!.rank).toBe(2);
  });

  it('matches exact official Space Cowboys cost distributions for Tier 1 and Tier 2', () => {
    const sig = (cost: Record<string, number>) =>
      Object.values(cost)
        .filter((v) => v > 0)
        .sort((a, b) => b - a)
        .join('-');

    const countBy = (tier: 1 | 2 | 3) => {
      const m = new Map<string, number>();
      for (const c of SPLENDOR_DECK_DATA.filter((d) => d.tier === tier)) {
        const key = `${c.points}pt:${sig(c.cost)}`;
        m.set(key, (m.get(key) ?? 0) + 1);
      }
      return Object.fromEntries(m.entries());
    };

    expect(countBy(1)).toEqual({
      '0pt:1-1-1-1': 5,
      '0pt:2-1-1-1': 5,
      '0pt:2-2-1': 5,
      '0pt:3-1-1': 5,
      '0pt:2-2': 5,
      '0pt:2-1': 5,
      '0pt:3': 5,
      '1pt:4': 5,
    });
    expect(countBy(2)).toEqual({
      '1pt:3-2-2': 5,
      '1pt:3-3-2': 5,
      '2pt:5': 5,
      '2pt:4-2-1': 5,
      '2pt:5-3': 5,
      '3pt:6': 5,
    });
    expect(countBy(3)).toEqual({
      '3pt:5-3-3-3': 5,
      '4pt:7': 5,
      '4pt:6-3-3': 5,
      '5pt:7-3': 5,
    });
  });

  it('matches exact physical Space Cowboys color pairings, uniqueness, and demand totals', () => {
    const colors = ['white', 'blue', 'green', 'red', 'black'] as const;
    const uniqueKeys = new Set(
      SPLENDOR_DECK_DATA.map((c) => [c.tier, c.bonus, c.points, ...colors.map((g) => c.cost[g])].join(',')),
    );
    expect(uniqueKeys.size).toBe(90);

    const demand = (items: ReadonlyArray<{ req?: Record<string, number>; cost?: Record<string, number> }>) =>
      Object.fromEntries(
        colors.map((g) => [g, items.reduce((s, it) => s + ((it.cost ?? it.req)![g] ?? 0), 0)]),
      );

    expect(demand(SPLENDOR_DECK_DATA.filter((c) => c.tier === 1))).toEqual({
      white: 33, blue: 33, green: 33, red: 33, black: 33,
    });
    expect(demand(SPLENDOR_DECK_DATA.filter((c) => c.tier === 2))).toEqual({
      white: 41, blue: 41, green: 41, red: 41, black: 41,
    });
    expect(demand(SPLENDOR_DECK_DATA.filter((c) => c.tier === 3))).toEqual({
      white: 43, blue: 43, green: 43, red: 43, black: 43,
    });
    expect(demand(SPLENDOR_NOBLES_DATA)).toEqual({
      white: 17, blue: 17, green: 17, red: 17, black: 17,
    });

    // Spot-check signature non-cyclic printed cards
    const has = (
      tier: 1 | 2 | 3,
      bonus: (typeof colors)[number],
      points: number,
      expected: Record<(typeof colors)[number], number>,
    ) =>
      SPLENDOR_DECK_DATA.some(
        (c) =>
          c.tier === tier &&
          c.bonus === bonus &&
          c.points === points &&
          colors.every((g) => c.cost[g] === expected[g]),
      );

    expect(has(2, 'blue', 2, { white: 0, blue: 5, green: 0, red: 0, black: 0 })).toBe(true);
    expect(has(2, 'green', 2, { white: 0, blue: 0, green: 5, red: 0, black: 0 })).toBe(true);
    expect(has(2, 'red', 2, { white: 0, blue: 0, green: 0, red: 0, black: 5 })).toBe(true);
    expect(has(1, 'black', 1, { white: 0, blue: 4, green: 0, red: 0, black: 0 })).toBe(true);
    expect(has(3, 'black', 5, { white: 0, blue: 0, green: 0, red: 7, black: 3 })).toBe(true);
  });

  it('rejects PASS when a legal move exists and permits PASS on a true deadlock', () => {
    const runner = new GameRunner(splendorGame);
    const snap = runner.init(seats(2), undefined, 77);
    expect(runner.dispatch(snap, 'p1', { type: 'PASS' }, false).ok).toBe(false);

    const expensive = {
      id: 'exp-1',
      tier: 3 as const,
      bonus: 'black' as const,
      points: 5,
      cost: { white: 7, blue: 3, green: 0, red: 0, black: 0 },
    };
    const deadlocked = {
      ...snap,
      state: {
        ...snap.state,
        phase: 'PLAY' as const,
        turnIndex: 0,
        supply: { white: 0, blue: 0, green: 0, red: 0, black: 0, gold: 0 },
        decks: { 1: [], 2: [], 3: [] },
        market: { 1: [expensive, null, null, null], 2: [null, null, null, null], 3: [null, null, null, null] },
        players: [
          {
            ...snap.state.players[0]!,
            tokens: { white: 0, blue: 0, green: 0, red: 0, black: 0, gold: 0 },
            purchased: [],
            reserved: [
              { card: { ...expensive, id: 'r1' }, isBlind: false },
              { card: { ...expensive, id: 'r2' }, isBlind: false },
              { card: { ...expensive, id: 'r3' }, isBlind: false },
            ],
          },
          snap.state.players[1]!,
        ],
      },
    };
    const botMove = splendorGame.botAction(deadlocked.state, 'p1', { next: () => 0 } as never);
    expect(botMove).toEqual({ type: 'PASS' });

    const passRes = runner.dispatch(deadlocked, 'p1', { type: 'PASS' }, false);
    expect(passRes.ok).toBe(true);
    if (!passRes.ok) return;
    expect(passRes.snapshot.state.turnIndex).toBe(1);
    expect(passRes.snapshot.state.lastActionSummary).toContain('passed');
  });
});
