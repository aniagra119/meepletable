import { rankScores, type GameScore } from '@meepletable/engine';
import { evaluateBonusCard, evaluateRoundGoalMetric } from './data.js';
import { totalFood } from './helpers.js';
import type { WingspanState } from './types.js';

export function scoreRoundGoal(state: WingspanState): WingspanState {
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

export function computeWingspanScores(state: WingspanState): GameScore[] {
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
}
