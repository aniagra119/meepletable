import { findPlayer, type BotDifficulty, type SeededRNG } from '@meepletable/engine';
import {
  EGG_COST_BY_COL,
  evaluateBonusCard,
  evaluateRoundGoalMetric,
  FOOD_TYPES,
} from './data.js';
import {
  canRerollBirdfeeder,
  remainingEggCapacity,
  totalEggsForPlayer,
  totalFood,
} from './helpers.js';
import type {
  BirdCard,
  BonusCard,
  FoodSupply,
  FoodType,
  Habitat,
  PlacedBird,
  WingspanAction,
  WingspanPlayerState,
  WingspanState,
} from './types.js';

const HABITATS: readonly Habitat[] = ['forest', 'grassland', 'wetland'];

function countRequiredFood(cards: readonly BirdCard[]): Record<FoodType, number> {
  const req: Record<FoodType, number> = {
    invertebrate: 0,
    seed: 0,
    fish: 0,
    fruit: 0,
    rodent: 0,
  };
  for (const c of cards) {
    for (const slot of c.foodCost) {
      if (slot !== 'wild') req[slot] += 1;
    }
  }
  return req;
}

function powerValue(card: BirdCard, roundNumber: number): number {
  if (!card.powerEffect) return 0;
  const roundFactor = roundNumber <= 2 ? 1.4 : roundNumber === 3 ? 1.0 : 0.45;
  const colorBonus =
    card.powerColor === 'brown' ? 2.4 : card.powerColor === 'pink' ? 1.7 : 1.5;
  let kindBonus = 0;
  switch (card.powerEffect.kind) {
    case 'gain_food_supply':
    case 'gain_food_feeder':
      kindBonus = 1.6;
      break;
    case 'lay_eggs':
      kindBonus = roundNumber >= 3 ? 2.2 : 1.5;
      break;
    case 'draw_cards':
      kindBonus = roundNumber <= 2 ? 2.0 : 0.6;
      break;
    case 'tuck_from_hand_egg':
      kindBonus = 1.3;
      break;
    case 'predator_die':
    case 'predator_wingspan':
      kindBonus = 1.2;
      break;
    case 'all_gain_food_supply':
      kindBonus = 0.8;
      break;
    default:
      kindBonus = 0.8;
  }
  return (colorBonus + kindBonus) * roundFactor;
}

function scoreBirdCard(
  card: BirdCard,
  player: WingspanPlayerState,
  state: WingspanState,
  bonusOverride?: BonusCard,
): number {
  let score = card.points * 2 + powerValue(card, state.roundNumber);
  score += Math.min(card.eggLimit, 4) * 0.45;
  score -= card.foodCost.length * 0.85;

  // Slightly reward birds playable in sparse habitats
  if (card.habitats.length > 1) score += 0.6;

  // Evaluate real bonus card synergy
  const activeBonuses = bonusOverride ? [bonusOverride] : player.bonusCards;
  if (activeBonuses.length > 0) {
    const targetHab = card.habitats[0]!;
    const placed: PlacedBird = { card, eggs: 0, cachedFood: 0, tuckedCards: 0 };
    const simPlayer: WingspanPlayerState = {
      ...player,
      habitats: {
        ...player.habitats,
        [targetHab]: [...player.habitats[targetHab], placed],
      },
      bonusCards: activeBonuses,
    };
    const beforeBonus = activeBonuses.reduce((s, bc) => s + evaluateBonusCard(bc, player), 0);
    const afterBonus = activeBonuses.reduce((s, bc) => s + evaluateBonusCard(bc, simPlayer), 0);
    if (afterBonus > beforeBonus) {
      score += (afterBonus - beforeBonus) * 1.1;
    }

    // Current & next round goal synergy
    for (let r = state.roundNumber - 1; r < Math.min(state.roundGoals.length, state.roundNumber + 1); r++) {
      const g = state.roundGoals[r];
      if (!g) continue;
      const beforeG = evaluateRoundGoalMetric(g.metricId, player);
      const afterG = evaluateRoundGoalMetric(g.metricId, simPlayer);
      if (afterG > beforeG) {
        score += r === state.roundNumber - 1 ? 2.4 : 1.1;
      }
    }
  }

  return score;
}

