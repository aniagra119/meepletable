import { SeededRNG } from '@meepletable/engine';
import { describe, expect, it } from 'vitest';
import {
  BIRD_DECK,
  BONUS_CARDS,
  canPayBirdFood,
  canRerollBirdfeeder,
  ROUND_GOALS,
  wingspanGame,
} from './index.js';
import type { WingspanPlayerState, WingspanState } from './types.js';

function makeSeats(n: number) {
  return Array.from({ length: n }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Player ${i + 1}`,
    avatar: '🦉',
    color: '#0ea5e9',
    isBot: true,
    connected: true,
    teamId: null,
  }));
}

function playToFinish(playerCount: number, totalRounds: number, seed = 1001) {
  const rng = new SeededRNG(seed);
  let state = wingspanGame.setup(makeSeats(playerCount), { totalRounds }, rng);
  let guard = 0;

  while (!wingspanGame.isGameOver(state)) {
    guard++;
    if (guard > 3000) {
      throw new Error(`Wingspan ${playerCount}p stalled at round ${state.roundNumber} phase ${state.phase}`);
    }
    const active = wingspanGame.getActivePlayers(state);
    expect(active.length).toBeGreaterThan(0);
    const actorId = active[0]!;
    const action = wingspanGame.botAction(state, actorId, rng);
    expect(action).not.toBeNull();
    const valid = wingspanGame.validateAction(state, actorId, action!);
    expect(valid).toEqual({ ok: true });
    const res = wingspanGame.applyAction(state, actorId, action!, rng);
    state = res.state;
  }

  return state;
}

describe('Wingspan rules & deck', () => {
  it('has 65+ birds, bonus cards, round goals, and supports 2-for-1 food substitution & reroll rules', () => {
    expect(BIRD_DECK.length).toBeGreaterThanOrEqual(65);
    expect(BONUS_CARDS.length).toBe(14);
    expect(ROUND_GOALS.length).toBe(12);

    const supply = { invertebrate: 0, seed: 2, fish: 1, fruit: 0, rodent: 0 };
    expect(canPayBirdFood(supply, ['fruit'], ['seed', 'seed']).ok).toBe(true);
    expect(canPayBirdFood(supply, ['fruit'], ['seed']).ok).toBe(false);
    expect(canPayBirdFood(supply, ['fish', 'wild'], ['fish', 'seed']).ok).toBe(true);

    expect(canRerollBirdfeeder([])).toBe(true);
    expect(canRerollBirdfeeder(['seed'])).toBe(true);
    expect(canRerollBirdfeeder(['seed', 'seed', 'seed'])).toBe(true);
    expect(canRerollBirdfeeder(['seed', 'fish', 'seed'])).toBe(false);
  });

  it('strictly masks hidden draft pools, hands, KEEP_DRAWN_CARDS, and opponent bonus cards until GAME_OVER', () => {
    const rng = new SeededRNG(2002);
    const state = wingspanGame.setup(makeSeats(3), { totalRounds: 2 }, rng);

    const p1DraftView = wingspanGame.maskState(state, 'p1');
    expect(p1DraftView.players[0]!.draftPool).toHaveLength(5);
    expect(p1DraftView.players[0]!.bonusDraftPool).toHaveLength(2);
    expect(p1DraftView.players[1]!.draftPool).toBeNull();
    expect(p1DraftView.players[1]!.bonusDraftPool).toBeNull();

    const specView = wingspanGame.maskState(state, null);
    expect(specView.players[0]!.draftPool).toBeNull();
    expect(specView.players[1]!.hand).toBeNull();

    // Complete draft -> check TURN masking + KEEP_DRAWN_CARDS masking
    let cur = state;
    for (const p of cur.players) {
      const a = wingspanGame.botAction(cur, p.id, rng)!;
      cur = wingspanGame.applyAction(cur, p.id, a, rng).state;
    }
    expect(cur.phase).toBe('TURN');

    const p1TurnView = wingspanGame.maskState(cur, 'p1');
    expect(p1TurnView.players[0]!.hand).not.toBeNull();
    expect(p1TurnView.players[0]!.bonusCards).not.toBeNull();
    expect(p1TurnView.players[1]!.hand).toBeNull();
    expect(p1TurnView.players[1]!.bonusCards).toBeNull();

    // Synthetic KEEP_DRAWN_CARDS step hides drawn cards from non-acting viewers
    const withKeep: WingspanState = {
      ...cur,
      phase: 'RESOLVING',
      pendingStep: {
        kind: 'KEEP_DRAWN_CARDS',
        playerId: 'p1',
        drawn: [BIRD_DECK[0]!, BIRD_DECK[1]!],
        keepCount: 1,
        sourceLabel: 'Killdeer',
      },
    };
    expect(wingspanGame.maskState(withKeep, 'p1').pendingStep).toMatchObject({
      kind: 'KEEP_DRAWN_CARDS',
      drawn: [BIRD_DECK[0], BIRD_DECK[1]],
    });
    expect(wingspanGame.maskState(withKeep, 'p2').pendingStep).toMatchObject({
      kind: 'KEEP_DRAWN_CARDS',
      drawn: [],
    });
    expect(wingspanGame.validateAction(withKeep, 'p1', { type: 'SKIP_STEP' }).ok).toBe(false);

    // GAME_OVER reveals bonus cards
    const overState: WingspanState = { ...cur, phase: 'GAME_OVER' };
    expect(wingspanGame.maskState(overState, 'p1').players[1]!.bonusCards).not.toBeNull();
  });

  it('triggers pink powers only on their exact condition and once per turn cycle', () => {
    const rng = new SeededRNG(3003);
    let cur = wingspanGame.setup(makeSeats(3), { totalRounds: 2 }, rng);
    for (const p of cur.players) {
      cur = wingspanGame.applyAction(cur, p.id, wingspanGame.botAction(cur, p.id, rng)!, rng).state;
    }

    const kingbird = BIRD_DECK.find((b) => b.name === 'Eastern Kingbird')!;
    const kingfisher = BIRD_DECK.find((b) => b.name === 'Belted Kingfisher')!;
    const mallard = BIRD_DECK.find((b) => b.name === 'Mallard')!;

    // Give P3 (index 2) Eastern Kingbird (grassland trigger) & Belted Kingfisher (wetland trigger)
    const p3StartFish = cur.players[2]!.food.fish;
    const p3WithPink: WingspanPlayerState = {
      ...cur.players[2]!,
      habitats: {
        forest: [],
        grassland: [{ card: kingbird, eggs: 0, cachedFood: 0, tuckedCards: 0 }],
        wetland: [{ card: kingfisher, eggs: 0, cachedFood: 0, tuckedCards: 0 }],
      },
    };
    const p1Rich: WingspanPlayerState = {
      ...cur.players[0]!,
      hand: [mallard],
      food: { invertebrate: 5, seed: 5, fish: 5, fruit: 5, rodent: 5 },
    };
    const p2Rich: WingspanPlayerState = {
      ...cur.players[1]!,
      hand: [mallard],
      food: { invertebrate: 5, seed: 5, fish: 5, fruit: 5, rodent: 5 },
    };
    cur = { ...cur, turnIndex: 0, players: [p1Rich, p2Rich, p3WithPink] };

    // P1 plays Mallard in Wetland -> triggers P3's Belted Kingfisher (+1 fish), NOT Eastern Kingbird!
    const playWet = {
      type: 'PLAY_BIRD' as const,
      cardId: mallard.id,
      habitat: 'wetland' as const,
      foodSpent: ['invertebrate' as const, 'seed' as const],
      eggPayments: [],
    };
    expect(wingspanGame.validateAction(cur, 'p1', playWet).ok).toBe(true);
    const afterP1 = wingspanGame.applyAction(cur, 'p1', playWet, rng).state;

    expect(afterP1.players[2]!.food.fish).toBe(p3StartFish + 1);
    expect(afterP1.players[2]!.habitats.grassland[0]!.eggs).toBe(0);
    expect(afterP1.players[2]!.pinkUsedThisCycle[kingfisher.id]).toBe(true);

    // P2 also plays Mallard in Wetland -> P3 already used pink power this cycle -> does NOT fire again!
    const afterP2 = wingspanGame.applyAction(afterP1, 'p2', playWet, rng).state;
    expect(afterP2.players[2]!.food.fish).toBe(p3StartFish + 1);
    // Now P3's turn starts -> pinkUsedThisCycle resets
    expect(afterP2.turnIndex).toBe(2);
    expect(afterP2.players[2]!.pinkUsedThisCycle).toEqual({});
  });

  it('refills the bird tray only at end of turn (not mid-draw in Wetland) and validates row trades', () => {
    const rng = new SeededRNG(4004);
    let cur = wingspanGame.setup(makeSeats(2), { totalRounds: 2 }, rng);
    for (const p of cur.players) {
      cur = wingspanGame.applyAction(cur, p.id, wingspanGame.botAction(cur, p.id, rng)!, rng).state;
    }

    // Place 2 birds in P1 wetland so Wetland yields 2 cards, and 3 birds in Forest so Trade is supported
    const dummyBird = BIRD_DECK[0]!;
    cur = {
      ...cur,
      turnIndex: 0,
      players: cur.players.map((p, idx) =>
        idx === 0
          ? {
              ...p,
              habitats: {
                ...p.habitats,
                wetland: [
                  { card: dummyBird, eggs: 1, cachedFood: 0, tuckedCards: 0 },
                  { card: dummyBird, eggs: 0, cachedFood: 0, tuckedCards: 0 },
                ],
              },
            }
          : p,
      ),
    };

    // Row 2 birds -> trade bonus invalid (only 1 or 3 birds)
    expect(
      wingspanGame.validateAction(cur, 'p1', {
        type: 'ACTIVATE_HABITAT',
        habitat: 'wetland',
        tradeBonus: true,
        tradeEggFrom: { habitat: 'wetland', slotIndex: 0 },
      }).ok,
    ).toBe(false);

    // Activate wetland normally -> pending DRAW_CARDS(remaining: 2)
    cur = wingspanGame.applyAction(cur, 'p1', { type: 'ACTIVATE_HABITAT', habitat: 'wetland' }, rng).state;
    expect(cur.pendingStep).toMatchObject({ kind: 'DRAW_CARDS', remaining: 2 });
    expect(cur.birdTray).toHaveLength(3);

    // Draw 1 from tray -> tray drops to 2 until turn completes
    cur = wingspanGame.applyAction(
      cur,
      'p1',
      { type: 'DRAW_BIRD_CARD', source: 'tray', trayIndex: 0 },
      rng,
    ).state;
    expect(cur.birdTray).toHaveLength(2);
    expect(cur.pendingStep).toMatchObject({ kind: 'DRAW_CARDS', remaining: 1 });

    // Draw 2nd from deck -> turn completes -> tray refills back to 3 for next player!
    cur = wingspanGame.applyAction(cur, 'p1', { type: 'DRAW_BIRD_CARD', source: 'deck' }, rng).state;
    expect(cur.phase).toBe('TURN');
    expect(cur.birdTray).toHaveLength(3);
  });

  it('completes full 1p, 2p (quick & full), and 5p games cleanly with valid scores and tiebreakers', () => {
    for (const [count, rounds] of [
      [1, 2],
      [2, 2],
      [2, 4],
      [5, 2],
    ] as const) {
      const endState = playToFinish(count, rounds, 5000 + count * 100 + rounds);
      expect(endState.phase).toBe('GAME_OVER');
      const scores = wingspanGame.getScores(endState);
      expect(scores).toHaveLength(count);
      expect(scores[0]!.rank).toBe(1);
      for (const p of endState.players) {
        expect(p.roundGoalPoints).toHaveLength(rounds);
        expect(p.actionCubesRemaining).toBe(0);
      }
    }
  });

  it('supports 5-bird habitat trade bonus, exposes birdDiscardCount, skips predator_die at 0 outside dice, and fires pink lay_eggs only on Grassland actions', () => {
    const rng = new SeededRNG(4111);
    let cur = wingspanGame.setup(makeSeats(2), { totalRounds: 2 }, rng);
    for (const p of cur.players) {
      cur = wingspanGame.applyAction(cur, p.id, wingspanGame.botAction(cur, p.id, rng)!, rng).state;
    }

    const dummyBird = BIRD_DECK[0]!;
    const avocet = BIRD_DECK.find((b) => b.pinkTrigger === 'lay_eggs')!;
    const predatorBird = BIRD_DECK.find((b) => b.powerEffect?.kind === 'predator_die')!;
    const eggBird = BIRD_DECK.find((b) => b.powerEffect?.kind === 'lay_eggs')!;

    cur = {
      ...cur,
      turnIndex: 0,
      birdfeeder: ['seed', 'fruit', 'fish', 'rodent', 'invertebrate'], // all 5 dice inside -> 0 outside
      players: [
        {
          ...cur.players[0]!,
          food: { invertebrate: 2, seed: 2, fish: 2, fruit: 2, rodent: 2 },
          habitats: {
            forest: [
              { card: predatorBird, eggs: 0, cachedFood: 0, tuckedCards: 0 },
              { card: dummyBird, eggs: 0, cachedFood: 0, tuckedCards: 0 },
              { card: dummyBird, eggs: 0, cachedFood: 0, tuckedCards: 0 },
              { card: dummyBird, eggs: 0, cachedFood: 0, tuckedCards: 0 },
              { card: dummyBird, eggs: 0, cachedFood: 0, tuckedCards: 0 },
            ],
            grassland: [{ card: eggBird, eggs: 2, cachedFood: 0, tuckedCards: 0 }],
            wetland: [],
          },
        },
        {
          ...cur.players[1]!,
          habitats: {
            forest: [],
            grassland: [{ card: avocet, eggs: 0, cachedFood: 0, tuckedCards: 0 }],
            wetland: [],
          },
        },
      ],
    };

    expect(wingspanGame.maskState(cur, 'p1').birdDiscardCount).toBe(cur.birdDiscard.length);

    // 5-bird column supports +1 trade bonus
    expect(
      wingspanGame.validateAction(cur, 'p1', {
        type: 'ACTIVATE_HABITAT',
        habitat: 'forest',
        tradeBonus: true,
        tradeCardId: cur.players[0]!.hand[0]!.id,
      }).ok,
    ).toBe(true);

    // Activating Forest when all 5 dice are in feeder -> 0 dice outside -> predator_die caches 0
    cur = wingspanGame.applyAction(cur, 'p1', { type: 'ACTIVATE_HABITAT', habitat: 'forest' }, rng).state;
    expect(cur.pendingStep?.kind).toBe('PICK_FEEDER_DICE');
    cur = wingspanGame.applyAction(cur, 'p1', { type: 'SKIP_STEP' }, rng).state;
    expect(cur.players[0]!.habitats.forest[0]!.cachedFood).toBe(0);

    // P2 skips turn back to P1
    cur = wingspanGame.applyAction(cur, 'p2', { type: 'ACTIVATE_HABITAT', habitat: 'wetland' }, rng).state;
    while (cur.phase === 'RESOLVING' && cur.pendingStep) {
      cur = wingspanGame.applyAction(cur, 'p2', { type: 'SKIP_STEP' }, rng).state;
    }

    // P1 activates Grassland -> pink lay_eggs MUST trigger on P2's American Avocet!
    expect(cur.turnIndex).toBe(0);
    cur = wingspanGame.applyAction(cur, 'p1', { type: 'ACTIVATE_HABITAT', habitat: 'grassland' }, rng).state;
    expect(cur.players[1]!.habitats.grassland[0]!.eggs).toBe(1);
  });

  it('respects nestFilter on pink lay_eggs powers', () => {
    const rng = new SeededRNG(4222);
    let cur = wingspanGame.setup(makeSeats(2), { totalRounds: 2 }, rng);
    for (const p of cur.players) {
      cur = wingspanGame.applyAction(cur, p.id, wingspanGame.botAction(cur, p.id, rng)!, rng).state;
    }

    const baseAvocet = BIRD_DECK.find((b) => b.pinkTrigger === 'lay_eggs')!;
    const filteredAvocet = {
      ...baseAvocet,
      nest: 'bowl' as const,
      powerEffect: { kind: 'lay_eggs' as const, count: 1, nestFilter: 'cavity' as const },
    };
    const cavityBird = BIRD_DECK.find((b) => b.nest === 'cavity')!;

    cur = {
      ...cur,
      turnIndex: 0,
      players: [
        cur.players[0]!,
        {
          ...cur.players[1]!,
          habitats: {
            forest: [{ card: cavityBird, eggs: 0, cachedFood: 0, tuckedCards: 0 }],
            grassland: [{ card: filteredAvocet, eggs: 0, cachedFood: 0, tuckedCards: 0 }],
            wetland: [],
          },
        },
      ],
    };

    const next = wingspanGame.applyAction(
      cur,
      'p1',
      { type: 'ACTIVATE_HABITAT', habitat: 'grassland' },
      rng,
    ).state;
    expect(next.players[1]!.habitats.grassland[0]!.eggs).toBe(0);
    expect(next.players[1]!.habitats.forest[0]!.eggs).toBe(1);
  });
});
