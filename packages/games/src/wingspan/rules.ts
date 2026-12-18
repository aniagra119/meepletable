import {
  drawFromDeck,
  nextIndex,
  rankScores,
  type GameDefinition,
  type GameScore,
  type PlayerSeat,
  type SeededRNG,
} from '@meepletable/engine';
import {
  BIRD_DECK,
  BONUS_CARDS,
  CUBES_PER_ROUND,
  DIE_FACES,
  EGG_COST_BY_COL,
  evaluateBonusCard,
  evaluateRoundGoalMetric,
  FOOD_TYPES,
  FOREST_YIELD,
  GRASSLAND_YIELD,
  ROUND_GOALS,
  starterFood,
  WETLAND_YIELD,
} from './data.js';
import type {
  BirdCard,
  BirdPowerEffect,
  DieFace,
  FoodCostSlot,
  FoodSupply,
  FoodType,
  Habitat,
  NestType,
  PendingStep,
  PlacedBird,
  WingspanAction,
  WingspanOptions,
  WingspanPlayerState,
  WingspanState,
  WingspanView,
} from './types.js';

function rollFeeder(rng: SeededRNG): DieFace[] {
  return Array.from({ length: 5 }, () => rng.pick(DIE_FACES));
}

export function canRerollBirdfeeder(feeder: readonly DieFace[]): boolean {
  if (feeder.length === 0) return true;
  if (feeder.length === 1) return true;
  return feeder.every((d) => d === feeder[0]);
}

function dieMatchesFood(die: DieFace, food: FoodType): boolean {
  if (die === 'invertebrate_or_seed') {
    return food === 'invertebrate' || food === 'seed';
  }
  return die === food;
}

function totalFood(f: FoodSupply): number {
  return f.invertebrate + f.seed + f.fish + f.fruit + f.rodent;
}

function totalEggsForPlayer(p: WingspanPlayerState): number {
  return (['forest', 'grassland', 'wetland'] as Habitat[]).reduce(
    (sum, h) => sum + p.habitats[h].reduce((s, b) => s + b.eggs, 0),
    0,
  );
}

function remainingEggCapacity(p: WingspanPlayerState, nestFilter?: NestType): number {
  let cap = 0;
  for (const h of ['forest', 'grassland', 'wetland'] as Habitat[]) {
    for (const b of p.habitats[h]) {
      if (!nestFilter || b.card.nest === nestFilter || b.card.nest === 'star') {
        cap += Math.max(0, b.card.eggLimit - b.eggs);
      }
    }
  }
  return cap;
}

export function canPayBirdFood(
  supply: FoodSupply,
  costSlots: readonly FoodCostSlot[],
  foodSpent: readonly FoodType[],
): { ok: true } | { ok: false; error: string } {
  const counts = { ...supply };
  const spent = { invertebrate: 0, seed: 0, fish: 0, fruit: 0, rodent: 0 };
  for (const f of foodSpent) {
    if (counts[f] <= 0) return { ok: false, error: `Not enough ${f} in supply` };
    counts[f] -= 1;
    spent[f] += 1;
  }

  // First match specific slots 1-for-1
  let unmatchedSpecific = 0;
  let wildSlots = 0;
  for (const slot of costSlots) {
    if (slot === 'wild') {
      wildSlots += 1;
    } else if (spent[slot] > 0) {
      spent[slot] -= 1;
    } else {
      unmatchedSpecific += 1;
    }
  }

  const remainingSpent =
    spent.invertebrate + spent.seed + spent.fish + spent.fruit + spent.rodent;
  const needed = wildSlots + unmatchedSpecific * 2;
  if (remainingSpent !== needed) {
    return {
      ok: false,
      error: `Food payment does not match cost (supports 2-for-1 wild substitution)`,
    };
  }
  return { ok: true };
}

function drawBirdFromDeck(
  state: WingspanState,
  rng: SeededRNG,
): { card: BirdCard | null; state: WingspanState } {
  let birdDeck = state.birdDeck;
  let birdDiscard = state.birdDiscard;
  if (birdDeck.length === 0 && birdDiscard.length > 0) {
    birdDeck = rng.shuffle(birdDiscard);
    birdDiscard = [];
  }
  if (birdDeck.length === 0) return { card: null, state };
  const { drawn, rest } = drawFromDeck(birdDeck, 1);
  return { card: drawn[0]!, state: { ...state, birdDeck: rest, birdDiscard } };
}

function refillBirdTray(state: WingspanState, rng: SeededRNG): WingspanState {
  let next = state;
  const tray = [...next.birdTray];
  while (tray.length < 3) {
    const res = drawBirdFromDeck(next, rng);
    next = res.state;
    if (!res.card) break;
    tray.push(res.card);
  }
  return { ...next, birdTray: tray };
}

function scoreRoundGoal(state: WingspanState): WingspanState {
  const goal = state.roundGoals[state.roundNumber - 1];
  if (!goal) return state;

  const roundPtsByRank = [
    [4, 1, 0],
    [5, 2, 1],
    [6, 3, 2],
    [7, 4, 3],
  ][Math.min(3, state.roundNumber - 1)]!;

  const entries = state.players.map((p) => ({
    id: p.id,
    val: evaluateRoundGoalMetric(goal.metricId, p),
  }));
  entries.sort((a, b) => b.val - a.val);

  const awarded = new Map<string, number>();
  let idx = 0;
  while (idx < entries.length) {
    const curVal = entries[idx]!.val;
    if (curVal === 0) {
      awarded.set(entries[idx]!.id, 0);
      idx++;
      continue;
    }
    let end = idx + 1;
    while (end < entries.length && entries[end]!.val === curVal) end++;
    const tieCount = end - idx;
    let pool = 0;
    for (let r = idx; r < end; r++) {
      pool += roundPtsByRank[r] ?? 0;
    }
    const share = Math.floor(pool / tieCount);
    for (let r = idx; r < end; r++) {
      awarded.set(entries[r]!.id, share);
    }
    idx = end;
  }

  const players = state.players.map((p) => ({
    ...p,
    roundGoalPoints: [...p.roundGoalPoints, awarded.get(p.id) ?? 0],
  }));
  return { ...state, players };
}