function tryBuildFoodPayment(
  supply: FoodSupply,
  card: BirdCard,
): { foodSpent: FoodType[]; substitutions: number } | null {
  const temp = { ...supply };
  const foodSpent: FoodType[] = [];
  const laterWild: Array<'wild' | 'specific'> = [];

  for (const slot of card.foodCost) {
    if (slot === 'wild') {
      laterWild.push('wild');
    } else if (temp[slot] > 0) {
      temp[slot] -= 1;
      foodSpent.push(slot);
    } else {
      laterWild.push('specific');
    }
  }

  let substitutions = 0;
  for (const rem of laterWild) {
    const needCount = rem === 'wild' ? 1 : 2;
    if (rem === 'specific') substitutions += 1;
    for (let k = 0; k < needCount; k++) {
      // Spend the most abundant food first when filling wild/substitution slots
      let pick: FoodType | null = null;
      let maxCount = 0;
      for (const f of FOOD_TYPES) {
        if (temp[f] > maxCount) {
          maxCount = temp[f];
          pick = f;
        }
      }
      if (!pick) return null;
      temp[pick] -= 1;
      foodSpent.push(pick);
    }
  }

  return { foodSpent, substitutions };
}

function pickBestEggPayments(
  player: WingspanPlayerState,
  state: WingspanState,
  eggCost: number,
): Array<{ habitat: Habitat; slotIndex: number }> | null {
  if (eggCost === 0) return [];
  const activeGoal = state.roundGoals[state.roundNumber - 1];
  const slots: Array<{ habitat: Habitat; slotIndex: number; priority: number }> = [];
  for (const h of HABITATS) {
    player.habitats[h].forEach((b, idx) => {
      let avail = b.eggs;
      while (avail > 0) {
        // Avoid draining birds that help the active round goal
        const penalty =
          activeGoal && activeGoal.metricId.includes(b.card.nest) ? 3 : 0;
        const spare = b.eggs - penalty;
        slots.push({ habitat: h, slotIndex: idx, priority: spare });
        avail -= 1;
      }
    });
  }
  if (slots.length < eggCost) return null;
  slots.sort((a, b) => b.priority - a.priority);
  return slots.slice(0, eggCost).map(({ habitat, slotIndex }) => ({ habitat, slotIndex }));
}

function neededFoodWeights(player: WingspanPlayerState, state: WingspanState): Record<FoodType, number> {
  const weights: Record<FoodType, number> = {
    invertebrate: 0.1,
    seed: 0.1,
    fish: 0.1,
    fruit: 0.1,
    rodent: 0.1,
  };
  const rankedHand = [...player.hand].sort(
    (a, b) => scoreBirdCard(b, player, state) - scoreBirdCard(a, player, state),
  );
  for (let i = 0; i < Math.min(3, rankedHand.length); i++) {
    const card = rankedHand[i]!;
    const cardWeight = i === 0 ? 4 : i === 1 ? 2 : 1;
    const req = countRequiredFood([card]);
    for (const f of FOOD_TYPES) {
      const deficit = Math.max(0, req[f] - player.food[f]);
      if (deficit > 0) weights[f] += deficit * cardWeight;
    }
  }
  return weights;
}

