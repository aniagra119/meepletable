import {
  drawWithReshuffle,
  nextIndex,
  type ApplyActionResult,
  type BotDifficulty,
  type GameDefinition,
  type GameScore,
  type PlayerSeat,
  type SeededRNG,
  type ValidationFailure,
  type ValidationResult,
} from '@meepletable/engine';
import { buildVengeanceDeck, VENGEANCE_VALUE_COUNTS } from './data.js';
import type {
  PendingVengeanceItem,
  VengeanceAction,
  VengeanceCard,
  VengeanceOptions,
  VengeancePlayerState,
  VengeanceState,
  VengeanceView,
} from './types.js';

export function computeVengeanceRoundBreakdown(
  player: Pick<VengeancePlayerState, 'status' | 'numbers' | 'modifiers'>,
): {
  rawNumberSum: number;
  zeroed: boolean;
  halved: boolean;
  penaltyTotal: number;
  flip7Bonus: number;
  roundTotal: number;
  flipped7: boolean;
} {
  if (player.status === 'busted') {
    return {
      rawNumberSum: 0,
      zeroed: false,
      halved: false,
      penaltyTotal: 0,
      flip7Bonus: 0,
      roundTotal: 0,
      flipped7: false,
    };
  }
  const flipped7 = player.numbers.length >= 7;
  const rawNumberSum = player.numbers.reduce((s, c) => s + c.value, 0);
  const hasZero = player.numbers.some((c) => c.value === 0);
  const zeroed = hasZero && !flipped7;
  const afterZero = zeroed ? 0 : rawNumberSum;
  const halved = player.modifiers.some((m) => m.mod === 'div_2');
  const afterDiv = halved ? Math.floor(afterZero / 2) : afterZero;
  const penaltyTotal = player.modifiers
    .filter((m) => m.mod !== 'div_2')
    .reduce((s, m) => s + m.amount, 0);
  const flip7Bonus = flipped7 ? 15 : 0;
  const roundTotal = Math.max(0, afterDiv - penaltyTotal) + flip7Bonus;
  return { rawNumberSum, zeroed, halved, penaltyTotal, flip7Bonus, roundTotal, flipped7 };
}

function tableCardsOf(p: VengeancePlayerState): Array<Extract<VengeanceCard, { kind: 'number' | 'modifier' }>> {
  return [...p.numbers, ...p.modifiers];
}

function removeCardFromPlayer(
  p: VengeancePlayerState,
  cardId: string,
): { player: VengeancePlayerState; removed: Extract<VengeanceCard, { kind: 'number' | 'modifier' }> | null } {
  const nIdx = p.numbers.findIndex((c) => c.id === cardId);
  if (nIdx >= 0) {
    const removed = p.numbers[nIdx]!;
    return {
      player: { ...p, numbers: p.numbers.filter((_, i) => i !== nIdx) },
      removed,
    };
  }
  const mIdx = p.modifiers.findIndex((c) => c.id === cardId);
  if (mIdx >= 0) {
    const removed = p.modifiers[mIdx]!;
    return {
      player: { ...p, modifiers: p.modifiers.filter((_, i) => i !== mIdx) },
      removed,
    };
  }
  return { player: p, removed: null };
}

/**
 * Adds a number or modifier card onto a player's tableau and enforces:
 * - Unlucky 7: wipes all other numbers & modifiers (never busts!)
 * - Lucky 13: permits holding up to two 13s without busting; a 3rd 13 busts
 * - Flip 7: 7 cards in `numbers` ends the round immediately
 */
function placeCardOnPlayer(
  player: VengeancePlayerState,
  card: Extract<VengeanceCard, { kind: 'number' | 'modifier' }>,
): {
  player: VengeancePlayerState;
  discarded: VengeanceCard[];
  busted: boolean;
  flipped7: boolean;
  wiped: boolean;
} {
  if (card.kind === 'modifier') {
    return {
      player: { ...player, modifiers: [...player.modifiers, card] },
      discarded: [],
      busted: false,
      flipped7: false,
      wiped: false,
    };
  }

  if (card.special === 'unlucky_7') {
    const wipedCards = [...player.numbers, ...player.modifiers];
    return {
      player: { ...player, numbers: [card], modifiers: [] },
      discarded: wipedCards,
      busted: false,
      flipped7: false,
      wiped: true,
    };
  }

  // Check duplicate bust (with Lucky 13 exception allowing up to 2 thirteens)
  const sameVal = player.numbers.filter((c) => c.value === card.value);
  const hasLucky13 =
    card.special === 'lucky_13' || player.numbers.some((c) => c.special === 'lucky_13');
  const allowedCount = card.value === 13 && hasLucky13 ? 2 : 1;

  if (sameVal.length + 1 > allowedCount) {
    return {
      player: { ...player, status: 'busted' },
      discarded: [card],
      busted: true,
      flipped7: false,
      wiped: false,
    };
  }

  const nextNumbers = [...player.numbers, card];
  return {
    player: { ...player, numbers: nextNumbers },
    discarded: [],
    busted: false,
    flipped7: nextNumbers.length >= 7,
    wiped: false,
  };
}