function advanceTurnOrRound(state: WingspanState, rng: SeededRNG): WingspanState {
  const cleared: WingspanState = {
    ...state,
    pendingStep: null,
    brownQueue: [],
    activeHabitatTurn: null,
  };

  // Refill bird tray at the end of a turn (official Wingspan rule)
  const refilled = refillBirdTray(cleared, rng);

  // Check if all players spent all action cubes this round
  const anyCubesLeft = refilled.players.some((p) => p.actionCubesRemaining > 0);
  if (!anyCubesLeft) {
    const withGoal = scoreRoundGoal(refilled);
    if (withGoal.roundNumber >= withGoal.totalRounds) {
      return { ...withGoal, phase: 'GAME_OVER' };
    }
    const nextRound = withGoal.roundNumber + 1;
    const cubes = CUBES_PER_ROUND[nextRound - 1] ?? 5;
    const nextFirst = nextIndex(withGoal.firstPlayerIndex, withGoal.players.length);
    const players = withGoal.players.map((p, idx) => ({
      ...p,
      actionCubesRemaining: cubes,
      // Pink powers reset only when each player's own turn starts (not globally on round end)
      pinkUsedThisCycle: idx === nextFirst ? {} : p.pinkUsedThisCycle,
    }));
    // Clear and refill bird tray at end of round
    const discardedTray = [...withGoal.birdDiscard, ...withGoal.birdTray];
    const resetTrayState: WingspanState = {
      ...withGoal,
      players,
      roundNumber: nextRound,
      firstPlayerIndex: nextFirst,
      turnIndex: nextFirst,
      phase: 'TURN',
      birdTray: [],
      birdDiscard: discardedTray,
    };
    return refillBirdTray(resetTrayState, rng);
  }

  // Find next player with cubes remaining
  let nextIdx = nextIndex(refilled.turnIndex, refilled.players.length);
  for (let i = 0; i < refilled.players.length; i++) {
    if (refilled.players[nextIdx]!.actionCubesRemaining > 0) break;
    nextIdx = nextIndex(nextIdx, refilled.players.length);
  }

  // Reset pink power usage for the player starting their new turn
  const players = refilled.players.map((p, idx) =>
    idx === nextIdx ? { ...p, pinkUsedThisCycle: {} } : p,
  );

  return {
    ...refilled,
    players,
    turnIndex: nextIdx,
    phase: 'TURN',
  };
}

function triggerPinkPowers(
  state: WingspanState,
  triggerActorId: string,
  triggerKind: 'play_bird' | 'lay_eggs' | 'predator',
  habitatPlayed?: Habitat,
): WingspanState {
  let players = state.players;
  for (let i = 0; i < players.length; i++) {
    const initialP = players[i]!;
    if (initialP.id === triggerActorId) continue;
    for (const h of ['forest', 'grassland', 'wetland'] as Habitat[]) {
      for (const b of initialP.habitats[h]) {
        const curP = players[i]!;
        if (b.card.powerColor !== 'pink' || !b.card.powerEffect || !b.card.pinkTrigger) continue;
        if (curP.pinkUsedThisCycle[b.card.id]) continue;
        let matches = false;
        switch (b.card.pinkTrigger) {
          case 'play_bird_any':
            matches = triggerKind === 'play_bird';
            break;
          case 'play_bird_grassland':
            matches = triggerKind === 'play_bird' && habitatPlayed === 'grassland';
            break;
          case 'play_bird_wetland':
            matches = triggerKind === 'play_bird' && habitatPlayed === 'wetland';
            break;
          case 'lay_eggs':
            matches = triggerKind === 'lay_eggs';
            break;
          case 'predator':
            matches = triggerKind === 'predator';
            break;
        }

        if (matches) {
          if (b.card.powerEffect.kind === 'gain_food_supply') {
            const f = b.card.powerEffect.food;
            const c = b.card.powerEffect.count;
            players = players.map((pl, idx) =>
              idx === i
                ? {
                    ...pl,
                    food: { ...pl.food, [f]: pl.food[f] + c },
                    pinkUsedThisCycle: { ...pl.pinkUsedThisCycle, [b.card.id]: true },
                  }
                : pl,
            );
          } else if (b.card.powerEffect.kind === 'lay_eggs') {
            // Auto-place 1 egg on the first available bird with space
            let placed = false;
            const nextHabitats = { ...curP.habitats };
            for (const hh of ['forest', 'grassland', 'wetland'] as Habitat[]) {
              nextHabitats[hh] = nextHabitats[hh].map((bird) => {
                if (!placed && bird.eggs < bird.card.eggLimit) {
                  placed = true;
                  return { ...bird, eggs: bird.eggs + 1 };
                }
                return bird;
              });
            }
            if (placed) {
              players = players.map((pl, idx) =>
                idx === i
                  ? {
                      ...pl,
                      habitats: nextHabitats,
                      pinkUsedThisCycle: { ...pl.pinkUsedThisCycle, [b.card.id]: true },
                    }
                  : pl,
              );
            }
          }
        }
      }
    }
  }
  return { ...state, players };
}

