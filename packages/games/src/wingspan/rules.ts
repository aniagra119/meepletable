import {
  drawFromDeck,
  findPlayer,
  type BotDifficulty,
  type GameDefinition,
  type GameScore,
  type PlayerSeat,
  type SeededRNG,
} from '@meepletable/engine';
import {
  BIRD_DECK,
  BONUS_CARDS,
  CUBES_PER_ROUND,
  EGG_COST_BY_COL,
  FOOD_TYPES,
  FOREST_YIELD,
  GRASSLAND_YIELD,
  ROUND_GOALS,
  starterFood,
  WETLAND_YIELD,
} from './data.js';
import { wingspanBotAction } from './bot.js';
import {
  canPayBirdFood,
  canRerollBirdfeeder,
  dieMatchesFood,
  drawBirdFromDeck,
  remainingEggCapacity,
  rollFeeder,
  totalEggsForPlayer,
} from './helpers.js';
import {
  advanceBrownQueue,
  advanceTurnOrRound,
  executePowerEffect,
  triggerPinkPowers,
} from './powers.js';
import { computeWingspanScores } from './scoring.js';
import type {
  BirdCard,
  FoodType,
  Habitat,
  PlacedBird,
  WingspanAction,
  WingspanOptions,
  WingspanPlayerState,
  WingspanState,
  WingspanView,
} from './types.js';

export { canPayBirdFood, canRerollBirdfeeder } from './helpers.js';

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
    const player = findPlayer(state.players, playerId);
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
    return computeWingspanScores(state);
  },

  botAction(
    state: WingspanState,
    playerId: string,
    rng: SeededRNG,
    difficulty: BotDifficulty = 'tactical',
  ): WingspanAction | null {
    return wingspanBotAction(state, playerId, rng, difficulty);
  },
};