function drawOne(
  state: VengeanceState,
  rng: SeededRNG,
): { card: VengeanceCard | null; state: VengeanceState } {
  const { drawn, deck, discard } = drawWithReshuffle(state.deck, state.discard, 1, rng);
  return { card: drawn[0] ?? null, state: { ...state, deck, discard } };
}

function getValidTargets(state: VengeanceState, item: PendingVengeanceItem): string[] {
  const nonBusted = state.players.filter((p) => p.status !== 'busted');
  if (item.kind === 'modifier') return nonBusted.map((p) => p.id);
  const act = item.card.action;
  if (act === 'flip_four' || act === 'just_one_more') return nonBusted.map((p) => p.id);
  if (act === 'discard') return nonBusted.filter((p) => tableCardsOf(p).length > 0).map((p) => p.id);
  if (act === 'steal') {
    return nonBusted
      .filter((p) => p.id !== item.ownerId && tableCardsOf(p).length > 0)
      .map((p) => p.id);
  }
  // swap: need at least 2 distinct non-busted players holding cards
  const holders = nonBusted.filter((p) => tableCardsOf(p).length > 0);
  return holders.length >= 2 ? holders.map((p) => p.id) : [];
}

function dealCardToPlayer(
  state: VengeanceState,
  targetIdx: number,
  card: VengeanceCard,
  opts: { deferQueue: boolean; resumeDeal: boolean },
): {
  state: VengeanceState;
  busted: boolean;
  flipped7: boolean;
  log: string;
} {
  const target = state.players[targetIdx]!;
  if (card.kind === 'number') {
    const placed = placeCardOnPlayer(target, card);
    const nextPlayers = state.players.map((p, i) => (i === targetIdx ? placed.player : p));
    const log = placed.wiped
      ? `${target.name} drew UNLUCKY 7 — wiped all other cards!`
      : placed.busted
        ? `${target.name} drew duplicate ${card.label} and BUSTED!`
        : placed.flipped7
          ? `${target.name} flipped ${card.label} — FLIP 7 (+15 bonus)!`
          : `${target.name} flipped ${card.label}`;
    return {
      state: {
        ...state,
        players: nextPlayers,
        discard: [...state.discard, ...placed.discarded],
        roundEndedByFlip7: placed.flipped7 ? target.id : state.roundEndedByFlip7,
      },
      busted: placed.busted,
      flipped7: placed.flipped7,
      log,
    };
  }

  const pending: PendingVengeanceItem =
    card.kind === 'modifier'
      ? { kind: 'modifier', ownerId: target.id, card, resumeDeal: opts.resumeDeal }
      : { kind: 'action', ownerId: target.id, card, resumeDeal: opts.resumeDeal };

  return {
    state: {
      ...state,
      pendingQueue: opts.deferQueue
        ? [...state.pendingQueue, pending]
        : [pending, ...state.pendingQueue],
    },
    busted: false,
    flipped7: false,
    log: `${target.name} drew ${card.label}`,
  };
}

function finalizeRound(state: VengeanceState, reason: string): VengeanceState {
  const nextPlayers = state.players.map((p) => {
    const b = computeVengeanceRoundBreakdown(p);
    const nextScore = p.score + b.roundTotal;
    return {
      ...p,
      lastRoundScore: b.roundTotal,
      score: nextScore,
      history: [
        ...p.history,
        {
          round: state.roundNumber,
          rawNumberSum: b.rawNumberSum,
          zeroed: b.zeroed,
          halved: b.halved,
          penaltyTotal: b.penaltyTotal,
          flip7Bonus: b.flip7Bonus,
          roundTotal: b.roundTotal,
          cumulative: nextScore,
          busted: p.status === 'busted',
          flipped7: b.flipped7,
        },
      ],
    };
  });
  const maxScore = Math.max(...nextPlayers.map((p) => p.score));
  const leaders = nextPlayers.filter((p) => p.score === maxScore);
  const gameOver = maxScore >= state.targetScore && leaders.length === 1;
  const tiedAtTarget = maxScore >= state.targetScore && leaders.length > 1;
  return {
    ...state,
    players: nextPlayers,
    pendingQueue: [],
    dealingQueue: [],
    phase: gameOver ? 'GAME_OVER' : 'ROUND_SUMMARY',
    lastEvent: tiedAtTarget
      ? `${reason} · Tied at ${maxScore} pts — tiebreaker round!`
      : reason,
  };
}