function executePowerEffect(
  state: WingspanState,
  playerId: string,
  habitat: Habitat,
  slotIndex: number,
  birdName: string,
  effect: BirdPowerEffect,
  rng: SeededRNG,
): { state: WingspanState; step: PendingStep | null; note: string } {
  const pIdx = state.players.findIndex((p) => p.id === playerId);
  const player = state.players[pIdx]!;

  switch (effect.kind) {
    case 'gain_food_supply': {
      const players = state.players.map((p, i) =>
        i === pIdx
          ? { ...p, food: { ...p.food, [effect.food]: p.food[effect.food] + effect.count } }
          : p,
      );
      return {
        state: { ...state, players },
        step: null,
        note: `${birdName}: +${effect.count} ${effect.food}`,
      };
    }
    case 'all_gain_food_supply': {
      const players = state.players.map((p) => ({
        ...p,
        food: { ...p.food, [effect.food]: p.food[effect.food] + 1 },
      }));
      return {
        state: { ...state, players },
        step: null,
        note: `${birdName}: all players +1 ${effect.food}`,
      };
    }
    case 'gain_food_feeder': {
      const feeder = state.birdfeeder.length > 0 ? state.birdfeeder : rollFeeder(rng);
      const hasMatch =
        !effect.allowed ||
        feeder.some((d) => effect.allowed!.some((f) => dieMatchesFood(d, f)));
      if (!hasMatch && !canRerollBirdfeeder(feeder)) {
        return {
          state: { ...state, birdfeeder: feeder },
          step: null,
          note: `${birdName}: no matching die in feeder`,
        };
      }
      return {
        state: { ...state, birdfeeder: feeder },
        step: {
          kind: 'PICK_FEEDER_DICE',
          playerId,
          remaining: effect.count,
          allowed: effect.allowed,
          sourceLabel: birdName,
        },
        note: `${birdName}: pick food from feeder`,
      };
    }
    case 'lay_eggs': {
      const cap = remainingEggCapacity(player, effect.nestFilter);
      if (cap === 0) {
        return { state, step: null, note: `${birdName}: no egg capacity` };
      }
      return {
        state,
        step: {
          kind: 'LAY_EGGS',
          playerId,
          remaining: Math.min(effect.count, cap),
          nestFilter: effect.nestFilter,
          sourceLabel: birdName,
        },
        note: `${birdName}: lay eggs`,
      };
    }
    case 'draw_cards': {
      const totalAvailable =
        state.birdTray.length + state.birdDeck.length + state.birdDiscard.length;
      if (totalAvailable === 0) {
        return { state, step: null, note: `${birdName}: no cards available to draw` };
      }
      return {
        state,
        step: {
          kind: 'DRAW_CARDS',
          playerId,
          remaining: effect.count,
          sourceLabel: birdName,
        },
        note: `${birdName}: draw ${effect.count} card(s) from Tray or Deck`,
      };
    }
    case 'draw_and_discard': {
      let next = state;
      const drawn: BirdCard[] = [];
      for (let i = 0; i < effect.draw; i++) {
        const res = drawBirdFromDeck(next, rng);
        next = res.state;
        if (res.card) drawn.push(res.card);
      }
      if (drawn.length <= effect.keep) {
        const players = next.players.map((p, i) =>
          i === pIdx ? { ...p, hand: [...p.hand, ...drawn] } : p,
        );
        return {
          state: { ...next, players },
          step: null,
          note: `${birdName}: drew ${drawn.length}`,
        };
      }
      return {
        state: next,
        step: {
          kind: 'KEEP_DRAWN_CARDS',
          playerId,
          drawn,
          keepCount: effect.keep,
          sourceLabel: birdName,
        },
        note: `${birdName}: keep ${effect.keep} of ${drawn.length}`,
      };
    }
    case 'tuck_from_hand_draw': {
      if (player.hand.length === 0) {
        return { state, step: null, note: `${birdName}: no cards in hand to tuck` };
      }
      return {
        state,
        step: {
          kind: 'OPTIONAL_TUCK',
          playerId,
          habitat,
          slotIndex,
          reward: 'draw',
          rewardCount: effect.draw,
          sourceLabel: birdName,
        },
        note: `${birdName}: optional tuck to draw`,
      };
    }
    case 'tuck_from_hand_egg': {
      if (player.hand.length === 0) {
        return { state, step: null, note: `${birdName}: no cards in hand to tuck` };
      }
      return {
        state,
        step: {
          kind: 'OPTIONAL_TUCK',
          playerId,
          habitat,
          slotIndex,
          reward: 'egg',
          rewardCount: effect.eggs,
          sourceLabel: birdName,
        },
        note: `${birdName}: optional tuck to lay egg`,
      };
    }
    case 'predator_wingspan': {
      const res = drawBirdFromDeck(state, rng);
      let next = res.state;
      if (!res.card) return { state: next, step: null, note: `${birdName}: deck empty` };
      if (res.card.wingspanCm < effect.maxWingspanCm) {
        const players = next.players.map((p, i) =>
          i === pIdx
            ? {
                ...p,
                habitats: {
                  ...p.habitats,
                  [habitat]: p.habitats[habitat].map((b, idx) =>
                    idx === slotIndex ? { ...b, tuckedCards: b.tuckedCards + 1 } : b,
                  ),
                },
              }
            : p,
        );
        next = triggerPinkPowers({ ...next, players }, playerId, 'predator');
        return {
          state: next,
          step: null,
          note: `${birdName} hunted ${res.card.name} (${res.card.wingspanCm}cm) — tucked!`,
        };
      }
      return {
        state: { ...next, birdDiscard: [...next.birdDiscard, res.card] },
        step: null,
        note: `${birdName} missed ${res.card.name} (${res.card.wingspanCm}cm)`,
      };
    }
    case 'predator_die': {
      const outsideCount = 5 - state.birdfeeder.length;
      if (outsideCount <= 0) {
        return {
          state,
          step: null,
          note: `${birdName}: no dice outside birdfeeder`,
        };
      }
      let hit = false;
      for (let i = 0; i < outsideCount; i++) {
        const face = rng.pick(DIE_FACES);
        if (dieMatchesFood(face, effect.targetFood)) hit = true;
      }
      if (!hit) {
        return {
          state,
          step: null,
          note: `${birdName}: rolled ${outsideCount} dice — no ${effect.targetFood}`,
        };
      }
      const players = state.players.map((p, i) =>
        i === pIdx
          ? {
              ...p,
              habitats: {
                ...p.habitats,
                [habitat]: p.habitats[habitat].map((b, idx) =>
                  idx === slotIndex ? { ...b, cachedFood: b.cachedFood + 1 } : b,
                ),
              },
            }
          : p,
      );
      const next = triggerPinkPowers({ ...state, players }, playerId, 'predator');
      return {
        state: next,
        step: null,
        note: `${birdName}: caught & cached 1 ${effect.targetFood}!`,
      };
    }
  }
}

function advanceBrownQueue(state: WingspanState, rng: SeededRNG): WingspanState {
  let current = state;
  while (current.brownQueue.length > 0) {
    const [head, ...rest] = current.brownQueue;
    current = { ...current, brownQueue: rest };
    const player = current.players[current.turnIndex]!;
    const placed = player.habitats[head!.habitat][head!.slotIndex];
    if (!placed || placed.card.powerColor !== 'brown' || !placed.card.powerEffect) continue;

    const res = executePowerEffect(
      current,
      player.id,
      head!.habitat,
      head!.slotIndex,
      placed.card.name,
      placed.card.powerEffect,
      rng,
    );
    current = { ...res.state, lastEventText: res.note };
    if (res.step) {
      return { ...current, phase: 'RESOLVING', pendingStep: res.step };
    }
  }
  return advanceTurnOrRound(current, rng);
}

export const wingspanGame: GameDefinition<
  WingspanState,
  WingspanAction,
  WingspanView,
  WingspanOptions
