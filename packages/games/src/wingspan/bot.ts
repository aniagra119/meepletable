import { findPlayer, type SeededRNG } from '@meepletable/engine';
import { EGG_COST_BY_COL, FOOD_TYPES } from './data.js';
import {
  canRerollBirdfeeder,
  remainingEggCapacity,
  totalEggsForPlayer,
} from './helpers.js';
import type { FoodType, Habitat, WingspanAction, WingspanState } from './types.js';

export function wingspanBotAction(
  state: WingspanState,
  playerId: string,
  rng: SeededRNG,
): WingspanAction | null {
  const player = findPlayer(state.players, playerId);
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
}