function continueGameFlow(
  state: VengeanceState,
  rng: SeededRNG,
  fromIdx: number,
  logs: string[],
  advanceTurn: boolean,
): VengeanceState {
  let cur = state;

  if (cur.roundEndedByFlip7) {
    const winner = cur.players.find((p) => p.id === cur.roundEndedByFlip7);
    return finalizeRound(
      cur,
      `${logs.join(' · ')} · Round ended — ${winner?.name ?? 'Player'} hit FLIP 7!`,
    );
  }

  // Drain pending modifiers / actions (fizzling any with zero legal targets)
  const drainPending = (): VengeanceState | null => {
    while (cur.pendingQueue.length > 0) {
      const head = cur.pendingQueue[0]!;
      const targets = getValidTargets(cur, head);
      if (targets.length === 0) {
        cur = {
          ...cur,
          pendingQueue: cur.pendingQueue.slice(1),
          discard: [...cur.discard, head.card],
        };
        logs.push(`${head.card.label} had no valid target (discarded)`);
        continue;
      }
      return {
        ...cur,
        phase: head.kind === 'modifier' ? 'RESOLVE_MODIFIER' : 'RESOLVE_ACTION',
        lastEvent: logs.join(' · '),
      };
    }
    return null;
  };

  const pausedInitial = drainPending();
  if (pausedInitial) return pausedInitial;

  // Finish opening deal
  while (cur.dealingQueue.length > 0) {
    const [nextId, ...restQueue] = cur.dealingQueue;
    const pIdx = cur.players.findIndex((p) => p.id === nextId);
    cur = { ...cur, dealingQueue: restQueue };
    if (pIdx < 0 || cur.players[pIdx]!.status !== 'active') continue;
    const drawn = drawOne(cur, rng);
    cur = drawn.state;
    if (!drawn.card) break;
    const dealt = dealCardToPlayer(cur, pIdx, drawn.card, {
      deferQueue: false,
      resumeDeal: true,
    });
    cur = dealt.state;
    logs.push(dealt.log);
    if (cur.roundEndedByFlip7) return finalizeRound(cur, logs.join(' · '));
    const pausedDeal = drainPending();
    if (pausedDeal) return pausedDeal;
  }

  const activeCount = cur.players.filter((p) => p.status === 'active').length;
  if (activeCount === 0) {
    return finalizeRound(cur, `${logs.join(' · ')} · Round over!`);
  }

  const n = cur.players.length;
  let nextTurn = advanceTurn ? nextIndex(fromIdx, n) : fromIdx;
  if (cur.players[nextTurn]!.status !== 'active') {
    for (let step = 1; step <= n; step++) {
      const candidate = (fromIdx + step) % n;
      if (cur.players[candidate]!.status === 'active') {
        nextTurn = candidate;
        break;
      }
    }
  }

  return {
    ...cur,
    turnIndex: nextTurn,
    phase: 'TURN',
    lastEvent: logs.join(' · '),
  };
}

function startNewRound(
  players: VengeancePlayerState[],
  dealerIndex: number,
  roundNumber: number,
  deck: VengeanceCard[],
  discard: VengeanceCard[],
  targetScore: number,
  rng: SeededRNG,
): VengeanceState {
  const n = players.length;
  const starterIdx = nextIndex(dealerIndex, n);
  const dealingQueue: string[] = [];
  for (let i = 0; i < n; i++) {
    dealingQueue.push(players[(starterIdx + i) % n]!.id);
  }
  const initial: VengeanceState = {
    players: players.map((p) => ({
      ...p,
      status: 'active',
      numbers: [],
      modifiers: [],
      lastRoundScore: 0,
    })),
    dealerIndex,
    turnIndex: starterIdx,
    roundNumber,
    phase: 'TURN',
    deck,
    discard,
    dealingQueue,
    pendingQueue: [],
    roundEndedByFlip7: null,
    targetScore,
    lastEvent: `Round ${roundNumber} dealt!`,
  };
  return continueGameFlow(initial, rng, starterIdx, [`Round ${roundNumber}`], false);
}

export const flip7VengeanceGame: GameDefinition<
  VengeanceState,
  VengeanceAction,
  VengeanceView,
  VengeanceOptions