> = {
  meta: {
    id: 'wingspan',
    name: 'Wingspan',
    tagline: 'Attract 65+ unique birds across Forest, Grassland & Wetland habitats',
    minPlayers: 1,
    maxPlayers: 5,
    estimatedMinutes: 60,
    complexity: 'Medium-Heavy',
    categories: ['Engine Building', 'Card Driven', 'Tableau Building'],
    supportsAsync: true,
    supportsTeams: false,
    accentColor: '#0ea5e9',
    rulesSummary: [
      'Start with 5 birds, 5 food (1 each), and 2 bonus cards — keep any combination of birds + remaining food totaling 5, plus 1 bonus card.',
      'Across 4 rounds (8, 7, 6, 5 turns), either Play a Bird (paying food & eggs) OR Activate a Habitat (Gain Food in Forest, Lay Eggs in Grassland, Draw Cards in Wetland).',
      'Activating a habitat triggers its column yield and then fires all brown bird powers in that row from right to left!',
      'Score Bird VP + Bonus Card VP + Round Goal rankings + 1 pt per Egg, Cached Food, and Tucked Card.',
    ],
  },
  defaultOptions: {
    totalRounds: 4,
  },
  optionFields: [
    {
      key: 'totalRounds',
      label: 'Game Length',
      type: 'select',
      options: [
        { value: 4, label: '4 Rounds (Full Game)' },
        { value: 2, label: '2 Rounds (Quick)' },
      ],
    },
  ],
  undoPolicy: 'until-hidden-reveal',

  setup(players: PlayerSeat[], options: WingspanOptions, rng: SeededRNG): WingspanState {
    let birdDeck = rng.shuffle(BIRD_DECK);
    let bonusDeck = rng.shuffle(BONUS_CARDS);
    const totalRounds = options.totalRounds || 4;
    const roundGoals = rng.shuffle(ROUND_GOALS).slice(0, totalRounds);

    const { drawn: birdTray, rest: afterTray } = drawFromDeck(birdDeck, 3);
    birdDeck = afterTray;

    const playerStates: WingspanPlayerState[] = players.map((p) => {
      const { drawn: draftPool, rest: r1 } = drawFromDeck(birdDeck, 5);
      birdDeck = r1;
      const { drawn: bonusDraftPool, rest: r2 } = drawFromDeck(bonusDeck, 2);
      bonusDeck = r2;
      return {
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        color: p.color,
        hand: [],
        bonusCards: [],
        food: starterFood(),
        habitats: { forest: [], grassland: [], wetland: [] },
        actionCubesRemaining: CUBES_PER_ROUND[0],
        roundGoalPoints: [],
        pinkUsedThisCycle: {},
        draftPool,
        bonusDraftPool,
        draftDone: false,
      };
    });

    return {
      players: playerStates,
      roundNumber: 1,
      totalRounds,
      firstPlayerIndex: 0,
      turnIndex: 0,
      phase: 'OPENING_DRAFT',
      birdDeck,
      birdDiscard: [],
      birdTray,
      bonusDeck,
      birdfeeder: rollFeeder(rng),
      roundGoals,
      pendingStep: null,
      brownQueue: [],
      activeHabitatTurn: null,
      lastEventText: 'Opening Draft: choose starting birds, food, and bonus card.',
    };
  },

  getActivePlayers(state: WingspanState): string[] {
    if (state.phase === 'GAME_OVER') return [];
    if (state.phase === 'OPENING_DRAFT') {
      return state.players.filter((p) => !p.draftDone).map((p) => p.id);
    }
    if (state.phase === 'RESOLVING' && state.pendingStep) {
      return [state.pendingStep.playerId];
    }
    return [state.players[state.turnIndex]!.id];
  },

  validateAction(state: WingspanState, playerId: string, action: WingspanAction) {
    const player = state.players.find((p) => p.id === playerId);
    if (!player) return { ok: false, error: 'Player not found' };

    if (state.phase === 'OPENING_DRAFT') {
      if (action.type !== 'SUBMIT_OPENING_DRAFT') {
        return { ok: false, error: 'Must complete opening draft' };
      }
      if (player.draftDone) return { ok: false, error: 'Draft already submitted' };
      const kept = new Set(action.keepBirdIds);
      if (kept.size !== action.keepBirdIds.length) return { ok: false, error: 'Duplicate bird IDs' };
      for (const bid of kept) {
        if (!player.draftPool?.some((b) => b.id === bid)) {
          return { ok: false, error: 'Bird not in your opening pool' };
        }
      }
      if (action.discardFoods.length !== kept.size || new Set(action.discardFoods).size !== kept.size) {
        return {
          ok: false,
          error: `Must discard ${kept.size} distinct starting food(s) (keep ${5 - kept.size} food + ${kept.size} birds = 5)`,
        };
      }
      for (const f of action.discardFoods) {
        if (!FOOD_TYPES.includes(f) || player.food[f] <= 0) {
          return { ok: false, error: `Invalid food discard: ${String(f)}` };
        }
      }
      if (!player.bonusDraftPool?.some((b) => b.id === action.bonusCardId)) {
        return { ok: false, error: 'Invalid bonus card choice' };
      }
      return { ok: true };
    }

    if (state.phase === 'RESOLVING' && state.pendingStep) {
      const step = state.pendingStep;
      if (step.playerId !== playerId) return { ok: false, error: 'Waiting on another player step' };
      if (action.type === 'SKIP_STEP') {
        if (step.kind === 'KEEP_DRAWN_CARDS') {
          return { ok: false, error: 'Must choose cards to keep' };
        }
        return { ok: true };
      }

      if (step.kind === 'PICK_FEEDER_DICE') {
        if (action.type === 'REROLL_FEEDER') {
          return canRerollBirdfeeder(state.birdfeeder)
            ? { ok: true }
            : { ok: false, error: 'Can only reroll when feeder is empty or all dice match' };
        }
        if (action.type !== 'TAKE_FEEDER_DIE') return { ok: false, error: 'Pick a birdfeeder die' };
        const die = state.birdfeeder[action.dieIndex];
        if (!die) return { ok: false, error: 'Invalid die index' };
        const food = die === 'invertebrate_or_seed' ? action.asFood : die;
        if (die === 'invertebrate_or_seed' && food !== 'invertebrate' && food !== 'seed') {
          return { ok: false, error: 'Specify invertebrate or seed for dual die' };
        }
        if (step.allowed && !step.allowed.includes(food!)) {
          return { ok: false, error: `Die does not provide ${step.allowed.join(' or ')}` };
        }
        return { ok: true };
      }

      if (step.kind === 'LAY_EGGS') {
        if (action.type !== 'PLACE_EGGS') return { ok: false, error: 'Place eggs on birds' };
        const maxPossible = Math.min(step.remaining, remainingEggCapacity(player, step.nestFilter));
        if (action.targets.length !== maxPossible) {
          return { ok: false, error: `Must place ${maxPossible} egg(s)` };
        }
        const addedPerSlot = new Map<string, number>();
        for (const t of action.targets) {
          const placed = player.habitats[t.habitat][t.slotIndex];
          if (!placed) return { ok: false, error: 'No bird at target slot' };
          if (
            step.nestFilter &&
            placed.card.nest !== step.nestFilter &&
            placed.card.nest !== 'star'
          ) {
            return { ok: false, error: `Must lay on a ${step.nestFilter} nest` };
          }
          const key = `${t.habitat}:${t.slotIndex}`;
          const nextCount = placed.eggs + (addedPerSlot.get(key) ?? 0) + 1;
          if (nextCount > placed.card.eggLimit) {
            return { ok: false, error: `${placed.card.name} is at egg limit` };
          }
          addedPerSlot.set(key, (addedPerSlot.get(key) ?? 0) + 1);
        }
        return { ok: true };
      }

      if (step.kind === 'DRAW_CARDS') {
        if (action.type !== 'DRAW_BIRD_CARD') return { ok: false, error: 'Draw a bird card' };
        if (action.source === 'tray') {
          if (
            action.trayIndex === undefined ||
            action.trayIndex < 0 ||
            action.trayIndex >= state.birdTray.length
          ) {
            return { ok: false, error: 'Invalid tray slot' };
          }
        } else if (state.birdDeck.length === 0 && state.birdDiscard.length === 0) {
          return { ok: false, error: 'Bird deck is empty' };
        }
        return { ok: true };
      }

      if (step.kind === 'KEEP_DRAWN_CARDS') {
        if (action.type !== 'KEEP_CARDS') return { ok: false, error: 'Select cards to keep' };
        if (action.keepIds.length !== step.keepCount || new Set(action.keepIds).size !== step.keepCount) {
          return { ok: false, error: `Must keep exactly ${step.keepCount} card(s)` };
        }
        for (const id of action.keepIds) {
          if (!step.drawn.some((c) => c.id === id)) return { ok: false, error: 'Invalid card ID' };
        }
        return { ok: true };
      }

      if (step.kind === 'OPTIONAL_TUCK') {
        if (action.type !== 'TUCK_CARD') return { ok: false, error: 'Tuck a card or skip' };
        if (!player.hand.some((c) => c.id === action.cardId)) {
          return { ok: false, error: 'Card not in hand' };
        }
        return { ok: true };
      }
    }

    // TURN phase
    if (state.players[state.turnIndex]!.id !== playerId) {
      return { ok: false, error: 'Not your turn' };
    }
    if (player.actionCubesRemaining <= 0) {
      return { ok: false, error: 'No action cubes left this round' };
    }

    if (action.type === 'PLAY_BIRD') {
      const card = player.hand.find((c) => c.id === action.cardId);
      if (!card) return { ok: false, error: 'Bird not in hand' };
      if (!card.habitats.includes(action.habitat)) {
        return { ok: false, error: `${card.name} cannot live in ${action.habitat}` };
      }
      const col = player.habitats[action.habitat].length;
      if (col >= 5) return { ok: false, error: `${action.habitat} row is full (max 5 birds)` };

      const eggCost = EGG_COST_BY_COL[col]!;
      if (action.eggPayments.length !== eggCost) {
        return { ok: false, error: `Column ${col + 1} requires ${eggCost} egg(s)` };
      }
      if (totalEggsForPlayer(player) < eggCost) {
        return { ok: false, error: `Not enough eggs (need ${eggCost})` };
      }
      const eggUsed = new Map<string, number>();
      for (const ep of action.eggPayments) {
        const b = player.habitats[ep.habitat][ep.slotIndex];
        const key = `${ep.habitat}:${ep.slotIndex}`;
        const used = (eggUsed.get(key) ?? 0) + 1;
        if (!b || b.eggs < used) return { ok: false, error: 'Invalid egg payment slot' };
        eggUsed.set(key, used);
      }

      const foodCheck = canPayBirdFood(player.food, card.foodCost, action.foodSpent);
      if (!foodCheck.ok) return foodCheck;
      return { ok: true };
    }

    if (action.type === 'ACTIVATE_HABITAT') {
      const count = player.habitats[action.habitat].length;
      const supportsTrade = count === 1 || count === 3 || count === 5;
      if (action.tradeBonus) {
        if (!supportsTrade) return { ok: false, error: 'Trade bonus only available at 1, 3, or 5 birds' };
        if (action.habitat === 'forest') {
          if (!action.tradeCardId || !player.hand.some((c) => c.id === action.tradeCardId)) {
            return { ok: false, error: 'Select a card to discard for bonus die' };
          }
        } else if (action.habitat === 'grassland') {
          if (!action.tradeFood || !FOOD_TYPES.includes(action.tradeFood) || player.food[action.tradeFood] <= 0) {
            return { ok: false, error: 'Select a food to spend for bonus egg' };
          }
        } else if (action.habitat === 'wetland') {
          const ep = action.tradeEggFrom;
          const b = ep ? player.habitats[ep.habitat][ep.slotIndex] : undefined;
          if (!b || b.eggs <= 0) {
            return { ok: false, error: 'Select an egg to spend for bonus card' };
          }
        }
      }
      return { ok: true };
    }

    return { ok: false, error: 'Invalid action for current phase' };
  },

  applyAction(state: WingspanState, playerId: string, action: WingspanAction, rng: SeededRNG) {
    if (action.type === 'SUBMIT_OPENING_DRAFT') {
      const pIdx = state.players.findIndex((p) => p.id === playerId);
      const player = state.players[pIdx]!;
      const keptBirds = (player.draftPool ?? []).filter((b) =>
        action.keepBirdIds.includes(b.id),
      );
      const discardedBirds = (player.draftPool ?? []).filter(
        (b) => !action.keepBirdIds.includes(b.id),
      );
      const keptBonus = (player.bonusDraftPool ?? []).find((b) => b.id === action.bonusCardId)!;
      const nextFood = { ...player.food };
      for (const f of action.discardFoods) nextFood[f] -= 1;

      const players = state.players.map((p, i) =>
        i === pIdx
          ? {
              ...p,
              hand: keptBirds,
              bonusCards: [keptBonus],
              food: nextFood,
              draftPool: null,
              bonusDraftPool: null,
              draftDone: true,
            }
          : p,
      );

      const allDone = players.every((p) => p.draftDone);
      return {
        state: {
          ...state,
          players,
          birdDiscard: [...state.birdDiscard, ...discardedBirds],
          phase: allDone ? 'TURN' : 'OPENING_DRAFT',
          lastEventText: allDone
            ? 'All players drafted — Round 1 begins!'
            : `${player.name} completed opening draft`,
        },
        summary: `${player.name} kept ${keptBirds.length} bird(s) & ${5 - keptBirds.length} food`,
        revealedHiddenInfo: allDone,
      };
    }

    if (action.type === 'SKIP_STEP') {
      const step = state.pendingStep!;
      return {
        state: advanceBrownQueue({ ...state, pendingStep: null }, rng),
        summary: `${state.players.find((p) => p.id === playerId)!.name} skipped ${step.sourceLabel}`,
      };
    }

    if (state.phase === 'RESOLVING' && state.pendingStep) {
      const step = state.pendingStep;
      const pIdx = state.players.findIndex((p) => p.id === playerId);
      const player = state.players[pIdx]!;

      if (step.kind === 'PICK_FEEDER_DICE') {
        if (action.type === 'REROLL_FEEDER') {
          const feeder = rollFeeder(rng);
          const hasMatch =
            !step.allowed ||
            feeder.some((d) => step.allowed!.some((f) => dieMatchesFood(d, f)));
          if (!hasMatch && !canRerollBirdfeeder(feeder)) {
            const cleared = { ...state, birdfeeder: feeder, pendingStep: null };
            return {
              state: advanceBrownQueue(cleared, rng),
              summary: `${player.name} rerolled the birdfeeder (no matching die)`,
              revealedHiddenInfo: true,
            };
          }
          return {
            state: { ...state, birdfeeder: feeder },
            summary: `${player.name} rerolled the birdfeeder`,
            revealedHiddenInfo: true,
          };
        }
        if (action.type === 'TAKE_FEEDER_DIE') {
          const die = state.birdfeeder[action.dieIndex]!;
          const food: FoodType =
            die === 'invertebrate_or_seed' ? (action.asFood ?? 'invertebrate') : die;
          let nextFeeder = state.birdfeeder.filter((_, i) => i !== action.dieIndex);
          const refilled = nextFeeder.length === 0;
          if (refilled) nextFeeder = rollFeeder(rng);

          const players = state.players.map((p, i) =>
            i === pIdx ? { ...p, food: { ...p.food, [food]: p.food[food] + 1 } } : p,
          );
          const rem = step.remaining - 1;
          const canContinue =
            rem > 0 &&
            (!step.allowed ||
              nextFeeder.some((d) => step.allowed!.some((f) => dieMatchesFood(d, f))) ||
              canRerollBirdfeeder(nextFeeder));

          const updated: WingspanState = {
            ...state,
            players,
            birdfeeder: nextFeeder,
            pendingStep: canContinue ? { ...step, remaining: rem } : null,
          };
          return {
            state: canContinue ? updated : advanceBrownQueue(updated, rng),
            summary: `${player.name} took ${food} from birdfeeder`,
            revealedHiddenInfo: refilled,
          };
        }
      }

      if (step.kind === 'LAY_EGGS' && action.type === 'PLACE_EGGS') {
        const nextHabitats: Record<Habitat, PlacedBird[]> = {
          forest: player.habitats.forest.map((b) => ({ ...b })),
          grassland: player.habitats.grassland.map((b) => ({ ...b })),
          wetland: player.habitats.wetland.map((b) => ({ ...b })),
        };
        for (const t of action.targets) {
          nextHabitats[t.habitat][t.slotIndex]!.eggs += 1;
        }
        const players = state.players.map((p, i) =>
          i === pIdx ? { ...p, habitats: nextHabitats } : p,
        );
        const updated: WingspanState = { ...state, players, pendingStep: null };
        return {
          state: advanceBrownQueue(updated, rng),
          summary: `${player.name} laid ${action.targets.length} egg(s)`,
        };
      }

      if (step.kind === 'DRAW_CARDS' && action.type === 'DRAW_BIRD_CARD') {
        let next = state;
        let card: BirdCard | null = null;
        if (action.source === 'tray') {
          card = next.birdTray[action.trayIndex!]!;
          const nextTray = next.birdTray.filter((_, i) => i !== action.trayIndex);
          next = { ...next, birdTray: nextTray };
        } else {
          const res = drawBirdFromDeck(next, rng);
          next = res.state;
          card = res.card;
        }
        if (!card) {
          return {
            state: advanceBrownQueue({ ...next, pendingStep: null }, rng),
            summary: `${player.name} found empty deck`,
          };
        }
        const players = next.players.map((p, i) =>
          i === pIdx ? { ...p, hand: [...p.hand, card!] } : p,
        );
        const rem = step.remaining - 1;
        const canMore = rem > 0 && (next.birdTray.length > 0 || next.birdDeck.length > 0 || next.birdDiscard.length > 0);
        const updated: WingspanState = {
          ...next,
          players,
          pendingStep: canMore ? { ...step, remaining: rem } : null,
        };
        return {
          state: canMore ? updated : advanceBrownQueue(updated, rng),
          summary: `${player.name} drew ${action.source === 'tray' ? card.name : 'a bird card'}`,
          revealedHiddenInfo: action.source === 'deck',
        };
      }

      if (step.kind === 'KEEP_DRAWN_CARDS' && action.type === 'KEEP_CARDS') {
        const kept = step.drawn.filter((c) => action.keepIds.includes(c.id));
        const discarded = step.drawn.filter((c) => !action.keepIds.includes(c.id));
        const players = state.players.map((p, i) =>
          i === pIdx ? { ...p, hand: [...p.hand, ...kept] } : p,
        );
        const updated: WingspanState = {
          ...state,
          players,
          birdDiscard: [...state.birdDiscard, ...discarded],
          pendingStep: null,
        };
        return {
          state: advanceBrownQueue(updated, rng),
          summary: `${player.name} kept ${kept.length} drawn bird(s)`,
        };
      }

      if (step.kind === 'OPTIONAL_TUCK' && action.type === 'TUCK_CARD') {
        let next = state;
        const nextHand = player.hand.filter((c) => c.id !== action.cardId);
        const nextHabitats = {
          ...player.habitats,
          [step.habitat]: player.habitats[step.habitat].map((b, idx) =>
            idx === step.slotIndex
              ? {
                  ...b,
                  tuckedCards: b.tuckedCards + 1,
                  eggs:
                    step.reward === 'egg'
                      ? Math.min(b.card.eggLimit, b.eggs + step.rewardCount)
                      : b.eggs,
                }
              : b,
          ),
        };
        const drawn: BirdCard[] = [];
        if (step.reward === 'draw') {
          for (let i = 0; i < step.rewardCount; i++) {
            const res = drawBirdFromDeck(next, rng);
            next = res.state;
            if (res.card) drawn.push(res.card);
          }
        }
        const players = next.players.map((p, i) =>
          i === pIdx ? { ...p, hand: [...nextHand, ...drawn], habitats: nextHabitats } : p,
        );
        return {
          state: advanceBrownQueue({ ...next, players, pendingStep: null }, rng),
          summary: `${player.name} tucked 1 card under ${step.sourceLabel}`,
          revealedHiddenInfo: drawn.length > 0,
        };
      }
    }

    // TURN phase
    const pIdx = state.turnIndex;
    const player = state.players[pIdx]!;

    if (action.type === 'PLAY_BIRD') {
      const card = player.hand.find((c) => c.id === action.cardId)!;
      const nextFood = { ...player.food };
      for (const f of action.foodSpent) nextFood[f] -= 1;

      const nextHabitats: Record<Habitat, PlacedBird[]> = {
        forest: player.habitats.forest.map((b) => ({ ...b })),
        grassland: player.habitats.grassland.map((b) => ({ ...b })),
        wetland: player.habitats.wetland.map((b) => ({ ...b })),
      };
      for (const ep of action.eggPayments) {
        nextHabitats[ep.habitat][ep.slotIndex]!.eggs -= 1;
      }
      const newSlotIndex = nextHabitats[action.habitat].length;
      nextHabitats[action.habitat].push({
        card,
        eggs: 0,
        cachedFood: 0,
        tuckedCards: 0,
      });

      const players = state.players.map((p, i) =>
        i === pIdx
          ? {
              ...p,
              hand: p.hand.filter((c) => c.id !== card.id),
              food: nextFood,
              habitats: nextHabitats,
              actionCubesRemaining: p.actionCubesRemaining - 1,
            }
          : p,
      );

      let nextState = triggerPinkPowers(
        { ...state, players, brownQueue: [] },
        playerId,
        'play_bird',
        action.habitat,
      );

      if (card.powerColor === 'white' && card.powerEffect) {
        const res = executePowerEffect(
          nextState,
          playerId,
          action.habitat,
          newSlotIndex,
          card.name,
          card.powerEffect,
          rng,
        );
        nextState = { ...res.state, lastEventText: res.note };
        const revealedCardDraw =
          card.powerEffect.kind === 'draw_cards' || card.powerEffect.kind === 'draw_and_discard';
        if (res.step) {
          return {
            state: { ...nextState, phase: 'RESOLVING', pendingStep: res.step },
            summary: `${player.name} played ${card.name} in ${action.habitat}`,
            revealedHiddenInfo: revealedCardDraw,
          };
        }
        return {
          state: advanceTurnOrRound(nextState, rng),
          summary: `${player.name} played ${card.name} in ${action.habitat}`,
          revealedHiddenInfo: revealedCardDraw,
        };
      }

      return {
        state: advanceTurnOrRound(nextState, rng),
        summary: `${player.name} played ${card.name} in ${action.habitat}`,
      };
    }

    if (action.type !== 'ACTIVATE_HABITAT') {
      throw new Error(`Unexpected action ${action.type} in TURN phase`);
    }
    const hab = action.habitat;
    const birdCount = player.habitats[hab].length;
    let nextState: WingspanState = { ...state, activeHabitatTurn: hab };
    let nextPlayers = nextState.players;

    // Handle optional row trade
    let bonusAmount = 0;
    if (action.tradeBonus) {
      bonusAmount = 1;
      nextPlayers = nextPlayers.map((p, i) => {
        if (i !== pIdx) return p;
        if (hab === 'forest' && action.tradeCardId) {
          const disc = p.hand.find((c) => c.id === action.tradeCardId)!;
          nextState = { ...nextState, birdDiscard: [...nextState.birdDiscard, disc] };
          return { ...p, hand: p.hand.filter((c) => c.id !== action.tradeCardId) };
        }
        if (hab === 'grassland' && action.tradeFood) {
          return { ...p, food: { ...p.food, [action.tradeFood]: p.food[action.tradeFood] - 1 } };
        }
        if (hab === 'wetland' && action.tradeEggFrom) {
          const ep = action.tradeEggFrom;
          return {
            ...p,
            habitats: {
              ...p.habitats,
              [ep.habitat]: p.habitats[ep.habitat].map((b, idx) =>
                idx === ep.slotIndex ? { ...b, eggs: b.eggs - 1 } : b,
              ),
            },
          };
        }
        return p;
      });
    }

    // Spend action cube
    nextPlayers = nextPlayers.map((p, i) =>
      i === pIdx ? { ...p, actionCubesRemaining: p.actionCubesRemaining - 1 } : p,
    );
    nextState = { ...nextState, players: nextPlayers };

    // Build brown queue right-to-left
    const brownQueue = [];
    for (let s = birdCount - 1; s >= 0; s--) {
      if (player.habitats[hab][s]!.card.powerColor === 'brown') {
        brownQueue.push({ habitat: hab, slotIndex: s });
      }
    }
    nextState = { ...nextState, brownQueue };

    // Base habitat step
    const curPlayer = nextState.players[pIdx]!;
    if (hab === 'forest') {
      const diceCount = FOREST_YIELD[birdCount]! + bonusAmount;
      const feeder = nextState.birdfeeder.length > 0 ? nextState.birdfeeder : rollFeeder(rng);
      return {
        state: {
          ...nextState,
          birdfeeder: feeder,
          phase: 'RESOLVING',
          pendingStep: {
            kind: 'PICK_FEEDER_DICE',
            playerId,
            remaining: diceCount,
            sourceLabel: 'Gain Food (Forest)',
          },
        },
        summary: `${player.name} activated Forest (${diceCount} food)`,
      };
    }

    if (hab === 'grassland') {
      const afterPink = triggerPinkPowers(nextState, playerId, 'lay_eggs');
      const eggCount = Math.min(
        GRASSLAND_YIELD[birdCount]! + bonusAmount,
        remainingEggCapacity(curPlayer),
      );
      if (eggCount === 0) {
        return {
          state: advanceBrownQueue(afterPink, rng),
          summary: `${player.name} activated Grassland (no egg space)`,
        };
      }
      return {
        state: {
          ...afterPink,
          phase: 'RESOLVING',
          pendingStep: {
            kind: 'LAY_EGGS',
            playerId,
            remaining: eggCount,
            sourceLabel: 'Lay Eggs (Grassland)',
          },
        },
        summary: `${player.name} activated Grassland (${eggCount} eggs)`,
      };
    }

    // wetland
    const drawCount = WETLAND_YIELD[birdCount]! + bonusAmount;
    return {
      state: {
        ...nextState,
        phase: 'RESOLVING',
        pendingStep: {
          kind: 'DRAW_CARDS',
          playerId,
          remaining: drawCount,
          sourceLabel: 'Draw Cards (Wetland)',
        },
      },
      summary: `${player.name} activated Wetland (${drawCount} cards)`,
    };
  },

  maskState(state: WingspanState, viewerId: string | null): WingspanView {
    const activeIds = wingspanGame.getActivePlayers(state);
    return {
      players: state.players.map((p) => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        color: p.color,
        handCount: p.hand.length,
        hand: viewerId === p.id ? p.hand : null,
        bonusCardCount: p.bonusCards.length,
        bonusCards: viewerId === p.id || state.phase === 'GAME_OVER' ? p.bonusCards : null,
        food: p.food,
        habitats: p.habitats,
        actionCubesRemaining: p.actionCubesRemaining,
        roundGoalPoints: p.roundGoalPoints,
        draftDone: p.draftDone,
        draftPool: viewerId === p.id ? p.draftPool : null,
        bonusDraftPool: viewerId === p.id ? p.bonusDraftPool : null,
      })),
      roundNumber: state.roundNumber,
      totalRounds: state.totalRounds,
      firstPlayerIndex: state.firstPlayerIndex,
      turnIndex: state.turnIndex,
      currentPlayerId: state.players[state.turnIndex]!.id,
      activePlayerIds: activeIds,
      phase: state.phase,
      birdDeckCount: state.birdDeck.length,
      birdDiscardCount: state.birdDiscard.length,
      birdTray: state.birdTray,
      birdfeeder: state.birdfeeder,
      canRerollFeeder: canRerollBirdfeeder(state.birdfeeder),
      roundGoals: state.roundGoals,
      pendingStep:
        state.pendingStep &&
        state.pendingStep.kind === 'KEEP_DRAWN_CARDS' &&
        viewerId !== state.pendingStep.playerId
          ? { ...state.pendingStep, drawn: [] }
          : state.pendingStep,
      lastEventText: state.lastEventText,
    };
  },

  isGameOver(state: WingspanState): boolean {
    return state.phase === 'GAME_OVER';
  },

  getScores(state: WingspanState): GameScore[] {
    return rankScores(
      state.players.map((p) => {
        const all = [...p.habitats.forest, ...p.habitats.grassland, ...p.habitats.wetland];
        const birdVp = all.reduce((s, b) => s + b.card.points, 0);
        const bonusVp = p.bonusCards.reduce((s, bc) => s + evaluateBonusCard(bc, p), 0);
        const goalVp = p.roundGoalPoints.reduce((s, g) => s + g, 0);
        const eggVp = all.reduce((s, b) => s + b.eggs, 0);
        const cachedVp = all.reduce((s, b) => s + b.cachedFood, 0);
        const tuckedVp = all.reduce((s, b) => s + b.tuckedCards, 0);
        return {
          playerId: p.id,
          score: birdVp + bonusVp + goalVp + eggVp + cachedVp + tuckedVp,
          tieBreaker: totalFood(p.food),
          breakdown: {
            Birds: birdVp,
            'Bonus Cards': bonusVp,
            'Round Goals': goalVp,
            Eggs: eggVp,
            'Cached Food': cachedVp,
            'Tucked Cards': tuckedVp,
          },
        };
      }),
    );
  },

  botAction(state: WingspanState, playerId: string, rng: SeededRNG): WingspanAction | null {
    const player = state.players.find((p) => p.id === playerId);
    if (!player) return null;

    if (state.phase === 'OPENING_DRAFT') {
      const keep = (player.draftPool ?? []).slice(0, 2).map((b) => b.id);
      const discardFoods = FOOD_TYPES.slice(0, keep.length);
      return {
        type: 'SUBMIT_OPENING_DRAFT',
        keepBirdIds: keep,
        discardFoods,
        bonusCardId: player.bonusDraftPool![0]!.id,
      };
    }

    if (state.phase === 'RESOLVING' && state.pendingStep) {
      const step = state.pendingStep;
      if (step.kind === 'PICK_FEEDER_DICE') {
        for (let i = 0; i < state.birdfeeder.length; i++) {
          const d = state.birdfeeder[i]!;
          if (d === 'invertebrate_or_seed') {
            const pick =
              !step.allowed || step.allowed.includes('invertebrate')
                ? 'invertebrate'
                : step.allowed.includes('seed')
                  ? 'seed'
                  : null;
            if (pick) return { type: 'TAKE_FEEDER_DIE', dieIndex: i, asFood: pick };
          } else if (!step.allowed || step.allowed.includes(d)) {
            return { type: 'TAKE_FEEDER_DIE', dieIndex: i };
          }
        }
        return canRerollBirdfeeder(state.birdfeeder)
          ? { type: 'REROLL_FEEDER' }
          : { type: 'SKIP_STEP' };
      }

      if (step.kind === 'LAY_EGGS') {
        const targets: Array<{ habitat: Habitat; slotIndex: number }> = [];
        for (const h of ['forest', 'grassland', 'wetland'] as Habitat[]) {
          player.habitats[h].forEach((b, idx) => {
            if (
              !step.nestFilter ||
              b.card.nest === step.nestFilter ||
              b.card.nest === 'star'
            ) {
              let space = b.card.eggLimit - b.eggs;
              while (space > 0 && targets.length < step.remaining) {
                targets.push({ habitat: h, slotIndex: idx });
                space--;
              }
            }
          });
        }
        return targets.length > 0 ? { type: 'PLACE_EGGS', targets } : { type: 'SKIP_STEP' };
      }

      if (step.kind === 'DRAW_CARDS') {
        if (state.birdDeck.length > 0 || state.birdDiscard.length > 0) {
          return { type: 'DRAW_BIRD_CARD', source: 'deck' };
        }
        if (state.birdTray.length > 0) {
          return { type: 'DRAW_BIRD_CARD', source: 'tray', trayIndex: 0 };
        }
        return { type: 'SKIP_STEP' };
      }

      if (step.kind === 'KEEP_DRAWN_CARDS') {
        return { type: 'KEEP_CARDS', keepIds: step.drawn.slice(0, step.keepCount).map((c) => c.id) };
      }

      if (step.kind === 'OPTIONAL_TUCK') {
        return { type: 'SKIP_STEP' };
      }
    }

    // TURN: try to play an affordable bird!
    for (const card of player.hand) {
      for (const hab of card.habitats) {
        const col = player.habitats[hab].length;
        if (col >= 5) continue;
        const eggCost = EGG_COST_BY_COL[col]!;
        if (totalEggsForPlayer(player) < eggCost) continue;

        // Try paying food
        const tempSupply = { ...player.food };
        const foodSpent: FoodType[] = [];
        let possible = true;
        const laterWildOrSub: Array<'wild' | 'specific'> = [];

        for (const slot of card.foodCost) {
          if (slot === 'wild') {
            laterWildOrSub.push('wild');
          } else if (tempSupply[slot] > 0) {
            tempSupply[slot] -= 1;
            foodSpent.push(slot);
          } else {
            laterWildOrSub.push('specific');
          }
        }
        for (const rem of laterWildOrSub) {
          const needCount = rem === 'wild' ? 1 : 2;
          for (let k = 0; k < needCount; k++) {
            const avail = FOOD_TYPES.find((f) => tempSupply[f] > 0);
            if (!avail) {
              possible = false;
              break;
            }
            tempSupply[avail] -= 1;
            foodSpent.push(avail);
          }
          if (!possible) break;
        }
        if (!possible) continue;

        // Collect egg payments
        const eggPayments: Array<{ habitat: Habitat; slotIndex: number }> = [];
        for (const h of ['forest', 'grassland', 'wetland'] as Habitat[]) {
          player.habitats[h].forEach((b, idx) => {
            let avail = b.eggs;
            while (avail > 0 && eggPayments.length < eggCost) {
              eggPayments.push({ habitat: h, slotIndex: idx });
              avail--;
            }
          });
        }
        if (eggPayments.length === eggCost) {
          return { type: 'PLAY_BIRD', cardId: card.id, habitat: hab, foodSpent, eggPayments };
        }
      }
    }

    // Else activate a habitat cleanly
    const totalBirds =
      player.habitats.forest.length +
      player.habitats.grassland.length +
      player.habitats.wetland.length;
    if (totalBirds > 0 && remainingEggCapacity(player) >= 2 && rng.next() < 0.35) {
      return { type: 'ACTIVATE_HABITAT', habitat: 'grassland' };
    }
    if (player.hand.length <= 1 && rng.next() < 0.45) {
      return { type: 'ACTIVATE_HABITAT', habitat: 'wetland' };
    }
    return { type: 'ACTIVATE_HABITAT', habitat: 'forest' };
  },
};
