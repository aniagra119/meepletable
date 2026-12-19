import {
  drawFromDeck,
  nextIndex,
  rankScores,
  type BotDifficulty,
  type GameDefinition,
  type GameScore,
  type PlayerSeat,
  type SeededRNG,
} from '@meepletable/engine';
import {
  createStarterHand,
  emptyBag,
  MERCHANT_DECK_DATA,
  POINT_DECK_DATA,
  SPICE_ORDER,
  totalSpices,
} from './data.js';
import type {
  CenturyAction,
  CenturyOptions,
  CenturyPlayerState,
  CenturyState,
  CenturyView,
  MerchantCard,
  SpiceBag,
  SpiceType,
} from './types.js';

function addBags(a: SpiceBag, b: Partial<SpiceBag>, mult = 1): SpiceBag {
  return {
    yellow: a.yellow + (b.yellow ?? 0) * mult,
    red: a.red + (b.red ?? 0) * mult,
    green: a.green + (b.green ?? 0) * mult,
    brown: a.brown + (b.brown ?? 0) * mult,
  };
}

function canAfford(caravan: SpiceBag, cost: Partial<SpiceBag>, mult = 1): boolean {
  return (
    caravan.yellow >= (cost.yellow ?? 0) * mult &&
    caravan.red >= (cost.red ?? 0) * mult &&
    caravan.green >= (cost.green ?? 0) * mult &&
    caravan.brown >= (cost.brown ?? 0) * mult
  );
}

function subtractBag(caravan: SpiceBag, cost: Partial<SpiceBag>, mult = 1): SpiceBag {
  return {
    yellow: caravan.yellow - (cost.yellow ?? 0) * mult,
    red: caravan.red - (cost.red ?? 0) * mult,
    green: caravan.green - (cost.green ?? 0) * mult,
    brown: caravan.brown - (cost.brown ?? 0) * mult,
  };
}

function nextSpiceTier(s: SpiceType): SpiceType | null {
  const idx = SPICE_ORDER.indexOf(s);
  return idx >= 0 && idx < SPICE_ORDER.length - 1 ? SPICE_ORDER[idx + 1]! : null;
}

function isValidSpice(v: unknown): v is SpiceType {
  return typeof v === 'string' && SPICE_ORDER.includes(v as SpiceType);
}

function applyUpgradeSteps(
  caravan: SpiceBag,
  steps: SpiceType[],
  maxSteps: number,
): { ok: true; next: SpiceBag } | { ok: false; error: string } {
  if (steps.length > maxSteps) {
    return { ok: false, error: `Can only perform up to ${maxSteps} upgrade steps` };
  }
  const copy = { ...caravan };
  for (const s of steps) {
    const next = nextSpiceTier(s);
    if (!next) {
      return { ok: false, error: 'Cannot upgrade Brown spices further' };
    }
    if (copy[s] <= 0) {
      return { ok: false, error: `No ${s} spice available to upgrade` };
    }
    copy[s] -= 1;
    copy[next] += 1;
  }
  return { ok: true, next: copy };
}

function targetPointCount(playerCount: number, override = 0): number {
  if (override > 0) return override;
  return playerCount <= 3 ? 6 : 5;
}

function advanceTurn(state: CenturyState): CenturyState {
  const nextTurn = nextIndex(state.turnIndex, state.players.length);
  const nextRound = nextTurn === 0 ? state.roundNumber + 1 : state.roundNumber;
  if (state.endTriggeredBy !== null && nextTurn === 0) {
    return { ...state, turnIndex: nextTurn, roundNumber: nextRound, phase: 'GAME_OVER' };
  }
  return { ...state, turnIndex: nextTurn, roundNumber: nextRound, phase: 'PLAY' };
}

function startingSpicesForSeat(seatIndex: number): SpiceBag {
  if (seatIndex === 0) return { yellow: 3, red: 0, green: 0, brown: 0 };
  if (seatIndex <= 2) return { yellow: 4, red: 0, green: 0, brown: 0 };
  return { yellow: 3, red: 1, green: 0, brown: 0 };
}