> = {
  meta: {
    id: 'flip-7-vengeance',
    name: 'Flip 7: With a Vengeance',
    tagline: 'Cutthroat 0–13 push-your-luck with Unlucky 7, Lucky 13, Steal, Swap & red penalties',
    minPlayers: 2,
    maxPlayers: 8,
    estimatedMinutes: 25,
    complexity: 'Light',
    categories: ['Push Your Luck', 'Take That', 'Party'],
    supportsAsync: false,
    supportsTeams: false,
    accentColor: '#f43f5e',
    rulesSummary: [
      'Deck goes 0–13 (108 cards): Zero forces you to keep hitting & zeros your score unless Flip 7; Unlucky 7 wipes your row (never busts); Lucky 13 lets you hold two 13s!',
      'Stayed players are STILL VALID TARGETS until the round ends — hit leaders with ÷2, -2..-10 modifiers, Flip Four, Just One More, Steal, Swap, or Discard.',
      'Red penalties apply as: floor(numberSum / 2) if ÷2 is present, then subtract flat penalties (min 0), then add +15 if you hit Flip 7.',
      'First sole leader to 200+ points wins (ties play tiebreaker rounds)!',
    ],
  },
  defaultOptions: {
    targetScore: 200,
  },
  optionFields: [
    {
      key: 'targetScore',
      label: 'Target Score',
      type: 'select',
      options: [
        { value: 200, label: 'Standard (200 pts)' },
        { value: 120, label: 'Quick (120 pts)' },
      ],
    },
  ],
  undoPolicy: 'never',

  setup(players: PlayerSeat[], options: VengeanceOptions, rng: SeededRNG): VengeanceState {
    const deck = rng.shuffle(buildVengeanceDeck());
    const playerStates: VengeancePlayerState[] = players.map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      status: 'active',
      numbers: [],
      modifiers: [],
      lastRoundScore: 0,
      score: 0,
      history: [],
    }));
    const targetScore = options?.targetScore === 120 ? 120 : 200;
    return startNewRound(playerStates, 0, 1, deck, [], targetScore, rng);
  },

  getActivePlayers(state: VengeanceState): string[] {
    if (state.phase === 'GAME_OVER') return [];
    if (state.phase === 'RESOLVE_MODIFIER' || state.phase === 'RESOLVE_ACTION') {
      const head = state.pendingQueue[0];
      return head ? [head.ownerId] : [];
    }
    if (state.phase === 'ROUND_SUMMARY') {
      const starter = state.players[nextIndex(state.dealerIndex, state.players.length)];
      return starter ? [starter.id] : [];
    }
    const cur = state.players[state.turnIndex];
    return cur ? [cur.id] : [];
  },

  validateAction(
    state: VengeanceState,
    playerId: string,
    action: VengeanceAction,
  ): ValidationResult | ValidationFailure {
    if (state.phase === 'GAME_OVER') return { ok: false, error: 'Game is already over' };
    if (!action || typeof action !== 'object') return { ok: false, error: 'Invalid action' };

    if (state.phase === 'ROUND_SUMMARY') {
      const starter = state.players[nextIndex(state.dealerIndex, state.players.length)];
      if (action.type !== 'NEXT_ROUND') return { ok: false, error: 'Start next round first' };
      if (!starter || starter.id !== playerId) {
        return { ok: false, error: `Waiting for ${starter?.name ?? 'round starter'} to deal` };
      }
      return { ok: true };
    }

    if (state.phase === 'RESOLVE_MODIFIER') {
      const head = state.pendingQueue[0];
      if (!head || head.kind !== 'modifier' || head.ownerId !== playerId) {
        return { ok: false, error: 'Not your modifier to assign' };
      }
      if (action.type !== 'ASSIGN_MODIFIER') {
        return { ok: false, error: `Assign ${head.card.label} to a non-busted player` };
      }
      const valid = getValidTargets(state, head);
      if (!valid.includes(action.targetPlayerId)) {
        return { ok: false, error: 'Target player is busted or invalid' };
      }
      return { ok: true };
    }

    if (state.phase === 'RESOLVE_ACTION') {
      const head = state.pendingQueue[0];
      if (!head || head.kind !== 'action' || head.ownerId !== playerId) {
        return { ok: false, error: 'Not your action card to resolve' };
      }
      if (action.type !== 'RESOLVE_ACTION') {
        return { ok: false, error: `Resolve ${head.card.label} first` };
      }
      const act = head.card.action;
      if (act === 'flip_four' || act === 'just_one_more') {
        if (!action.targetPlayerId || !getValidTargets(state, head).includes(action.targetPlayerId)) {
          return { ok: false, error: 'Pick a valid non-busted player' };
        }
        return { ok: true };
      }
      if (act === 'discard' || act === 'steal') {
        if (!action.targetPlayerId || !action.cardId) {
          return { ok: false, error: 'Pick a target player and card' };
        }
        if (act === 'steal' && action.targetPlayerId === head.ownerId) {
          return { ok: false, error: 'Cannot steal from yourself' };
        }
        const target = state.players.find(
          (p) => p.id === action.targetPlayerId && p.status !== 'busted',
        );
        if (!target || !tableCardsOf(target).some((c) => c.id === action.cardId)) {
          return { ok: false, error: 'Selected card is not available on that player' };
        }
        return { ok: true };
      }
      // swap
      if (!action.playerAId || !action.cardAId || !action.playerBId || !action.cardBId) {
        return { ok: false, error: 'Pick two different players and one card from each to swap' };
      }
      if (action.playerAId === action.playerBId) {
        return { ok: false, error: 'Swap must target two different players' };
      }
      const pA = state.players.find((p) => p.id === action.playerAId && p.status !== 'busted');
      const pB = state.players.find((p) => p.id === action.playerBId && p.status !== 'busted');
      if (
        !pA ||
        !pB ||
        !tableCardsOf(pA).some((c) => c.id === action.cardAId) ||
        !tableCardsOf(pB).some((c) => c.id === action.cardBId)
      ) {
        return { ok: false, error: 'Selected swap cards are invalid' };
      }
      return { ok: true };
    }

    const cur = state.players[state.turnIndex];
    if (!cur || cur.id !== playerId) return { ok: false, error: 'Not your turn' };
    if (action.type === 'HIT') return { ok: true };
    if (action.type === 'STAY') {
      const hasZero = cur.numbers.some((c) => c.value === 0);
      if (hasZero && cur.numbers.length < 7 && (state.deck.length > 0 || state.discard.length > 0)) {
        return { ok: false, error: 'Zero curse: you must HIT while holding 0!' };
      }
      const hasAny = cur.numbers.length > 0 || cur.modifiers.length > 0;
      if (!hasAny && (state.deck.length > 0 || state.discard.length > 0)) {
        return { ok: false, error: 'You must HIT when holding no cards' };
      }
      return { ok: true };
    }
    return { ok: false, error: 'Invalid Flip 7 Vengeance action' };
  },

  applyAction(
    state: VengeanceState,
    _playerId: string,
    action: VengeanceAction,
    rng: SeededRNG,
  ): ApplyActionResult<VengeanceState> {
    if (action.type === 'NEXT_ROUND') {
      const collected: VengeanceCard[] = [];
      for (const p of state.players) collected.push(...p.numbers, ...p.modifiers);
      const nextDealer = nextIndex(state.dealerIndex, state.players.length);
      const nextState = startNewRound(
        state.players,
        nextDealer,
        state.roundNumber + 1,
        state.deck,
        [...state.discard, ...collected],
        state.targetScore,
        rng,
      );
      return { state: nextState, summary: `Round ${state.roundNumber + 1} started`, revealedHiddenInfo: true };
    }

    if (action.type === 'STAY') {
      const actorIdx = state.turnIndex;
      const actor = state.players[actorIdx]!;
      const pts = computeVengeanceRoundBreakdown(actor).roundTotal;
      const nextPlayers = state.players.map((p, i) =>
        i === actorIdx ? { ...p, status: 'stayed' as const } : p,
      );
      const log = `${actor.name} stayed (currently ${pts} pts — still targetable!)`;
      return {
        state: continueGameFlow({ ...state, players: nextPlayers }, rng, actorIdx, [log], true),
        summary: log,
        revealedHiddenInfo: false,
      };
    }

    if (action.type === 'HIT') {
      const actorIdx = state.turnIndex;
      const drawn = drawOne(state, rng);
      if (!drawn.card) {
        return {
          state: finalizeRound(drawn.state, 'Deck exhausted — round scored'),
          summary: 'Deck exhausted',
          revealedHiddenInfo: true,
        };
      }
      const dealt = dealCardToPlayer(drawn.state, actorIdx, drawn.card, {
        deferQueue: false,
        resumeDeal: false,
      });
      const nextState = continueGameFlow(
        dealt.state,
        rng,
        actorIdx,
        [dealt.log],
        dealt.state.pendingQueue.length === 0,
      );
      return { state: nextState, summary: dealt.log, revealedHiddenInfo: true };
    }

    if (action.type === 'ASSIGN_MODIFIER') {
      const head = state.pendingQueue[0]!;
      if (head.kind !== 'modifier') return { state, summary: 'No modifier', revealedHiddenInfo: false };
      const targetIdx = state.players.findIndex((p) => p.id === action.targetPlayerId);
      const target = state.players[targetIdx]!;
      const owner = state.players.find((p) => p.id === head.ownerId)!;
      const placed = placeCardOnPlayer(target, head.card);
      const nextPlayers = state.players.map((p, i) => (i === targetIdx ? placed.player : p));
      const log = `${owner.name} slapped ${head.card.label} on ${target.name}`;
      const nextState = continueGameFlow(
        { ...state, players: nextPlayers, pendingQueue: state.pendingQueue.slice(1) },
        rng,
        state.turnIndex,
        [log],
        !head.resumeDeal,
      );
      return { state: nextState, summary: log, revealedHiddenInfo: true };
    }

    // RESOLVE_ACTION
    const head = state.pendingQueue[0]!;
    if (head.kind !== 'action') return { state, summary: 'No action', revealedHiddenInfo: false };
    const ownerIdx = state.players.findIndex((p) => p.id === head.ownerId);
    const owner = state.players[ownerIdx]!;
    let cur: VengeanceState = {
      ...state,
      pendingQueue: state.pendingQueue.slice(1),
      discard: [...state.discard, head.card],
    };
    const logs: string[] = [];
    const act = head.card.action;

    if (act === 'just_one_more') {
      const targetIdx = cur.players.findIndex((p) => p.id === action.targetPlayerId);
      const target = cur.players[targetIdx]!;
      logs.push(`${owner.name} forced Just One More on ${target.name}`);
      const drawn = drawOne(cur, rng);
      cur = drawn.state;
      if (drawn.card) {
        const dealt = dealCardToPlayer(cur, targetIdx, drawn.card, {
          deferQueue: true,
          resumeDeal: Boolean(head.resumeDeal),
        });
        cur = dealt.state;
        logs.push(dealt.log);
        // After resolving their forced draw, target immediately stays if not busted / ended
        if (cur.players[targetIdx]!.status !== 'busted' && !cur.roundEndedByFlip7) {
          cur = {
            ...cur,
            players: cur.players.map((p, i) =>
              i === targetIdx ? { ...p, status: 'stayed' as const } : p,
            ),
          };
        }
      }
    } else if (act === 'flip_four') {
      const targetIdx = cur.players.findIndex((p) => p.id === action.targetPlayerId);
      const target = cur.players[targetIdx]!;
      logs.push(`${owner.name} hit ${target.name} with FLIP FOUR!`);
      for (let step = 0; step < 4; step++) {
        if (cur.players[targetIdx]!.status === 'busted' || cur.roundEndedByFlip7) break;
        const drawn = drawOne(cur, rng);
        cur = drawn.state;
        if (!drawn.card) break;
        const dealt = dealCardToPlayer(cur, targetIdx, drawn.card, {
          deferQueue: true,
          resumeDeal: Boolean(head.resumeDeal),
        });
        cur = dealt.state;
        logs.push(dealt.log);
        if (dealt.busted || dealt.flipped7) break;
      }
      // If target busted during Flip Four, discard any actions/modifiers they revealed during it
      if (cur.players[targetIdx]!.status === 'busted' && cur.pendingQueue.length > 0) {
        const dropped = cur.pendingQueue.filter((item) => item.ownerId === target.id);
        cur = {
          ...cur,
          pendingQueue: cur.pendingQueue.filter((item) => item.ownerId !== target.id),
          discard: [...cur.discard, ...dropped.map((d) => d.card)],
        };
      }
    } else if (act === 'discard') {
      const targetIdx = cur.players.findIndex((p) => p.id === action.targetPlayerId);
      const target = cur.players[targetIdx]!;
      const { player: updated, removed } = removeCardFromPlayer(target, action.cardId!);
      if (removed) {
        cur = {
          ...cur,
          players: cur.players.map((p, i) => (i === targetIdx ? updated : p)),
          discard: [...cur.discard, removed],
        };
        logs.push(`${owner.name} forced ${target.name} to discard ${removed.label}`);
      }
    } else if (act === 'steal') {
      const targetIdx = cur.players.findIndex((p) => p.id === action.targetPlayerId);
      const target = cur.players[targetIdx]!;
      const { player: stripped, removed } = removeCardFromPlayer(target, action.cardId!);
      if (removed) {
        const placed = placeCardOnPlayer(cur.players[ownerIdx]!, removed);
        cur = {
          ...cur,
          players: cur.players.map((p, i) => {
            if (i === targetIdx) return stripped;
            if (i === ownerIdx) return placed.player;
            return p;
          }),
          discard: [...cur.discard, ...placed.discarded],
          roundEndedByFlip7: placed.flipped7 ? owner.id : cur.roundEndedByFlip7,
        };
        logs.push(
          `${owner.name} stole ${removed.label} from ${target.name}${
            placed.busted ? ' — BUSTED!' : placed.wiped ? ' — UNLUCKY 7 WIPE!' : ''
          }`,
        );
      }
    } else if (act === 'swap') {
      const idxA = cur.players.findIndex((p) => p.id === action.playerAId);
      const idxB = cur.players.findIndex((p) => p.id === action.playerBId);
      const pA = cur.players[idxA]!;
      const pB = cur.players[idxB]!;
      const remA = removeCardFromPlayer(pA, action.cardAId!);
      const remB = removeCardFromPlayer(pB, action.cardBId!);
      if (remA.removed && remB.removed) {
        const placedA = placeCardOnPlayer(remA.player, remB.removed);
        const placedB = placeCardOnPlayer(remB.player, remA.removed);
        const nextPlayers = cur.players.map((p, i) => {
          if (i === idxA) return placedA.player;
          if (i === idxB) return placedB.player;
          return p;
        });
        const flipWinner = placedA.flipped7 ? pA.id : placedB.flipped7 ? pB.id : cur.roundEndedByFlip7;
        cur = {
          ...cur,
          players: nextPlayers,
          discard: [...cur.discard, ...placedA.discarded, ...placedB.discarded],
          roundEndedByFlip7: flipWinner,
        };
        const extras: string[] = [];
        if (placedA.busted) extras.push(`${pA.name} BUSTED`);
        if (placedB.busted) extras.push(`${pB.name} BUSTED`);
        if (placedA.wiped) extras.push(`${pA.name} WIPED`);
        if (placedB.wiped) extras.push(`${pB.name} WIPED`);
        logs.push(
          `${owner.name} swapped ${pA.name}'s ${remA.removed.label} ↔ ${pB.name}'s ${remB.removed.label}${
            extras.length ? ` (${extras.join(', ')})` : ''
          }`,
        );
      }
    }

    const nextState = continueGameFlow(cur, rng, state.turnIndex, logs, !head.resumeDeal);
    return { state: nextState, summary: logs.join(' · '), revealedHiddenInfo: true };
  },

  maskState(state: VengeanceState): VengeanceView {
    const discardCountsByValue: Record<string, number> = {};
    for (const c of state.discard) {
      if (c.kind === 'number') {
        const k = String(c.value);
        discardCountsByValue[k] = (discardCountsByValue[k] ?? 0) + 1;
      }
    }
    const head = state.pendingQueue[0] ?? null;
    const starter = state.players[nextIndex(state.dealerIndex, state.players.length)];
    return {
      players: state.players.map((p) => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        color: p.color,
        status: p.status,
        numbers: p.numbers.map((c) => ({ ...c })),
        modifiers: p.modifiers.map((m) => ({ ...m })),
        hasZeroCurse: p.numbers.some((c) => c.value === 0),
        liveRoundScore: computeVengeanceRoundBreakdown(p).roundTotal,
        lastRoundScore: p.lastRoundScore,
        score: p.score,
        history: p.history.map((h) => ({ ...h })),
      })),
      dealerId: state.players[state.dealerIndex]?.id ?? '',
      roundStarterId: starter?.id ?? '',
      currentPlayerId:
        state.phase === 'RESOLVE_MODIFIER' || state.phase === 'RESOLVE_ACTION'
          ? (head?.ownerId ?? null)
          : state.phase === 'TURN'
            ? (state.players[state.turnIndex]?.id ?? null)
            : null,
      roundNumber: state.roundNumber,
      phase: state.phase,
      deckCount: state.deck.length,
      discardCount: state.discard.length,
      discardCountsByValue,
      pendingItem: head
        ? head.kind === 'modifier'
          ? {
              kind: 'modifier',
              ownerId: head.ownerId,
              card: { ...head.card },
              validTargetIds: getValidTargets(state, head),
            }
          : {
              kind: 'action',
              ownerId: head.ownerId,
              card: { ...head.card },
              validTargetIds: getValidTargets(state, head),
            }
        : null,
      roundEndedByFlip7: state.roundEndedByFlip7,
      targetScore: state.targetScore,
      lastEvent: state.lastEvent,
    };
  },

  isGameOver(state: VengeanceState): boolean {
    return state.phase === 'GAME_OVER';
  },

  getScores(state: VengeanceState): GameScore[] {
    const sorted = [...state.players].sort((a, b) => b.score - a.score);
    let rank = 1;
    return sorted.map((p, i) => {
      if (i > 0 && p.score !== sorted[i - 1]!.score) rank = i + 1;
      return {
        playerId: p.id,
        score: p.score,
        rank,
        breakdown: {
          roundsPlayed: p.history.length,
          flip7sHit: p.history.filter((h) => h.flipped7).length,
          busts: p.history.filter((h) => h.busted).length,
        },
      };
    });
  },

  botAction(
    state: VengeanceState,
    playerId: string,
    rng: SeededRNG,
    difficulty: BotDifficulty = 'tactical',
  ): VengeanceAction | null {
    if (state.phase === 'GAME_OVER') return null;

    if (state.phase === 'ROUND_SUMMARY') {
      const starter = state.players[nextIndex(state.dealerIndex, state.players.length)];
      return starter?.id === playerId ? { type: 'NEXT_ROUND' } : null;
    }

    const threatOf = (p: VengeancePlayerState) =>
      p.score + computeVengeanceRoundBreakdown(p).roundTotal * 1.6;

    if (state.phase === 'RESOLVE_MODIFIER') {
      const head = state.pendingQueue[0];
      if (!head || head.kind !== 'modifier' || head.ownerId !== playerId) return null;
      const targets = getValidTargets(state, head);
      const opps = targets.filter((id) => id !== playerId);
      const pool = opps.length > 0 ? opps : targets;
      if (difficulty === 'chill') {
        return { type: 'ASSIGN_MODIFIER', targetPlayerId: pool[Math.floor(rng.next() * pool.length)]! };
      }
      pool.sort((a, b) => {
        const pa = state.players.find((x) => x.id === a)!;
        const pb = state.players.find((x) => x.id === b)!;
        return threatOf(pb) - threatOf(pa);
      });
      return { type: 'ASSIGN_MODIFIER', targetPlayerId: pool[0]! };
    }

    if (state.phase === 'RESOLVE_ACTION') {
      const head = state.pendingQueue[0];
      if (!head || head.kind !== 'action' || head.ownerId !== playerId) return null;
      const act = head.card.action;
      const targets = getValidTargets(state, head);
      if (targets.length === 0) return null;
      const me = state.players.find((p) => p.id === playerId)!;

      if (act === 'flip_four' || act === 'just_one_more') {
        const opps = targets.filter((id) => id !== playerId);
        const pool = opps.length > 0 ? opps : targets;
        pool.sort((a, b) => {
          const pa = state.players.find((x) => x.id === a)!;
          const pb = state.players.find((x) => x.id === b)!;
          const scoreA = pa.numbers.length * 10 + threatOf(pa) * 0.25;
          const scoreB = pb.numbers.length * 10 + threatOf(pb) * 0.25;
          return scoreB - scoreA;
        });
        return { type: 'RESOLVE_ACTION', targetPlayerId: pool[0]! };
      }

      if (act === 'discard') {
        // Offload own Zero Curse or negative modifier first; else discard leader's best number
        if (targets.includes(playerId)) {
          const badOwn =
            me.numbers.find((c) => c.value === 0) ??
            me.numbers.find((c) => c.special === 'unlucky_7') ??
            me.modifiers[0];
          if (badOwn && difficulty === 'tactical') {
            return { type: 'RESOLVE_ACTION', targetPlayerId: playerId, cardId: badOwn.id };
          }
        }
        const opps = targets.filter((id) => id !== playerId);
        const pool = opps.length > 0 ? opps : targets;
        pool.sort((a, b) => {
          const pa = state.players.find((x) => x.id === a)!;
          const pb = state.players.find((x) => x.id === b)!;
          return threatOf(pb) - threatOf(pa);
        });
        const t = state.players.find((p) => p.id === pool[0]!)!;
        const bestCard =
          [...t.numbers].sort((a, b) => b.value - a.value)[0] ?? tableCardsOf(t)[0]!;
        return { type: 'RESOLVE_ACTION', targetPlayerId: t.id, cardId: bestCard.id };
      }

      if (act === 'steal') {
        // Prefer safe high number cards that don't bust us
        const options: Array<{ targetId: string; cardId: string; score: number }> = [];
        for (const tid of targets) {
          const t = state.players.find((p) => p.id === tid)!;
          for (const c of tableCardsOf(t)) {
            const sim = placeCardOnPlayer(me, c);
            let sc = 0;
            if (c.kind === 'number') {
              sc = sim.busted ? -100 : sim.wiped ? -60 : c.value * 4 + (c.special === 'lucky_13' ? 20 : 0);
              if (c.value === 0) sc -= 35;
              if (sim.flipped7) sc += 80;
            } else {
              sc = -30;
            }
            options.push({ targetId: tid, cardId: c.id, score: sc });
          }
        }
        options.sort((a, b) => b.score - a.score);
        const pick = options[0]!;
        return { type: 'RESOLVE_ACTION', targetPlayerId: pick.targetId, cardId: pick.cardId };
      }

      // swap: give lowest/cursed own card (or modifier) for leader's highest safe card
      if (targets.includes(playerId)) {
        const opps = targets.filter((id) => id !== playerId);
        const myCards = tableCardsOf(me);
        const giveCard =
          myCards.find((c) => c.kind === 'modifier') ??
          myCards.find((c) => c.kind === 'number' && c.value === 0) ??
          [...myCards].sort((a, b) => {
            const va = a.kind === 'number' ? a.value : -10;
            const vb = b.kind === 'number' ? b.value : -10;
            return va - vb;
          })[0]!;
        let bestPair: { bId: string; cardBId: string; score: number } | null = null;
        for (const oid of opps) {
          const o = state.players.find((p) => p.id === oid)!;
          for (const c of o.numbers) {
            const simMe = placeCardOnPlayer(
              { ...me, numbers: me.numbers.filter((x) => x.id !== giveCard.id) },
              c,
            );
            const sc = (simMe.busted ? -100 : c.value * 3) + (c.special === 'lucky_13' ? 12 : 0);
            if (!bestPair || sc > bestPair.score) {
              bestPair = { bId: oid, cardBId: c.id, score: sc };
            }
          }
        }
        if (bestPair) {
          return {
            type: 'RESOLVE_ACTION',
            playerAId: playerId,
            cardAId: giveCard.id,
            playerBId: bestPair.bId,
            cardBId: bestPair.cardBId,
          };
        }
      }
      // Fallback: swap between first two eligible holders
      const pA = state.players.find((p) => p.id === targets[0]!)!;
      const pB = state.players.find((p) => p.id === targets[1]!)!;
      return {
        type: 'RESOLVE_ACTION',
        playerAId: pA.id,
        cardAId: tableCardsOf(pA)[0]!.id,
        playerBId: pB.id,
        cardBId: tableCardsOf(pB)[0]!.id,
      };
    }

    // TURN
    const me = state.players[state.turnIndex];
    if (!me || me.id !== playerId) return null;
    const hasZero = me.numbers.some((c) => c.value === 0);
    const hasAny = me.numbers.length > 0 || me.modifiers.length > 0;
    if (!hasAny || (hasZero && me.numbers.length < 7)) return { type: 'HIT' };

    // Zero-cheat bust risk calculation over public cards
    const seen = new Map<number, number>();
    for (const p of state.players) {
      for (const c of p.numbers) seen.set(c.value, (seen.get(c.value) ?? 0) + 1);
    }
    for (const c of state.discard) {
      if (c.kind === 'number') seen.set(c.value, (seen.get(c.value) ?? 0) + 1);
    }
    const hasLucky13 = me.numbers.some((c) => c.special === 'lucky_13');
    const unlucky7Seen =
      state.players.some((p) => p.numbers.some((c) => c.special === 'unlucky_7')) ||
      state.discard.some((c) => c.kind === 'number' && c.special === 'unlucky_7');
    let bustCards = 0;
    let remaining = 0;
    for (let v = 0; v <= 13; v++) {
      const rem = Math.max(0, (VENGEANCE_VALUE_COUNTS[v] ?? 0) - (seen.get(v) ?? 0));
      remaining += rem;
      const owned = me.numbers.filter((c) => c.value === v).length;
      if (v === 13 && hasLucky13 && owned < 2) continue;
      if (owned > 0) {
        if (v === 7) {
          bustCards += Math.max(0, rem - (unlucky7Seen ? 0 : 1));
        } else {
          bustCards += rem;
        }
      }
    }
    const bustProb = remaining > 0 ? bustCards / (remaining + 16) : 0;
    const curPts = computeVengeanceRoundBreakdown(me).roundTotal;
    if (me.score + curPts >= state.targetScore) return { type: 'STAY' };

    const stayThreshold =
      difficulty === 'chill'
        ? 0.24 + rng.next() * 0.14
        : me.numbers.length >= 6
          ? 0.52
          : curPts >= 40
            ? 0.15
            : 0.26;
    if (bustProb > stayThreshold && curPts >= 18) return { type: 'STAY' };
    return { type: 'HIT' };
  },
};
