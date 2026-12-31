import { nextIndex, type SeededRNG } from '@meepletable/engine';
import { CUBES_PER_ROUND, DIE_FACES } from './data.js';
import {
  canRerollBirdfeeder,
  dieMatchesFood,
  drawBirdFromDeck,
  refillBirdTray,
  remainingEggCapacity,
  rollFeeder,
} from './helpers.js';
import { scoreRoundGoal } from './scoring.js';
import type {
  BirdCard,
  BirdPowerEffect,
  Habitat,
  PendingStep,
  WingspanState,
} from './types.js';

export function advanceTurnOrRound(state: WingspanState, rng: SeededRNG): WingspanState {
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

export function triggerPinkPowers(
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
            const nestFilter = b.card.powerEffect.nestFilter;
            // Auto-place 1 egg on the first available bird matching any nestFilter
            let placed = false;
            const nextHabitats = { ...curP.habitats };
            for (const hh of ['forest', 'grassland', 'wetland'] as Habitat[]) {
              nextHabitats[hh] = nextHabitats[hh].map((bird) => {
                const nestOk = !nestFilter || bird.card.nest === nestFilter || bird.card.nest === 'star';
                if (!placed && nestOk && bird.eggs < bird.card.eggLimit) {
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

export function executePowerEffect(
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

export function advanceBrownQueue(state: WingspanState, rng: SeededRNG): WingspanState {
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