export const centurySpiceRoadGame: GameDefinition<
  CenturyState,
  CenturyAction,
  CenturyView,
  CenturyOptions
> = {
  meta: {
    id: 'century-spice-road',
    name: 'Century: Spice Road',
    tagline: 'Build a spice-trading engine and claim high-value caravans',
    minPlayers: 2,
    maxPlayers: 5,
    estimatedMinutes: 35,
    complexity: 'Light',
    categories: ['Engine Building', 'Hand Management'],
    supportsAsync: true,
    supportsTeams: false,
    accentColor: '#f59e0b',
    rulesSummary: [
      'On your turn, do one action: Play a Merchant card, Acquire a Merchant card, Claim a Point card, or Rest (pick up all played cards).',
      'To acquire a Merchant card further down the row, place 1 spice cube of your choice on each card to its left; take any cubes resting on the card you acquire.',
      'Your caravan holds at most 10 spice cubes at the end of your turn.',
      'Game end triggers when a player claims 5 Point cards (6 in 2–3 players). Finish the round equally. Non-yellow spices left in your caravan score 1 VP each.',
    ],
  },
  defaultOptions: {
    targetPointsOverride: 0,
  },
  optionFields: [
    {
      key: 'targetPointsOverride',
      label: 'Game Length',
      type: 'select',
      options: [
        { value: 0, label: 'Standard (6 cards @ 2–3p, 5 cards @ 4–5p)' },
        { value: 4, label: 'Quick (4 Point cards)' },
      ],
    },
  ],
  undoPolicy: 'until-hidden-reveal',

  setup(players: PlayerSeat[], options: CenturyOptions, rng: SeededRNG): CenturyState {
    const shuffledMerchants = rng.shuffle(MERCHANT_DECK_DATA);
    const { drawn: initMarket, rest: merchantDeck } = drawFromDeck(shuffledMerchants, 6);

    const shuffledPoints = rng.shuffle(POINT_DECK_DATA);
    const { drawn: pointRow, rest: pointDeck } = drawFromDeck(shuffledPoints, 5);

    const playerStates: CenturyPlayerState[] = players.map((p, idx) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      caravan: startingSpicesForSeat(idx),
      hand: createStarterHand(p.id),
      discard: [],
      claimedPoints: [],
      goldCoins: 0,
      silverCoins: 0,
    }));

    return {
      players: playerStates,
      turnIndex: 0,
      roundNumber: 1,
      phase: 'PLAY',
      endTriggeredBy: null,
      targetPointCards: targetPointCount(players.length, options?.targetPointsOverride ?? 0),
      merchantDeck,
      merchantRow: initMarket.map((card) => ({ card, spices: emptyBag() })),
      pointDeck,
      pointRow,
      goldCoinsRemaining: players.length * 2,
      silverCoinsRemaining: players.length * 2,
    };
  },

  getActivePlayers(state: CenturyState): string[] {
    if (state.phase === 'GAME_OVER') return [];
    const current = state.players[state.turnIndex];
    return current ? [current.id] : [];
  },

  validateAction(state: CenturyState, playerId: string, action: CenturyAction) {
    if (state.phase === 'GAME_OVER') {
      return { ok: false, error: 'Game is already over' };
    }
    if (!action || typeof action !== 'object') {
      return { ok: false, error: 'Invalid action payload' };
    }
    const player = state.players[state.turnIndex];
    if (!player || player.id !== playerId) {
      return { ok: false, error: 'Not your turn' };
    }

    if (state.phase === 'DISCARD_EXCESS') {
      if (action.type !== 'DISCARD_EXCESS') {
        return { ok: false, error: 'Must discard excess spices down to 10' };
      }
      if (!Array.isArray(action.spices)) {
        return { ok: false, error: 'Invalid spices list' };
      }
      const needed = totalSpices(player.caravan) - 10;
      if (action.spices.length !== needed) {
        return { ok: false, error: `Must discard exactly ${needed} spice(s)` };
      }
      const counts = { ...player.caravan };
      for (const s of action.spices) {
        if (!isValidSpice(s)) return { ok: false, error: 'Invalid spice type' };
        if (counts[s] <= 0) return { ok: false, error: `Not enough ${s} spices to discard` };
        counts[s] -= 1;
      }
      return { ok: true };
    }

    switch (action.type) {
      case 'PLAY_MERCHANT': {
        if (typeof action.cardId !== 'string') {
          return { ok: false, error: 'Invalid card id' };
        }
        const card = player.hand.find((c) => c.id === action.cardId);
        if (!card) return { ok: false, error: 'Card not in your hand' };
        if (card.kind === 'upgrade') {
          const steps = action.upgradeSteps ?? [];
          if (!Array.isArray(steps) || !steps.every(isValidSpice)) {
            return { ok: false, error: 'Invalid upgrade spice list' };
          }
          const res = applyUpgradeSteps(player.caravan, steps, card.upgradeSteps ?? 0);
          if (!res.ok) return res;
        } else if (card.kind === 'trade') {
          const repeat = action.repeat ?? 1;
          if (!Number.isInteger(repeat) || repeat < 1 || repeat > 10) {
            return { ok: false, error: 'Trade repeat must be an integer between 1 and 10' };
          }
          if (!card.give || !canAfford(player.caravan, card.give, repeat)) {
            return { ok: false, error: 'Not enough spices for this trade' };
          }
        }
        return { ok: true };
      }
      case 'ACQUIRE_MERCHANT': {
        if (
          !Number.isInteger(action.rowIndex) ||
          action.rowIndex < 0 ||
          action.rowIndex >= state.merchantRow.length
        ) {
          return { ok: false, error: 'Invalid market slot' };
        }
        if (!Array.isArray(action.paymentSpices) || action.paymentSpices.length !== action.rowIndex) {
          return { ok: false, error: `Must pay ${action.rowIndex} spice(s) to acquire this slot` };
        }
        const counts = { ...player.caravan };
        for (const s of action.paymentSpices) {
          if (!isValidSpice(s)) return { ok: false, error: 'Invalid payment spice type' };
          if (counts[s] <= 0) return { ok: false, error: `Not enough ${s} spice to pay` };
          counts[s] -= 1;
        }
        return { ok: true };
      }
      case 'CLAIM_POINT': {
        if (
          !Number.isInteger(action.rowIndex) ||
          action.rowIndex < 0 ||
          action.rowIndex >= state.pointRow.length
        ) {
          return { ok: false, error: 'Invalid point card slot' };
        }
        const card = state.pointRow[action.rowIndex]!;
        if (!canAfford(player.caravan, card.cost)) {
          return { ok: false, error: 'Cannot afford this point card' };
        }
        return { ok: true };
      }
      case 'REST': {
        if (player.discard.length === 0) {
          return { ok: false, error: 'No played cards to pick up' };
        }
        return { ok: true };
      }
      case 'DISCARD_EXCESS':
        return { ok: false, error: 'No excess spices to discard' };
      default:
        return { ok: false, error: 'Unknown action type' };
    }
  },

  applyAction(state: CenturyState, playerId: string, action: CenturyAction): {
    state: CenturyState;
    summary: string;
    revealedHiddenInfo?: boolean;
  } {
    const pIdx = state.turnIndex;
    const player = state.players[pIdx]!;

    if (action.type === 'DISCARD_EXCESS') {
      const nextCaravan = { ...player.caravan };
      for (const s of action.spices) nextCaravan[s] -= 1;
      const players = state.players.map((p, i) => (i === pIdx ? { ...p, caravan: nextCaravan } : p));
      return {
        state: advanceTurn({ ...state, players }),
        summary: `${player.name} discarded ${action.spices.length} excess spice(s)`,
      };
    }

    if (action.type === 'PLAY_MERCHANT') {
      const card = player.hand.find((c) => c.id === action.cardId)!;
      let nextCaravan = { ...player.caravan };
      if (card.kind === 'produce' && card.produce) {
        nextCaravan = addBags(nextCaravan, card.produce);
      } else if (card.kind === 'upgrade') {
        const res = applyUpgradeSteps(nextCaravan, action.upgradeSteps ?? [], card.upgradeSteps ?? 0);
        if (res.ok) nextCaravan = res.next;
      } else if (card.kind === 'trade' && card.give && card.receive) {
        const repeat = action.repeat ?? 1;
        nextCaravan = subtractBag(nextCaravan, card.give, repeat);
        nextCaravan = addBags(nextCaravan, card.receive, repeat);
      }
      const nextHand = player.hand.filter((c) => c.id !== card.id);
      const nextDiscard = [...player.discard, card];
      const players = state.players.map((p, i) =>
        i === pIdx ? { ...p, caravan: nextCaravan, hand: nextHand, discard: nextDiscard } : p,
      );
      const needsDiscard = totalSpices(nextCaravan) > 10;
      const baseNext: CenturyState = { ...state, players };
      return {
        state: needsDiscard ? { ...baseNext, phase: 'DISCARD_EXCESS' } : advanceTurn(baseNext),
        summary: `${player.name} played ${card.label}`,
      };
    }

    if (action.type === 'ACQUIRE_MERCHANT') {
      let nextCaravan = { ...player.caravan };
      const nextRow = state.merchantRow.map((slot) => ({
        card: slot.card,
        spices: { ...slot.spices },
      }));
      for (let i = 0; i < action.rowIndex; i++) {
        const spice = action.paymentSpices[i]!;
        nextCaravan[spice] -= 1;
        nextRow[i]!.spices[spice] += 1;
      }
      const target = nextRow.splice(action.rowIndex, 1)[0]!;
      nextCaravan = addBags(nextCaravan, target.spices);

      let nextDeck = state.merchantDeck;
      if (nextDeck.length > 0) {
        const { drawn, rest } = drawFromDeck(nextDeck, 1);
        nextDeck = rest;
        nextRow.push({ card: drawn[0]!, spices: emptyBag() });
      }

      const players = state.players.map((p, i) =>
        i === pIdx
          ? { ...p, caravan: nextCaravan, hand: [...p.hand, target.card] }
          : p,
      );
      const needsDiscard = totalSpices(nextCaravan) > 10;
      const baseNext: CenturyState = {
        ...state,
        players,
        merchantRow: nextRow,
        merchantDeck: nextDeck,
      };
      return {
        state: needsDiscard ? { ...baseNext, phase: 'DISCARD_EXCESS' } : advanceTurn(baseNext),
        summary: `${player.name} acquired "${target.card.label}"`,
        revealedHiddenInfo: nextDeck.length !== state.merchantDeck.length,
      };
    }

    if (action.type === 'CLAIM_POINT') {
      const card = state.pointRow[action.rowIndex]!;
      const nextCaravan = subtractBag(player.caravan, card.cost);
      let goldGained = 0;
      let silverGained = 0;
      let goldCoinsRemaining = state.goldCoinsRemaining;
      let silverCoinsRemaining = state.silverCoinsRemaining;

      if (action.rowIndex === 0) {
        if (goldCoinsRemaining > 0) {
          goldGained = 1;
          goldCoinsRemaining -= 1;
        } else if (silverCoinsRemaining > 0) {
          silverGained = 1;
          silverCoinsRemaining -= 1;
        }
      } else if (action.rowIndex === 1 && goldCoinsRemaining > 0 && silverCoinsRemaining > 0) {
        silverGained = 1;
        silverCoinsRemaining -= 1;
      }

      const nextPointRow = state.pointRow.filter((_, idx) => idx !== action.rowIndex);
      let nextPointDeck = state.pointDeck;
      if (nextPointDeck.length > 0) {
        const { drawn, rest } = drawFromDeck(nextPointDeck, 1);
        nextPointDeck = rest;
        nextPointRow.push(drawn[0]!);
      }

      const claimedPoints = [...player.claimedPoints, card];
      const threshold = state.targetPointCards ?? targetPointCount(state.players.length);
      const endTriggeredBy =
        state.endTriggeredBy ?? (claimedPoints.length >= threshold ? playerId : null);

      const players = state.players.map((p, i) =>
        i === pIdx
          ? {
              ...p,
              caravan: nextCaravan,
              claimedPoints,
              goldCoins: p.goldCoins + goldGained,
              silverCoins: p.silverCoins + silverGained,
            }
          : p,
      );

      const coinNote = goldGained ? ' (+Gold)' : silverGained ? ' (+Silver)' : '';
      return {
        state: advanceTurn({
          ...state,
          players,
          pointRow: nextPointRow,
          pointDeck: nextPointDeck,
          goldCoinsRemaining,
          silverCoinsRemaining,
          endTriggeredBy,
        }),
        summary: `${player.name} claimed ${card.points} VP card${coinNote}`,
        revealedHiddenInfo: nextPointDeck.length !== state.pointDeck.length,
      };
    }

    // REST
    const players = state.players.map((p, i) =>
      i === pIdx ? { ...p, hand: [...p.hand, ...p.discard], discard: [] } : p,
    );
    return {
      state: advanceTurn({ ...state, players }),
      summary: `${player.name} rested and reclaimed ${player.discard.length} card(s)`,
    };
  },

  maskState(state: CenturyState, viewerId: string | null): CenturyView {
    const revealAll = state.phase === 'GAME_OVER';
    return {
      players: state.players.map((p) => {
        const canSeeSecret = revealAll || p.id === viewerId;
        return {
          id: p.id,
          name: p.name,
          avatar: p.avatar,
          color: p.color,
          caravan: p.caravan,
          handCount: p.hand.length,
          hand: canSeeSecret ? p.hand : null,
          discardCount: p.discard.length,
          discard: p.discard,
          claimedCount: p.claimedPoints.length,
          claimedPoints: canSeeSecret ? p.claimedPoints : null,
          claimedPointsTotal: canSeeSecret
            ? p.claimedPoints.reduce((acc, c) => acc + c.points, 0)
            : null,
          goldCoins: p.goldCoins,
          silverCoins: p.silverCoins,
        };
      }),
      turnIndex: state.turnIndex,
      firstPlayerId: state.players[0]!.id,
      currentPlayerId: state.players[state.turnIndex]!.id,
      roundNumber: state.roundNumber,
      phase: state.phase,
      endTriggeredBy: state.endTriggeredBy,
      merchantDeckCount: state.merchantDeck.length,
      merchantRow: state.merchantRow,
      pointDeckCount: state.pointDeck.length,
      pointRow: state.pointRow,
      goldCoinsRemaining: state.goldCoinsRemaining,
      silverCoinsRemaining: state.silverCoinsRemaining,
      targetPointCards: state.targetPointCards ?? targetPointCount(state.players.length),
    };
  },

  isGameOver(state: CenturyState): boolean {
    return state.phase === 'GAME_OVER';
  },

  getScores(state: CenturyState): GameScore[] {
    return rankScores(
      state.players.map((p, idx) => {
        const cardVp = p.claimedPoints.reduce((acc, c) => acc + c.points, 0);
        const coinVp = p.goldCoins * 3 + p.silverCoins;
        const spiceVp = p.caravan.red + p.caravan.green + p.caravan.brown;
        return {
          playerId: p.id,
          score: cardVp + coinVp + spiceVp,
          // Official Century rule: later in turn order wins ties
          tieBreaker: idx,
          breakdown: {
            'Point Cards': cardVp,
            Coins: coinVp,
            'Non-Yellow Spices': spiceVp,
          },
        };
      }),
    );
  },

  botAction(
    state: CenturyState,
    playerId: string,
    rng: SeededRNG,
    difficulty: BotDifficulty = 'tactical',
  ): CenturyAction | null {
    const player = state.players.find((p) => p.id === playerId);
    if (!player) return null;

    const WEIGHT: Record<SpiceType, number> = { yellow: 1, red: 2, green: 3, brown: 4 };
    const bagValue = (b: Partial<SpiceBag>): number =>
      (b.yellow ?? 0) * 1 + (b.red ?? 0) * 2 + (b.green ?? 0) * 3 + (b.brown ?? 0) * 4;
    const weightedDeficit = (have: SpiceBag, cost: SpiceBag): number =>
      SPICE_ORDER.reduce((sum, s) => sum + Math.max(0, cost[s] - have[s]) * WEIGHT[s], 0);
    const effectivePoints = (idx: number, basePts: number): number =>
      basePts +
      (idx === 0 && state.goldCoinsRemaining > 0
        ? 3
        : idx === 1 && state.silverCoinsRemaining > 0
          ? 1
          : 0);

    // Pick best target point card
    let targetCost: SpiceBag = { yellow: 0, red: 0, green: 1, brown: 1 };
    let bestTargetRatio = -1;
    state.pointRow.forEach((c, idx) => {
      const ratio = effectivePoints(idx, c.points) / (1 + weightedDeficit(player.caravan, c.cost));
      if (ratio > bestTargetRatio) {
        bestTargetRatio = ratio;
        targetCost = c.cost;
      }
    });

    if (state.phase === 'DISCARD_EXCESS') {
      const need = totalSpices(player.caravan) - 10;
      const toDiscard: SpiceType[] = [];
      const temp = { ...player.caravan };
      // First discard surplus spices beyond target point card cost (lowest tier first)
      for (const s of SPICE_ORDER) {
        while (temp[s] > targetCost[s] && toDiscard.length < need) {
          temp[s] -= 1;
          toDiscard.push(s);
        }
      }
      // Fallback: discard lowest tier remaining
      for (const s of SPICE_ORDER) {
        while (temp[s] > 0 && toDiscard.length < need) {
          temp[s] -= 1;
          toDiscard.push(s);
        }
      }
      return { type: 'DISCARD_EXCESS', spices: toDiscard };
    }

    // 1. Immediate Claim: highest effective value (base + Gold/Silver coin bonus)
    let bestPointIdx = -1;
    let bestPointVal = -1;
    state.pointRow.forEach((c, idx) => {
      const eff = effectivePoints(idx, c.points);
      if (canAfford(player.caravan, c.cost) && eff > bestPointVal) {
        bestPointVal = eff;
        bestPointIdx = idx;
      }
    });
    if (bestPointIdx >= 0) {
      return { type: 'CLAIM_POINT', rowIndex: bestPointIdx };
    }

    const curDeficit = weightedDeficit(player.caravan, targetCost);
    const curVal = bagValue(player.caravan);
    const makesAnyPointAffordable = (bag: SpiceBag) =>
      totalSpices(bag) <= 10 && state.pointRow.some((pc) => canAfford(bag, pc.cost));

    type ScoredMove = { action: CenturyAction; score: number };
    const moves: ScoredMove[] = [];

    const evalResultBag = (nextBag: SpiceBag): number => {
      const nextDeficit = weightedDeficit(nextBag, targetCost);
      const deficitGain = (curDeficit - nextDeficit) * 5;
      const rawGain = (bagValue(nextBag) - curVal) * 1.4;
      const affordBonus = makesAnyPointAffordable(nextBag) ? 30 : 0;
      const overflowPenalty = Math.max(0, totalSpices(nextBag) - 10) * 3.5;
      return deficitGain + rawGain + affordBonus - overflowPenalty;
    };

    // 2. Score every playable merchant card (with multi-repeat trades and smart upgrades)
    for (const card of player.hand) {
      if (card.kind === 'produce' && card.produce) {
        const nextBag = addBags(player.caravan, card.produce);
        moves.push({
          action: { type: 'PLAY_MERCHANT', cardId: card.id },
          score: evalResultBag(nextBag) + 1.5,
        });
      } else if (card.kind === 'trade' && card.give && card.receive) {
        for (let repeat = 1; repeat <= 4; repeat++) {
          if (!canAfford(player.caravan, card.give, repeat)) break;
          const afterGive = subtractBag(player.caravan, card.give, repeat);
          const nextBag = addBags(afterGive, card.receive, repeat);
          if (repeat > 1 && totalSpices(nextBag) > 12) break;
          moves.push({
            action: { type: 'PLAY_MERCHANT', cardId: card.id, repeat },
            score: evalResultBag(nextBag) + 2,
          });
        }
      } else if (card.kind === 'upgrade') {
        const maxSteps = card.upgradeSteps ?? 2;
        const steps: SpiceType[] = [];
        const copy = { ...player.caravan };
        for (let i = 0; i < maxSteps; i++) {
          let bestS: SpiceType | null = null;
          let bestGain = -Infinity;
          for (const s of ['yellow', 'red', 'green'] as SpiceType[]) {
            if (copy[s] <= 0) continue;
            const next = nextSpiceTier(s)!;
            const sim = { ...copy, [s]: copy[s] - 1, [next]: copy[next] + 1 };
            const gain = (weightedDeficit(copy, targetCost) - weightedDeficit(sim, targetCost)) * 5 + 1;
            if (gain > bestGain) {
              bestGain = gain;
              bestS = s;
            }
          }
          if (!bestS) break;
          copy[bestS] -= 1;
          copy[nextSpiceTier(bestS)!] += 1;
          steps.push(bestS);
        }
        if (steps.length > 0) {
          moves.push({
            action: { type: 'PLAY_MERCHANT', cardId: card.id, upgradeSteps: steps },
            score: evalResultBag(copy) + 1.8,
          });
        }
      }
    }

    // 3. Score acquiring affordable merchant cards (especially free slot 0 with bonus cubes)
    const deckCount = player.hand.length + player.discard.length;
    if (deckCount < 7 && state.merchantRow.length > 0) {
      const total = totalSpices(player.caravan);
      for (let idx = 0; idx < Math.min(3, state.merchantRow.length); idx++) {
        if (total < idx) break;
        const pay: SpiceType[] = [];
        const temp = { ...player.caravan };
        for (const s of SPICE_ORDER) {
          while (temp[s] > targetCost[s] && pay.length < idx) {
            temp[s] -= 1;
            pay.push(s);
          }
        }
        for (const s of SPICE_ORDER) {
          while (temp[s] > 0 && pay.length < idx) {
            temp[s] -= 1;
            pay.push(s);
          }
        }
        if (pay.length !== idx) continue;
        const slot = state.merchantRow[idx]!;
        const bonusVal = bagValue(slot.spices);
        const cardQuality =
          slot.card.kind === 'trade'
            ? (slot.card.receive ? bagValue(slot.card.receive) : 0) -
              (slot.card.give ? bagValue(slot.card.give) : 0) +
              2
            : slot.card.kind === 'upgrade'
              ? (slot.card.upgradeSteps ?? 2) * 1.4
              : slot.card.produce
                ? bagValue(slot.card.produce) * 1.1
                : 1;
        const acquireScore =
          cardQuality + bonusVal * 1.8 + (idx === 0 ? 3.5 : 0) - idx * 2.4 - (deckCount >= 5 ? 3 : 0);
        moves.push({
          action: { type: 'ACQUIRE_MERCHANT', rowIndex: idx, paymentSpices: pay },
          score: acquireScore,
        });
      }
    }

    // 4. Score REST when discard is meaningful
    if (player.discard.length > 0) {
      const bestHandScore = moves.length > 0 ? Math.max(...moves.map((m) => m.score)) : -Infinity;
      const discardHasGood = player.discard.some((c) => {
        if (c.kind === 'produce') return true;
        if (c.kind === 'trade' && c.give) return canAfford(player.caravan, c.give, 1);
        return c.kind === 'upgrade' && player.caravan.yellow + player.caravan.red + player.caravan.green > 0;
      });
      const restScore =
        player.discard.length * 1.8 +
        (player.hand.length <= 1 ? 6 : 0) +
        (discardHasGood && bestHandScore < 4 ? 5 : 0) -
        (player.hand.length >= 4 ? 4 : 0);
      moves.push({ action: { type: 'REST' }, score: restScore });
    }

    if (moves.length > 0) {
      moves.sort((a, b) => b.score - a.score);
      if (difficulty === 'chill' && moves.length >= 2 && rng.next() < 0.3) {
        return moves[1]!.action;
      }
      return moves[0]!.action;
    }

    if (player.discard.length > 0) return { type: 'REST' };
    if (state.merchantRow.length > 0) {
      return { type: 'ACQUIRE_MERCHANT', rowIndex: 0, paymentSpices: [] };
    }
    return null;
  },
};
