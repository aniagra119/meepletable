import { describe, expect, it } from 'vitest';
import { GameRunner, type PlayerSeat } from '@meepletable/engine';
import { centurySpiceRoadGame } from './index.js';
import { MERCHANT_DECK_DATA, POINT_DECK_DATA, totalSpices } from './data.js';
import type { CenturyAction } from './types.js';

function makeSeatsN(count: number): PlayerSeat[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Player ${i + 1}`,
    avatar: '🦊',
    color: '#f59e0b',
    isBot: true,
    connected: true,
  }));
}

const seats: PlayerSeat[] = [
  { id: 'p1', name: 'Ava', avatar: '🦊', color: '#f59e0b', isBot: false, connected: true },
  { id: 'p2', name: 'Ben', avatar: '🐻', color: '#3b82f6', isBot: false, connected: true },
];

const seats3: PlayerSeat[] = [
  ...seats,
  { id: 'p3', name: 'Cal', avatar: '🐸', color: '#10b981', isBot: false, connected: true },
];

describe('Century: Spice Road', () => {
  it('deals starter hands, enforces 10-spice cap, and handles gold/silver coins', () => {
    const runner = new GameRunner(centurySpiceRoadGame);
    let snap = runner.init(seats, { targetPointsOverride: 0 }, 99);
    expect(snap.state.players[0]!.hand).toHaveLength(2);
    expect(snap.state.players[0]!.caravan.yellow).toBe(3);
    expect(snap.state.players[1]!.caravan.yellow).toBe(4);
    expect(snap.state.goldCoinsRemaining).toBe(4);

    // Play Create 2 Yellow
    const prodId = snap.state.players[0]!.hand[0]!.id;
    const r1 = runner.dispatch(snap, 'p1', { type: 'PLAY_MERCHANT', cardId: prodId }, true);
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    snap = r1.snapshot;
    expect(snap.state.players[0]!.caravan.yellow).toBe(5);
  });

  it('masks opponent & spectator unplayed hands and face-down claimed point cards while keeping discard public', () => {
    const runner = new GameRunner(centurySpiceRoadGame);
    let snap = runner.init(seats, { targetPointsOverride: 0 }, 99);

    const p1Card = snap.state.players[0]!.hand[0]!;
    const r1 = runner.dispatch(snap, 'p1', { type: 'PLAY_MERCHANT', cardId: p1Card.id }, true);
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    snap = r1.snapshot;

    const p1View = runner.maskForViewer(snap, 'p1');
    expect(p1View.firstPlayerId).toBe('p1');
    const p1Self = p1View.players.find((p) => p.id === 'p1')!;
    const p2FromP1 = p1View.players.find((p) => p.id === 'p2')!;

    expect(p1Self.hand).toHaveLength(1);
    expect(p1Self.claimedPoints).toEqual([]);
    expect(p1Self.claimedPointsTotal).toBe(0);
    expect(p1Self.discard).toHaveLength(1);

    expect(p2FromP1.hand).toBeNull();
    expect(p2FromP1.handCount).toBe(2);
    expect(p2FromP1.claimedPoints).toBeNull();
    expect(p2FromP1.claimedPointsTotal).toBeNull();
    expect(p2FromP1.claimedCount).toBe(0);
    expect(p2FromP1.caravan.yellow).toBe(4);
    expect(p2FromP1.discard).toEqual([]);

    const specView = runner.maskForViewer(snap, null);
    for (const p of specView.players) {
      expect(p.hand).toBeNull();
      expect(p.claimedPoints).toBeNull();
      expect(p.claimedPointsTotal).toBeNull();
    }
    expect(specView.players[0]!.discard.map((c) => c.id)).toContain(p1Card.id);
  });

  it('enforces strict 3-player clockwise rotation and rejects out-of-turn or malformed actions', () => {
    const runner = new GameRunner(centurySpiceRoadGame);
    let snap = runner.init(seats3, { targetPointsOverride: 0 }, 42);

    expect(runner.getActivePlayers(snap)).toEqual(['p1']);
    expect(runner.dispatch(snap, 'p2', { type: 'ACQUIRE_MERCHANT', rowIndex: 0, paymentSpices: [] }, false).ok).toBe(false);
    expect(runner.dispatch(snap, 'p3', { type: 'ACQUIRE_MERCHANT', rowIndex: 0, paymentSpices: [] }, false).ok).toBe(false);

    // Malformed / illegal rejections for active player
    expect(runner.dispatch(snap, 'p1', { type: 'REST' }, false).ok).toBe(false);
    expect(runner.dispatch(snap, 'p1', { type: 'ACQUIRE_MERCHANT', rowIndex: 99, paymentSpices: [] }, false).ok).toBe(false);
    expect(runner.dispatch(snap, 'p1', { type: 'ACQUIRE_MERCHANT', rowIndex: 1, paymentSpices: [] }, false).ok).toBe(false);
    expect(
      runner.dispatch(snap, 'p1', {
        type: 'ACQUIRE_MERCHANT',
        rowIndex: 1,
        paymentSpices: ['purple' as unknown as 'yellow'],
      }, false).ok,
    ).toBe(false);
    expect(runner.dispatch(snap, 'p1', { type: 'CLAIM_POINT', rowIndex: 0 }, false).ok).toBe(false);

    const upgId = snap.state.players[0]!.hand[1]!.id;
    expect(
      runner.dispatch(snap, 'p1', { type: 'PLAY_MERCHANT', cardId: upgId, upgradeSteps: ['brown'] }, false).ok,
    ).toBe(false);

    // Step through p1 -> p2 -> p3 -> p1
    const r1 = runner.dispatch(snap, 'p1', { type: 'ACQUIRE_MERCHANT', rowIndex: 0, paymentSpices: [] }, false);
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    snap = r1.snapshot;
    expect(runner.getActivePlayers(snap)).toEqual(['p2']);

    expect(runner.dispatch(snap, 'p1', { type: 'ACQUIRE_MERCHANT', rowIndex: 0, paymentSpices: [] }, false).ok).toBe(false);
    const r2 = runner.dispatch(snap, 'p2', { type: 'ACQUIRE_MERCHANT', rowIndex: 0, paymentSpices: [] }, false);
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    snap = r2.snapshot;
    expect(runner.getActivePlayers(snap)).toEqual(['p3']);

    const r3 = runner.dispatch(snap, 'p3', { type: 'ACQUIRE_MERCHANT', rowIndex: 0, paymentSpices: [] }, false);
    expect(r3.ok).toBe(true);
    if (!r3.ok) return;
    snap = r3.snapshot;
    expect(runner.getActivePlayers(snap)).toEqual(['p1']);
    expect(snap.state.roundNumber).toBe(2);
  });

  it('handles drawing many merchant cards, resting tax cubes, DISCARD_EXCESS lock, and deck exhaustion', () => {
    const runner = new GameRunner(centurySpiceRoadGame);
    let snap = runner.init(seats, { targetPointsOverride: 0 }, 123);

    // p1 buys slot 2 -> places 1 yellow on slot 0 and slot 1
    let res = runner.dispatch(
      snap,
      'p1',
      { type: 'ACQUIRE_MERCHANT', rowIndex: 2, paymentSpices: ['yellow', 'yellow'] },
      false,
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    snap = res.snapshot;
    expect(snap.state.merchantRow[0]!.spices.yellow).toBe(1);
    expect(snap.state.merchantRow[1]!.spices.yellow).toBe(1);

    // p2 claims slot 0 for free and receives the resting yellow cube
    res = runner.dispatch(snap, 'p2', { type: 'ACQUIRE_MERCHANT', rowIndex: 0, paymentSpices: [] }, false);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    snap = res.snapshot;
    expect(snap.state.players[1]!.caravan.yellow).toBe(5);
    expect(snap.state.players[0]!.caravan.yellow).toBe(1);

    // Put p1 at 9 cubes and play Create 2 Yellow -> 11 cubes triggers DISCARD_EXCESS on p1
    snap = {
      ...snap,
      state: {
        ...snap.state,
        players: snap.state.players.map((p, idx) =>
          idx === 0 ? { ...p, caravan: { yellow: 9, red: 0, green: 0, brown: 0 } } : p,
        ),
      },
    };
    const prodCardId = snap.state.players[0]!.hand.find((c) => c.kind === 'produce')!.id;
    res = runner.dispatch(snap, 'p1', { type: 'PLAY_MERCHANT', cardId: prodCardId }, false);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    snap = res.snapshot;

    expect(snap.state.phase).toBe('DISCARD_EXCESS');
    expect(runner.getActivePlayers(snap)).toEqual(['p1']);
    expect(runner.dispatch(snap, 'p1', { type: 'REST' }, false).ok).toBe(false);
    expect(runner.dispatch(snap, 'p1', { type: 'DISCARD_EXCESS', spices: ['red'] }, false).ok).toBe(false);
    expect(runner.dispatch(snap, 'p1', { type: 'DISCARD_EXCESS', spices: ['yellow', 'yellow'] }, false).ok).toBe(false);

    // Valid discard of 1 yellow drops to 10 and advances turn to p2
    res = runner.dispatch(snap, 'p1', { type: 'DISCARD_EXCESS', spices: ['yellow'] }, false);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    snap = res.snapshot;
    expect(snap.state.phase).toBe('PLAY');
    expect(snap.state.players[0]!.caravan.yellow).toBe(10);
    expect(runner.getActivePlayers(snap)).toEqual(['p2']);

    // Exhaust merchantDeck and verify merchantRow shrinks cleanly instead of crashing
    snap = {
      ...snap,
      state: {
        ...snap.state,
        merchantDeck: [],
        turnIndex: 0,
      },
    };
    const initialRowLen = snap.state.merchantRow.length;
    res = runner.dispatch(snap, 'p1', { type: 'ACQUIRE_MERCHANT', rowIndex: 0, paymentSpices: [] }, false);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.snapshot.state.merchantRow.length).toBe(initialRowLen - 1);
  });

  it('completes the final round equally after triggering threshold and transitions to GAME_OVER', () => {
    const runner = new GameRunner(centurySpiceRoadGame);
    let snap = runner.init(seats3, { targetPointsOverride: 4 }, 99);

    // Give p1 3 claimed cards and plenty of spices to claim a 4th (triggering final round in Quick 4 mode)
    const fakeClaimed = snap.state.pointDeck.slice(0, 3);
    snap = {
      ...snap,
      state: {
        ...snap.state,
        players: snap.state.players.map((p, idx) =>
          idx === 0
            ? {
                ...p,
                caravan: { yellow: 10, red: 10, green: 10, brown: 10 },
                claimedPoints: fakeClaimed,
              }
            : p,
        ),
      },
    };

    let res = runner.dispatch(snap, 'p1', { type: 'CLAIM_POINT', rowIndex: 0 }, false);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    snap = res.snapshot;
    expect(snap.state.endTriggeredBy).toBe('p1');
    expect(snap.state.phase).toBe('PLAY');

    // p2 and p3 must still finish their equal turns before GAME_OVER
    res = runner.dispatch(snap, 'p2', { type: 'ACQUIRE_MERCHANT', rowIndex: 0, paymentSpices: [] }, false);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    snap = res.snapshot;
    expect(snap.state.phase).toBe('PLAY');

    res = runner.dispatch(snap, 'p3', { type: 'ACQUIRE_MERCHANT', rowIndex: 0, paymentSpices: [] }, false);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    snap = res.snapshot;
    expect(runner.isGameOver(snap)).toBe(true);
    expect(runner.getScores(snap)).toHaveLength(3);
    expect(runner.dispatch(snap, 'p1', { type: 'REST' } as CenturyAction, false).ok).toBe(false);
  });

  it('matches official deck sizes, starting caravans, coin shifting, and later-seat tiebreaker', () => {
    expect(MERCHANT_DECK_DATA).toHaveLength(43);
    expect(POINT_DECK_DATA).toHaveLength(36);
    expect(new Set(MERCHANT_DECK_DATA.map((c) => c.id)).size).toBe(43);
    expect(new Set(POINT_DECK_DATA.map((c) => c.id)).size).toBe(36);

    const runner = new GameRunner(centurySpiceRoadGame);

    // 5-player official setup verification: 3Y, 4Y, 4Y, 3Y+1R, 3Y+1R; 10 Gold & 10 Silver; target 5 Point cards
    const snap5 = runner.init(makeSeatsN(5), { targetPointsOverride: 0 }, 2026);
    expect(snap5.state.players.map((p) => p.caravan)).toEqual([
      { yellow: 3, red: 0, green: 0, brown: 0 },
      { yellow: 4, red: 0, green: 0, brown: 0 },
      { yellow: 4, red: 0, green: 0, brown: 0 },
      { yellow: 3, red: 1, green: 0, brown: 0 },
      { yellow: 3, red: 1, green: 0, brown: 0 },
    ]);
    expect(snap5.state.goldCoinsRemaining).toBe(10);
    expect(snap5.state.silverCoinsRemaining).toBe(10);
    expect(snap5.state.merchantRow).toHaveLength(6);
    expect(snap5.state.pointRow).toHaveLength(5);
    expect(runner.maskForViewer(snap5, 'p1').targetPointCards).toBe(5);

    // Silver shifts onto slot #1 when Gold reaches 0
    let coinSnap = runner.init(seats, { targetPointsOverride: 0 }, 7);
    coinSnap = {
      ...coinSnap,
      state: {
        ...coinSnap.state,
        goldCoinsRemaining: 0,
        silverCoinsRemaining: 3,
        players: coinSnap.state.players.map((p) => ({
          ...p,
          caravan: { yellow: 10, red: 10, green: 10, brown: 10 },
        })),
      },
    };
    const claimRes = runner.dispatch(coinSnap, 'p1', { type: 'CLAIM_POINT', rowIndex: 0 }, false);
    expect(claimRes.ok).toBe(true);
    if (!claimRes.ok) return;
    expect(claimRes.snapshot.state.players[0]!.silverCoins).toBe(1);
    expect(claimRes.snapshot.state.silverCoinsRemaining).toBe(2);

    // Official tiebreaker: equal VP -> player later in turn order wins rank 1
    let tieSnap = runner.init(seats, { targetPointsOverride: 0 }, 8);
    tieSnap = {
      ...tieSnap,
      state: {
        ...tieSnap.state,
        phase: 'GAME_OVER',
        players: tieSnap.state.players.map((p) => ({
          ...p,
          caravan: { yellow: 0, red: 2, green: 0, brown: 0 },
          claimedPoints: [{ id: 'p01', points: 10, cost: { yellow: 2, red: 2, green: 0, brown: 0 } }],
          goldCoins: 0,
          silverCoins: 0,
        })),
      },
    };
    const scores = runner.getScores(tieSnap);
    expect(scores[0]!.playerId).toBe('p2');
    expect(scores[0]!.rank).toBe(1);
    expect(scores[1]!.playerId).toBe('p1');
    expect(scores[1]!.rank).toBe(2);
  });

  it('completes full end-to-end bot playthroughs from setup to GAME_OVER across 2, 3, 4, and 5 players', () => {
    const runner = new GameRunner(centurySpiceRoadGame);

    for (const playerCount of [2, 3, 4, 5]) {
      let snap = runner.init(makeSeatsN(playerCount), { targetPointsOverride: 0 }, 100 + playerCount);
      const expectedThreshold = playerCount <= 3 ? 6 : 5;
      let steps = 0;

      while (!runner.isGameOver(snap) && steps < 1500) {
        const active = runner.getActivePlayers(snap);
        expect(active).toHaveLength(1);
        const actorId = active[0]!;
        const action = runner.suggestBotAction(snap, actorId, steps);
        expect(action).not.toBeNull();

        const res = runner.dispatch(snap, actorId, action!, false, 1000 + steps);
        if (!res.ok) {
          throw new Error(`${playerCount}p step ${steps} failed: ${res.error}`);
        }
        snap = res.snapshot;
        steps++;

        if (snap.state.phase === 'PLAY') {
          for (const p of snap.state.players) {
            expect(totalSpices(p.caravan)).toBeLessThanOrEqual(10);
          }
        }
        if (snap.state.endTriggeredBy) {
          const trigPlayer = snap.state.players.find((p) => p.id === snap.state.endTriggeredBy)!;
          expect(trigPlayer.claimedPoints.length).toBeGreaterThanOrEqual(expectedThreshold);
        }
      }

      expect(runner.isGameOver(snap)).toBe(true);
      expect(snap.state.turnIndex).toBe(0);
      const scores = runner.getScores(snap);
      expect(scores).toHaveLength(playerCount);
      for (const s of scores) {
        const parts = Object.values(s.breakdown ?? {});
        expect(parts.reduce((a, b) => a + b, 0)).toBe(s.score);
      }
    }
  });

  it('uses official 43-card market deck with no duplicates (8 produce, 1 Upgrade 3, 34 trades)', () => {
    expect(MERCHANT_DECK_DATA).toHaveLength(43);
    expect(MERCHANT_DECK_DATA.filter((c) => c.kind === 'produce')).toHaveLength(8);
    expect(MERCHANT_DECK_DATA.filter((c) => c.kind === 'upgrade')).toHaveLength(1);
    expect(MERCHANT_DECK_DATA.filter((c) => c.kind === 'trade')).toHaveLength(34);
    const sigs = MERCHANT_DECK_DATA.map((c) =>
      JSON.stringify([c.kind, c.upgradeSteps ?? 0, c.produce ?? null, c.give ?? null, c.receive ?? null]),
    );
    expect(new Set(sigs).size).toBe(43);
  });
});
