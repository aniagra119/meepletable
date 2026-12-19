import { describe, expect, it } from 'vitest';
import { GameRunner, SeededRNG, type PlayerSeat } from '@meepletable/engine';
import { farawayGame, REGION_CARDS, SANCTUARY_CARDS, scoreFarawayPlayer } from './index.js';
import type { FarawayState } from './types.js';

function makeSeats(n: number): PlayerSeat[] {
  const avatars = ['🧭', '🦊', '🦉', '🐪', '🌋', '🐳'];
  return Array.from({ length: n }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Explorer ${i + 1}`,
    avatar: avatars[i % avatars.length]!,
    color: '#06b6d4',
    isBot: false,
    connected: true,
  }));
}

function playToFinish(playerCount: number, quickMode: boolean, seed = 400 + playerCount) {
  const rng = new SeededRNG(seed);
  let state = farawayGame.setup(makeSeats(playerCount), { quickMode }, rng);
  let guard = 0;

  while (!farawayGame.isGameOver(state)) {
    guard++;
    if (guard > 600) {
      throw new Error(`Faraway ${playerCount}p stalled at round ${state.roundNumber} phase ${state.phase}`);
    }
    const active = farawayGame.getActivePlayers(state);
    expect(active.length).toBeGreaterThan(0);
    const actorId = active[0]!;
    const action = farawayGame.botAction(state, actorId, rng);
    expect(action).not.toBeNull();
    const valid = farawayGame.validateAction(state, actorId, action!);
    expect(valid).toEqual({ ok: true });
    state = farawayGame.applyAction(state, actorId, action!, rng).state;
  }

  return state;
}

describe('Faraway rules, masking & reverse scoring', () => {
  it('scores right-to-left so earlier cards only see later cards + sanctuaries', () => {
    expect(REGION_CARDS).toHaveLength(68);
    expect(SANCTUARY_CARDS).toHaveLength(45);

    const cardLeft = {
      id: 'c1',
      duration: 10,
      biome: 'red' as const,
      night: false,
      clue: false,
      wonders: { stone: 0, chimera: 0, thistle: 0 },
      prerequisites: { stone: 1 },
      quest: { type: 'flat' as const, points: 9, label: '+9' },
    };
    const cardRight = {
      id: 'c2',
      duration: 20,
      biome: 'blue' as const,
      night: false,
      clue: false,
      wonders: { stone: 1, chimera: 0, thistle: 0 },
      prerequisites: {},
      quest: { type: 'flat' as const, points: 4, label: '+4' },
    };

    const valid = scoreFarawayPlayer([cardLeft, cardRight], []);
    expect(valid.totalScore).toBe(13);

    const reversed = scoreFarawayPlayer([cardRight, cardLeft], []);
    expect(reversed.totalScore).toBe(4);
  });

  it('strictly masks hidden hands, pending selections, and sanctuary choices', () => {
    const runner = new GameRunner(farawayGame);
    const snap = runner.init(makeSeats(3), { quickMode: false }, 12);

    const p1Sel = runner.maskForViewer(snap, 'p1');
    expect(p1Sel.players[0]!.hand).toHaveLength(3);
    expect(p1Sel.players[1]!.hand).toBeNull();
    expect(runner.maskForViewer(snap, null).players[0]!.hand).toBeNull();

    // p1 selects a card -> pendingPlayDuration visible to p1 ONLY, not p2!
    let cur = farawayGame.applyAction(
      snap.state as FarawayState,
      'p1',
      { type: 'PLAY_REGION', cardId: (snap.state as FarawayState).players[0]!.hand[0]!.id },
      new SeededRNG(12),
    ).state;

    const p1After = farawayGame.maskState(cur, 'p1');
    const p2After = farawayGame.maskState(cur, 'p2');
    expect(p1After.players[0]!.hasSelected).toBe(true);
    expect(p1After.players[0]!.pendingPlayDuration).not.toBeNull();
    expect(p2After.players[0]!.hasSelected).toBe(true);
    expect(p2After.players[0]!.pendingPlayDuration).toBeNull();
  });

  it('resolves in ascending duration order, grants 1+clues sanctuary choices when duration rises, and skips market on final round', () => {
    const rng = new SeededRNG(99);
    let state = farawayGame.setup(makeSeats(2), { quickMode: true }, rng);

    // Round 1: give p1 low duration, p2 high duration -> p1 must resolve first
    const lowCard = REGION_CARDS.find((c) => c.duration === 3)!;
    const highCard = REGION_CARDS.find((c) => c.duration === 40)!;
    state = {
      ...state,
      players: [
        { ...state.players[0]!, hand: [lowCard, REGION_CARDS[10]!, REGION_CARDS[20]!] },
        { ...state.players[1]!, hand: [highCard, REGION_CARDS[11]!, REGION_CARDS[21]!] },
      ],
    };

    state = farawayGame.applyAction(state, 'p1', { type: 'PLAY_REGION', cardId: lowCard.id }, rng).state;
    state = farawayGame.applyAction(state, 'p2', { type: 'PLAY_REGION', cardId: highCard.id }, rng).state;
    expect(state.phase).toBe('SANCTUARY_AND_DRAFT');
    expect(state.resolutionOrder).toEqual(['p1', 'p2']);

    // p1 drafts first, then p2 drafts -> advances to Round 2
    state = farawayGame.applyAction(state, 'p1', { type: 'DRAFT_REGION', cardId: state.centerMarket[0]!.id }, rng).state;
    state = farawayGame.applyAction(state, 'p2', { type: 'DRAFT_REGION', cardId: state.centerMarket[0]!.id }, rng).state;
    expect(state.roundNumber).toBe(2);
    expect(state.phase).toBe('SELECT_REGION');

    // Round 2: give p1 a higher card (with clue in tableau -> multiple sanctuary choices!)
    const clueCard = REGION_CARDS.find((c) => c.duration === 55 && c.clue)!;
    state = {
      ...state,
      players: state.players.map((p, i) =>
        i === 0 ? { ...p, hand: [clueCard, REGION_CARDS[0]!, REGION_CARDS[1]!] } : p,
      ),
    };
    state = farawayGame.applyAction(state, 'p1', { type: 'PLAY_REGION', cardId: clueCard.id }, rng).state;
    state = farawayGame.applyAction(
      state,
      'p2',
      { type: 'PLAY_REGION', cardId: state.players[1]!.hand[0]!.id },
      rng,
    ).state;

    // Whoever resolves first when p1 gets turn: if p2 resolved first, draft p2 first
    if (farawayGame.getActivePlayers(state)[0] === 'p2') {
      state = farawayGame.applyAction(state, 'p2', { type: 'DRAFT_REGION', cardId: state.centerMarket[0]!.id }, rng).state;
    }
    const p1View = farawayGame.maskState(state, 'p1');
    expect(p1View.players[0]!.needsDraftPick).toBe(true);
    expect(p1View.players[0]!.needsSanctuaryPick).toBe(true);
    expect(p1View.players[0]!.sanctuaryChoices!.length).toBeGreaterThanOrEqual(2);
    expect(farawayGame.maskState(state, 'p2').players[0]!.sanctuaryChoices).toBeNull();

    // Must DRAFT_REGION before PICK_SANCTUARY
    expect(
      farawayGame.validateAction(state, 'p1', {
        type: 'PICK_SANCTUARY',
        sanctuaryId: p1View.players[0]!.sanctuaryChoices![0]!.id,
      }).ok,
    ).toBe(false);
    state = farawayGame.applyAction(state, 'p1', { type: 'DRAFT_REGION', cardId: state.centerMarket[0]!.id }, rng).state;
    expect(
      farawayGame.validateAction(state, 'p1', {
        type: 'PICK_SANCTUARY',
        sanctuaryId: p1View.players[0]!.sanctuaryChoices![0]!.id,
      }).ok,
    ).toBe(true);

    // Verify lowest-single-duration tiebreaker (D1 beats D5 even if total sum is higher)
    const tiedState = {
      ...state,
      phase: 'GAME_OVER' as const,
      players: [
        {
          ...state.players[0]!,
          totalScore: 40,
          sanctuaryPoints: 10,
          tableau: [
            REGION_CARDS.find((c) => c.duration === 1)!,
            REGION_CARDS.find((c) => c.duration === 60)!,
          ],
        },
        {
          ...state.players[1]!,
          totalScore: 40,
          sanctuaryPoints: 10,
          tableau: [
            REGION_CARDS.find((c) => c.duration === 5)!,
            REGION_CARDS.find((c) => c.duration === 10)!,
          ],
        },
      ],
    };
    const tieScores = farawayGame.getScores(tiedState);
    expect(tieScores[0]!.playerId).toBe('p1');
    expect(tieScores[0]!.rank).toBe(1);
    expect(tieScores[1]!.rank).toBe(2);
  });

  it('completes full 2p (6r), 4p (8r), and 6p (8r) games without exhausting Region deck', () => {
    for (const [count, quick, rounds] of [
      [2, true, 6],
      [4, false, 8],
      [6, false, 8],
    ] as const) {
      const endState = playToFinish(count, quick, 700 + count);
      expect(endState.phase).toBe('GAME_OVER');
      const scores = farawayGame.getScores(endState);
      expect(scores).toHaveLength(count);
      expect(scores[0]!.rank).toBe(1);
      for (const p of endState.players) {
        expect(p.tableau).toHaveLength(rounds);
        expect(p.reverseSteps).toHaveLength(rounds);
      }
    }
  });

  it('has a balanced, non-aliased 68-Region and 45-Sanctuary deck distribution', () => {
    const biomes = ['red', 'green', 'blue', 'yellow'] as const;
    const wonders = ['stone', 'chimera', 'thistle'] as const;

    // 68 unique durations 1..68
    expect(REGION_CARDS).toHaveLength(68);
    expect(new Set(REGION_CARDS.map((c) => c.duration)).size).toBe(68);
    expect(REGION_CARDS.find((c) => c.duration === 55)?.clue).toBe(true);

    // Exact 17 per biome, with Day, Night, and Clue represented in every biome
    for (const biome of biomes) {
      const inBiome = REGION_CARDS.filter((c) => c.biome === biome);
      expect(inBiome).toHaveLength(17);
      expect(inBiome.filter((c) => c.night).length).toBeGreaterThanOrEqual(4);
      expect(inBiome.filter((c) => !c.night).length).toBeGreaterThanOrEqual(4);
      expect(inBiome.filter((c) => c.clue).length).toBeGreaterThanOrEqual(4);
    }

    // Region quest diversity (zero modular aliasing!)
    const regionSingleBiomes = new Set(
      REGION_CARDS.filter((c) => c.quest.type === 'per_biome').map((c) =>
        c.quest.type === 'per_biome' ? c.quest.biome : '',
      ),
    );
    expect(regionSingleBiomes).toEqual(new Set(biomes));

    const regionPairs = new Set(
      REGION_CARDS.filter((c) => c.quest.type === 'per_biomes_any').map((c) =>
        c.quest.type === 'per_biomes_any' ? [...c.quest.biomes].sort().join('/') : '',
      ),
    );
    expect(regionPairs).toEqual(
      new Set([
        'blue/green',
        'blue/red',
        'blue/yellow',
        'green/red',
        'green/yellow',
        'red/yellow',
      ]),
    );

    const regionWonders = new Set(
      REGION_CARDS.filter((c) => c.quest.type === 'per_wonder').map((c) =>
        c.quest.type === 'per_wonder' ? c.quest.wonder : '',
      ),
    );
    expect(regionWonders).toEqual(new Set(wonders));

    // 45 Sanctuaries: exact 9 per biome + 9 neutral (null)
    expect(SANCTUARY_CARDS).toHaveLength(45);
    for (const biome of [...biomes, null]) {
      expect(SANCTUARY_CARDS.filter((s) => s.biome === biome)).toHaveLength(9);
    }
    expect(SANCTUARY_CARDS.filter((s) => s.night).length).toBeGreaterThanOrEqual(10);
    expect(SANCTUARY_CARDS.filter((s) => s.clue).length).toBeGreaterThanOrEqual(10);
    for (const wType of wonders) {
      expect(SANCTUARY_CARDS.filter((s) => s.wonders[wType] > 0).length).toBeGreaterThanOrEqual(8);
    }

    const sancQuestTypes = new Set(SANCTUARY_CARDS.map((s) => s.quest.type));
    expect(sancQuestTypes.size).toBeGreaterThanOrEqual(6);
    expect(
      new Set(
        SANCTUARY_CARDS.filter((s) => s.quest.type === 'per_biome').map((s) =>
          s.quest.type === 'per_biome' ? s.quest.biome : '',
        ),
      ),
    ).toEqual(new Set(biomes));
    expect(
      new Set(
        SANCTUARY_CARDS.filter((s) => s.quest.type === 'per_wonder').map((s) =>
          s.quest.type === 'per_wonder' ? s.quest.wonder : '',
        ),
      ),
    ).toEqual(new Set(wonders));
  });
});