export function wingspanBotAction(
  state: WingspanState,
  playerId: string,
  rng: SeededRNG,
  difficulty: BotDifficulty = 'tactical',
): WingspanAction | null {
  const player = findPlayer(state.players, playerId);
  if (!player) return null;

  if (state.phase === 'OPENING_DRAFT') {
    const pool = player.draftPool ?? [];
    const bonusPool = player.bonusDraftPool ?? [];
    const kMax = Math.min(3, pool.length);

    let bestKeepIds: string[] = pool.slice(0, Math.min(2, pool.length)).map((b) => b.id);
    let bestDiscardFoods: FoodType[] = FOOD_TYPES.slice(0, bestKeepIds.length);
    let bestBonusId = bonusPool[0]!.id;
    let bestScore = -Infinity;

    // Enumerate all subsets of size 1..3 (at most 25 combos for 5 birds) x bonus cards
    const subsets: BirdCard[][] = [];
    for (let mask = 1; mask < 1 << pool.length; mask++) {
      const picked: BirdCard[] = [];
      for (let i = 0; i < pool.length; i++) {
        if ((mask & (1 << i)) !== 0) picked.push(pool[i]!);
      }
      if (picked.length >= 1 && picked.length <= kMax) subsets.push(picked);
    }

    for (const bonus of bonusPool) {
      for (const keep of subsets) {
        const req = countRequiredFood(keep);
        // Discard food types NOT needed by kept birds first
        const discardOrder = [...FOOD_TYPES].sort((a, b) => req[a] - req[b]);
        const discardFoods = discardOrder.slice(0, keep.length);
        const keptFood: FoodSupply = {
          invertebrate: 1,
          seed: 1,
          fish: 1,
          fruit: 1,
          rodent: 1,
        };
        for (const f of discardFoods) keptFood[f] = 0;

        let comboScore = totalFood(keptFood) * 1.4;
        let canPlayFirstTurn = false;
        for (const bird of keep) {
          comboScore += scoreBirdCard(bird, player, state, bonus);
          if (tryBuildFoodPayment(keptFood, bird)) {
            canPlayFirstTurn = true;
            comboScore += 1.5;
          }
        }
        if (canPlayFirstTurn) comboScore += 4.5;
        if (keep.length === 2) comboScore += 1.2;

        if (comboScore > bestScore) {
          bestScore = comboScore;
          bestKeepIds = keep.map((b) => b.id);
          bestDiscardFoods = discardFoods;
          bestBonusId = bonus.id;
        }
      }
    }

    return {
      type: 'SUBMIT_OPENING_DRAFT',
      keepBirdIds: bestKeepIds,
      discardFoods: bestDiscardFoods,
      bonusCardId: bestBonusId,
    };
  }

  if (state.phase === 'RESOLVING' && state.pendingStep) {
    const step = state.pendingStep;
    if (step.kind === 'PICK_FEEDER_DICE') {
      const weights = neededFoodWeights(player, state);
      let bestDieIdx = -1;
      let bestAsFood: FoodType | undefined;
      let bestWeight = -1;

      for (let i = 0; i < state.birdfeeder.length; i++) {
        const d = state.birdfeeder[i]!;
        if (d === 'invertebrate_or_seed') {
          const opts: FoodType[] = [];
          if (!step.allowed || step.allowed.includes('invertebrate')) opts.push('invertebrate');
          if (!step.allowed || step.allowed.includes('seed')) opts.push('seed');
          for (const f of opts) {
            if (weights[f] > bestWeight) {
              bestWeight = weights[f];
              bestDieIdx = i;
              bestAsFood = f;
            }
          }
        } else if (!step.allowed || step.allowed.includes(d)) {
          if (weights[d] > bestWeight) {
            bestWeight = weights[d];
            bestDieIdx = i;
            bestAsFood = undefined;
          }
        }
      }

      if (bestWeight < 1 && canRerollBirdfeeder(state.birdfeeder)) {
        return { type: 'REROLL_FEEDER' };
      }
      if (bestDieIdx >= 0) {
        return bestAsFood
          ? { type: 'TAKE_FEEDER_DIE', dieIndex: bestDieIdx, asFood: bestAsFood }
          : { type: 'TAKE_FEEDER_DIE', dieIndex: bestDieIdx };
      }
      return canRerollBirdfeeder(state.birdfeeder)
        ? { type: 'REROLL_FEEDER' }
        : { type: 'SKIP_STEP' };
    }

    if (step.kind === 'LAY_EGGS') {
      const activeGoal = state.roundGoals[state.roundNumber - 1];
      const candidates: Array<{ habitat: Habitat; slotIndex: number; score: number }> = [];
      for (const h of HABITATS) {
        player.habitats[h].forEach((b, idx) => {
          if (!step.nestFilter || b.card.nest === step.nestFilter || b.card.nest === 'star') {
            let space = b.card.eggLimit - b.eggs;
            const goalBoost =
              activeGoal && activeGoal.metricId.includes(b.card.nest)
                ? 5
                : activeGoal && activeGoal.metricId.includes(h)
                  ? 3
                  : 0;
            while (space > 0) {
              candidates.push({ habitat: h, slotIndex: idx, score: goalBoost - b.eggs * 0.2 });
              space -= 1;
            }
          }
        });
      }
      candidates.sort((a, b) => b.score - a.score);
      const targets = candidates
        .slice(0, step.remaining)
        .map(({ habitat, slotIndex }) => ({ habitat, slotIndex }));
      return targets.length > 0 ? { type: 'PLACE_EGGS', targets } : { type: 'SKIP_STEP' };
    }

    if (step.kind === 'DRAW_CARDS') {
      let bestTrayIdx = -1;
      let bestTrayScore = -Infinity;
      state.birdTray.forEach((c, idx) => {
        const s = scoreBirdCard(c, player, state);
        if (s > bestTrayScore) {
          bestTrayScore = s;
          bestTrayIdx = idx;
        }
      });
      if (bestTrayIdx >= 0 && (bestTrayScore >= 7 || state.birdDeck.length === 0)) {
        return { type: 'DRAW_BIRD_CARD', source: 'tray', trayIndex: bestTrayIdx };
      }
      if (state.birdDeck.length > 0 || state.birdDiscard.length > 0) {
        return { type: 'DRAW_BIRD_CARD', source: 'deck' };
      }
      if (bestTrayIdx >= 0) {
        return { type: 'DRAW_BIRD_CARD', source: 'tray', trayIndex: bestTrayIdx };
      }
      return { type: 'SKIP_STEP' };
    }

    if (step.kind === 'KEEP_DRAWN_CARDS') {
      const sorted = [...step.drawn].sort(
        (a, b) => scoreBirdCard(b, player, state) - scoreBirdCard(a, player, state),
      );
      return { type: 'KEEP_CARDS', keepIds: sorted.slice(0, step.keepCount).map((c) => c.id) };
    }

    if (step.kind === 'OPTIONAL_TUCK') {
      if (
        player.hand.length >= 2 &&
        !(difficulty === 'chill' && rng.next() < 0.35)
      ) {
        const worst = [...player.hand].sort(
          (a, b) => scoreBirdCard(a, player, state) - scoreBirdCard(b, player, state),
        )[0]!;
        return { type: 'TUCK_CARD', cardId: worst.id };
      }
      return { type: 'SKIP_STEP' };
    }
  }

  // MAIN TURN: Score every playable bird AND every habitat activation
  type ScoredTurn = { action: WingspanAction; score: number };
  const turns: ScoredTurn[] = [];

  for (const card of player.hand) {
    const payment = tryBuildFoodPayment(player.food, card);
    if (!payment) continue;

    for (const hab of card.habitats) {
      const col = player.habitats[hab].length;
      if (col >= 5) continue;
      const eggCost = EGG_COST_BY_COL[col]!;
      if (totalEggsForPlayer(player) < eggCost) continue;
      const eggPayments = pickBestEggPayments(player, state, eggCost);
      if (!eggPayments) continue;

      let playScore = scoreBirdCard(card, player, state) + 4;
      playScore -= payment.substitutions * 3.5;
      playScore -= eggCost * 1.1;
      // Reward expanding earlier columns to boost habitat yields
      if (col === 0) playScore += 2.2;
      else if (col === 1) playScore += 1.4;
      // Late-game egg opportunity cost
      if (state.roundNumber === state.totalRounds && player.actionCubesRemaining <= 2) {
        playScore += card.points - eggCost * 2;
      }

      turns.push({
        action: {
          type: 'PLAY_BIRD',
          cardId: card.id,
          habitat: hab,
          foodSpent: payment.foodSpent,
          eggPayments,
        },
        score: playScore,
      });
    }
  }

  const totalBirds =
    player.habitats.forest.length +
    player.habitats.grassland.length +
    player.habitats.wetland.length;
  const eggCap = remainingEggCapacity(player);
  const bestTrayScore = state.birdTray.reduce(
    (max, c) => Math.max(max, scoreBirdCard(c, player, state)),
    0,
  );
  const hasUnplayableGoodBird = player.hand.some(
    (c) => !tryBuildFoodPayment(player.food, c) && scoreBirdCard(c, player, state) >= 6,
  );

  // Forest activation score (gain food)
  const forestBrown = player.habitats.forest.filter((b) => b.card.powerColor === 'brown').length;
  let forestScore =
    (hasUnplayableGoodBird ? 7.5 : 3.5) +
    forestBrown * 1.8 +
    Math.min(2, player.habitats.forest.length) * 1.0 -
    (totalFood(player.food) >= 6 ? 3 : 0);
  if (state.roundNumber === state.totalRounds && player.actionCubesRemaining <= 2) {
    forestScore -= 3.5;
  }
  turns.push({ action: { type: 'ACTIVATE_HABITAT', habitat: 'forest' }, score: forestScore });

  // Grassland activation score (lay eggs = guaranteed VP!)
  if (eggCap > 0) {
    const grassYield = Math.min(eggCap, 2 + Math.floor(player.habitats.grassland.length / 2));
    const grassBrown = player.habitats.grassland.filter((b) => b.card.powerColor === 'brown').length;
    const grasslandScore =
      grassYield * 2.2 +
      grassBrown * 1.6 +
      (state.roundNumber >= state.totalRounds ? 5.5 : 0) +
      (totalBirds > 0 && totalEggsForPlayer(player) === 0 && player.hand.length > 0 ? 3.2 : 0);
    turns.push({ action: { type: 'ACTIVATE_HABITAT', habitat: 'grassland' }, score: grasslandScore });
  }

  // Wetland activation score (draw cards)
  if (state.birdDeck.length > 0 || state.birdTray.length > 0) {
    const wetBrown = player.habitats.wetland.filter((b) => b.card.powerColor === 'brown').length;
    let wetlandScore =
      (player.hand.length === 0 ? 8.5 : player.hand.length === 1 ? 5.5 : 2.5) +
      wetBrown * 1.6 +
      (bestTrayScore >= 9 ? 2.8 : 0) -
      (player.hand.length >= 5 ? 3 : 0);
    if (state.roundNumber === state.totalRounds) wetlandScore -= 4;
    turns.push({ action: { type: 'ACTIVATE_HABITAT', habitat: 'wetland' }, score: wetlandScore });
  }

  turns.sort((a, b) => b.score - a.score);
  if (difficulty === 'chill' && turns.length >= 2 && rng.next() < 0.25) {
    return turns[1]!.action;
  }
  return turns[0]?.action ?? { type: 'ACTIVATE_HABITAT', habitat: 'forest' };
}
