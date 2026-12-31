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
import { buildFlip7Deck, FLIP7_VALUE_COUNTS } from './data.js';
import type {
  Flip7Action,
  Flip7Card,
  Flip7Options,
  Flip7PlayerState,
  Flip7State,
  Flip7View,
  PendingFlip7Action,
} from './types.js';

export function computeFlip7RoundBreakdown(player: Pick<Flip7PlayerState, 'status' | 'numbers' | 'modifiers'>): {
  numberSum: number;
  multiplier: number;
  modifierBonus: number;
  flip7Bonus: number;
  roundTotal: number;
  flipped7: boolean;
} {
  if (player.status === 'busted') {
    return {
      numberSum: 0,
      multiplier: 1,
      modifierBonus: 0,
      flip7Bonus: 0,
      roundTotal: 0,
      flipped7: false,
    };
  }
  const numberSum = player.numbers.reduce((s, c) => s + c.value, 0);
  const multiplier = player.modifiers.some((m) => m.mod === 'times_2') ? 2 : 1;
  const modifierBonus = player.modifiers
    .filter((m) => m.mod !== 'times_2')
    .reduce((s, m) => s + m.amount, 0);
  const flipped7 = player.numbers.length >= 7;
  const flip7Bonus = flipped7 ? 15 : 0;
  return {
    numberSum,
    multiplier,
    modifierBonus,
    flip7Bonus,
    roundTotal: numberSum * multiplier + modifierBonus + flip7Bonus,
    flipped7,
  };
}

export function getValidFlip7Targets(state: Flip7State, pending: PendingFlip7Action): string[] {
  const active = state.players.filter((p) => p.status === 'active');
  if (pending.card.action === 'second_chance') {
    // Must give duplicate Second Chance to another active player without one
    return active
      .filter((p) => p.id !== pending.ownerId && !p.hasSecondChance)
      .map((p) => p.id);
  }
  return active.map((p) => p.id);
}

function drawOne(state: Flip7State, rng: SeededRNG): { card: Flip7Card | null; state: Flip7State } {
  const { drawn, deck, discard } = drawWithReshuffle(state.deck, state.discard, 1, rng);
  return { card: drawn[0] ?? null, state: { ...state, deck, discard } };
}

function dealCardToPlayer(
  state: Flip7State,
  targetIdx: number,
  card: Flip7Card,
  opts: { deferActions: boolean; resumeDeal: boolean },
): {
  state: Flip7State;
  busted: boolean;
  flipped7: boolean;
  log: string;
} {
  const target = state.players[targetIdx]!;
  if (card.kind === 'number') {
    const dup = target.numbers.some((c) => c.value === card.value);
    if (dup) {
      if (target.hasSecondChance && target.secondChanceCard) {
        const sc = target.secondChanceCard;
        const nextPlayers = state.players.map((p, i) =>
          i === targetIdx ? { ...p, hasSecondChance: false, secondChanceCard: null } : p,
        );
        return {
          state: { ...state, players: nextPlayers, discard: [...state.discard, card, sc] },
          busted: false,
          flipped7: false,
          log: `${target.name} drew duplicate ${card.value} — saved by Second Chance!`,
        };
      }
      const nextPlayers = state.players.map((p, i) =>
        i === targetIdx ? { ...p, status: 'busted' as const } : p,
      );
      return {
        state: {
          ...state,
          players: nextPlayers,
          discard: [...state.discard, card],
        },
        busted: true,
        flipped7: false,
        log: `${target.name} drew duplicate ${card.value} and BUSTED!`,
      };
    }

    const nextNumbers = [...target.numbers, card];
    const nextPlayers = state.players.map((p, i) =>
      i === targetIdx ? { ...p, numbers: nextNumbers } : p,
    );
    const flipped7 = nextNumbers.length >= 7;
    return {
      state: {
        ...state,
        players: nextPlayers,
        roundEndedByFlip7: flipped7 ? target.id : state.roundEndedByFlip7,
      },
      busted: false,
      flipped7,
      log: flipped7
        ? `${target.name} flipped ${card.value} — FLIP 7 (+15 bonus)!`
        : `${target.name} flipped ${card.value}`,
    };
  }

  if (card.kind === 'modifier') {
    const nextPlayers = state.players.map((p, i) =>
      i === targetIdx ? { ...p, modifiers: [...p.modifiers, card] } : p,
    );
    return {
      state: { ...state, players: nextPlayers },
      busted: false,
      flipped7: false,
      log: `${target.name} drew modifier ${card.label}`,
    };
  }

  // Action card
  if (card.action === 'second_chance' && !target.hasSecondChance) {
    const nextPlayers = state.players.map((p, i) =>
      i === targetIdx ? { ...p, hasSecondChance: true, secondChanceCard: card } : p,
    );
    return {
      state: { ...state, players: nextPlayers },
      busted: false,
      flipped7: false,
      log: `${target.name} gained a Second Chance shield`,
    };
  }

  // Duplicate Second Chance with no valid recipients is discarded cleanly
  const pending: PendingFlip7Action = { ownerId: target.id, card, resumeDeal: opts.resumeDeal };
  if (card.action === 'second_chance' && getValidFlip7Targets(state, pending).length === 0) {
    return {
      state: { ...state, discard: [...state.discard, card] },
      busted: false,
      flipped7: false,
      log: `${target.name} drew a spare Second Chance (discarded — no eligible target)`,
    };
  }

  return {
    state: {
      ...state,
      pendingActions: opts.deferActions
        ? [...state.pendingActions, pending]
        : [pending, ...state.pendingActions],
    },
    busted: false,
    flipped7: false,
    log: `${target.name} drew ${card.label}`,
  };
}

function finalizeRound(state: Flip7State, reason: string): Flip7State {
  const nextPlayers = state.players.map((p) => {
    const b = computeFlip7RoundBreakdown(p);
    const nextScore = p.score + b.roundTotal;
    return {
      ...p,
      lastRoundScore: b.roundTotal,
      score: nextScore,
      history: [
        ...p.history,
        {
          round: state.roundNumber,
          numberSum: b.numberSum,
          multiplier: b.multiplier,
          modifierBonus: b.modifierBonus,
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
    pendingActions: [],
    dealingQueue: [],
    phase: gameOver ? 'GAME_OVER' : 'ROUND_SUMMARY',
    lastEvent: tiedAtTarget
      ? `${reason} · Tied at ${maxScore} pts — tiebreaker round!`
      : reason,
  };
}

function continueGameFlow(
  state: Flip7State,
  rng: SeededRNG,
  fromIdx: number,
  logs: string[],
  advanceTurn: boolean,
): Flip7State {
  let cur = state;

  // Immediate end on Flip 7
  if (cur.roundEndedByFlip7) {
    const winner = cur.players.find((p) => p.id === cur.roundEndedByFlip7);
    return finalizeRound(
      cur,
      `${logs.join(' · ')} · Round ended — ${winner?.name ?? 'Player'} hit FLIP 7!`,
    );
  }

  // Drain any queued pending actions whose target is valid
  while (cur.pendingActions.length > 0) {
    const head = cur.pendingActions[0]!;
    if (head.card.action === 'second_chance') {
      const ownerIdx = cur.players.findIndex((p) => p.id === head.ownerId);
      if (
        ownerIdx >= 0 &&
        cur.players[ownerIdx]!.status === 'active' &&
        !cur.players[ownerIdx]!.hasSecondChance
      ) {
        const owner = cur.players[ownerIdx]!;
        cur = {
          ...cur,
          pendingActions: cur.pendingActions.slice(1),
          players: cur.players.map((p, i) =>
            i === ownerIdx
              ? { ...p, hasSecondChance: true, secondChanceCard: head.card }
              : p,
          ),
        };
        logs.push(`${owner.name} kept their spare Second Chance`);
        continue;
      }
    }
    const targets = getValidFlip7Targets(cur, head);
    if (targets.length === 0) {
      cur = {
        ...cur,
        pendingActions: cur.pendingActions.slice(1),
        discard: [...cur.discard, head.card],
      };
      continue;
    }
    return {
      ...cur,
      phase: 'RESOLVE_ACTION',
      lastEvent: logs.join(' · '),
    };
  }

  // Continue opening deal if players still need starting cards
  while (cur.dealingQueue.length > 0) {
    const [nextId, ...restQueue] = cur.dealingQueue;
    const pIdx = cur.players.findIndex((p) => p.id === nextId);
    cur = { ...cur, dealingQueue: restQueue };
    if (pIdx < 0 || cur.players[pIdx]!.status !== 'active') continue;
    const drawn = drawOne(cur, rng);
    cur = drawn.state;
    if (!drawn.card) break;
    const dealt = dealCardToPlayer(cur, pIdx, drawn.card, {
      deferActions: false,
      resumeDeal: true,
    });
    cur = dealt.state;
    logs.push(dealt.log);
    if (cur.roundEndedByFlip7) {
      return finalizeRound(cur, logs.join(' · '));
    }
    if (cur.pendingActions.length > 0) {
      return { ...cur, phase: 'RESOLVE_ACTION', lastEvent: logs.join(' · ') };
    }
  }

  // Check if any active player remains
  const activeCount = cur.players.filter((p) => p.status === 'active').length;
  if (activeCount === 0) {
    return finalizeRound(cur, `${logs.join(' · ')} · Round over!`);
  }

  // Pick next active player clockwise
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
  players: Flip7PlayerState[],
  dealerIndex: number,
  roundNumber: number,
  deck: Flip7Card[],
  discard: Flip7Card[],
  targetScore: number,
  rng: SeededRNG,
): Flip7State {
  const n = players.length;
  const starterIdx = nextIndex(dealerIndex, n);
  const dealingQueue: string[] = [];
  for (let i = 0; i < n; i++) {
    dealingQueue.push(players[(starterIdx + i) % n]!.id);
  }
  const initial: Flip7State = {
    players: players.map((p) => ({
      ...p,
      status: 'active',
      numbers: [],
      modifiers: [],
      hasSecondChance: false,
      secondChanceCard: null,
      lastRoundScore: 0,
    })),
    dealerIndex,
    turnIndex: starterIdx,
    roundNumber,
    phase: 'TURN',
    deck,
    discard,
    dealingQueue,
    pendingActions: [],
    roundEndedByFlip7: null,
    targetScore,
    lastEvent: `Round ${roundNumber} dealt!`,
  };
  return continueGameFlow(initial, rng, starterIdx, [`Round ${roundNumber}`], false);
}

export const flip7Game: GameDefinition<Flip7State, Flip7Action, Flip7View, Flip7Options> = {
  meta: {
    id: 'flip-7',
    name: 'Flip 7',
    tagline: 'Press your luck up the 0–12 ladder — collect 7 unique numbers without a duplicate',
    minPlayers: 2,
    maxPlayers: 8,
    estimatedMinutes: 20,
    complexity: 'Light',
    categories: ['Push Your Luck', 'Party', 'Card Game'],
    supportsAsync: false,
    supportsTeams: false,
    accentColor: '#38bdf8',
    rulesSummary: [
      'Deck has weighted numbers: one 0, one 1, two 2s … up to twelve 12s, plus Modifiers (+2..+10, ×2) and Actions (Freeze, Flip Three, Second Chance).',
      'On your turn choose HIT (draw a card) or STAY (bank your points safely). Drawing a duplicate number busts you for 0 pts unless you discard a Second Chance.',
      'Action cards target any active player: Freeze forces them to stay, Flip Three forces 3 draws, and duplicate Second Chance can be gifted.',
      'Collect 7 unique number cards to trigger FLIP 7 (+15 bonus, ends the round instantly). First sole leader to 200+ points wins (ties play tiebreaker rounds)!',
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

  setup(players: PlayerSeat[], options: Flip7Options, rng: SeededRNG): Flip7State {
    const deck = rng.shuffle(buildFlip7Deck());
    const playerStates: Flip7PlayerState[] = players.map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      status: 'active',
      numbers: [],
      modifiers: [],
      hasSecondChance: false,
      secondChanceCard: null,
      lastRoundScore: 0,
      score: 0,
      history: [],
    }));
    const targetScore = options?.targetScore === 120 ? 120 : 200;
    return startNewRound(playerStates, 0, 1, deck, [], targetScore, rng);
  },

  getActivePlayers(state: Flip7State): string[] {
    if (state.phase === 'GAME_OVER') return [];
    if (state.phase === 'RESOLVE_ACTION') {
      const head = state.pendingActions[0];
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
    state: Flip7State,
    playerId: string,
    action: Flip7Action,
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

    if (state.phase === 'RESOLVE_ACTION') {
      const head = state.pendingActions[0];
      if (!head || head.ownerId !== playerId) {
        return { ok: false, error: 'Not your action card to assign' };
      }
      if (action.type !== 'RESOLVE_ACTION') {
        return { ok: false, error: `Assign ${head.card.label} to a target player` };
      }
      const valid = getValidFlip7Targets(state, head);
      if (!valid.includes(action.targetPlayerId)) {
        return { ok: false, error: 'Invalid target player' };
      }
      return { ok: true };
    }

    const cur = state.players[state.turnIndex];
    if (!cur || cur.id !== playerId) return { ok: false, error: 'Not your turn' };
    if (action.type === 'HIT') return { ok: true };
    if (action.type === 'STAY') {
      const hasCards = cur.numbers.length > 0 || cur.modifiers.length > 0 || cur.hasSecondChance;
      if (!hasCards && (state.deck.length > 0 || state.discard.length > 0)) {
        return { ok: false, error: 'You must hit when holding no cards' };
      }
      return { ok: true };
    }
    return { ok: false, error: 'Invalid Flip 7 action' };
  },

  applyAction(
    state: Flip7State,
    _playerId: string,
    action: Flip7Action,
    rng: SeededRNG,
  ): ApplyActionResult<Flip7State> {
    if (action.type === 'NEXT_ROUND') {
      // Collect all table cards into discard pile before dealing the next round
      const collected: Flip7Card[] = [];
      for (const p of state.players) {
        collected.push(...p.numbers, ...p.modifiers);
        if (p.secondChanceCard) collected.push(p.secondChanceCard);
      }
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
      const breakdown = computeFlip7RoundBreakdown(actor);
      const nextPlayers = state.players.map((p, i) =>
        i === actorIdx ? { ...p, status: 'stayed' as const } : p,
      );
      const log = `${actor.name} stayed and locked in ${breakdown.roundTotal} pts`;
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
        deferActions: false,
        resumeDeal: false,
      });
      const nextState = continueGameFlow(
        dealt.state,
        rng,
        actorIdx,
        [dealt.log],
        dealt.state.pendingActions.length === 0,
      );
      return { state: nextState, summary: dealt.log, revealedHiddenInfo: true };
    }

    // RESOLVE_ACTION
    const head = state.pendingActions[0]!;
    const targetIdx = state.players.findIndex((p) => p.id === action.targetPlayerId);
    const target = state.players[targetIdx]!;
    const owner = state.players.find((p) => p.id === head.ownerId)!;
    let cur: Flip7State = {
      ...state,
      pendingActions: state.pendingActions.slice(1),
    };
    const logs: string[] = [];

    if (head.card.action === 'freeze') {
      const pts = computeFlip7RoundBreakdown(target).roundTotal;
      cur = {
        ...cur,
        discard: [...cur.discard, head.card],
        players: cur.players.map((p, i) =>
          i === targetIdx ? { ...p, status: 'stayed' as const } : p,
        ),
      };
      logs.push(`${owner.name} froze ${target.name} (locked at ${pts} pts)`);
    } else if (head.card.action === 'second_chance') {
      cur = {
        ...cur,
        players: cur.players.map((p, i) =>
          i === targetIdx
            ? { ...p, hasSecondChance: true, secondChanceCard: head.card }
            : p,
        ),
      };
      logs.push(`${owner.name} gave Second Chance to ${target.name}`);
    } else if (head.card.action === 'flip_three') {
      cur = { ...cur, discard: [...cur.discard, head.card] };
      logs.push(`${owner.name} hit ${target.name} with Flip Three!`);
      for (let step = 0; step < 3; step++) {
        if (cur.players[targetIdx]!.status !== 'active' || cur.roundEndedByFlip7) break;
        const drawn = drawOne(cur, rng);
        cur = drawn.state;
        if (!drawn.card) break;
        const dealt = dealCardToPlayer(cur, targetIdx, drawn.card, {
          deferActions: true,
          resumeDeal: Boolean(head.resumeDeal),
        });
        cur = dealt.state;
        logs.push(dealt.log);
        if (dealt.busted || dealt.flipped7) break;
      }
      // Official rule: if target busted during Flip Three, discard actions drawn during those 3 flips
      if (cur.players[targetIdx]!.status === 'busted' && cur.pendingActions.length > 0) {
        const dropped = cur.pendingActions.filter((a) => a.ownerId === target.id);
        cur = {
          ...cur,
          pendingActions: cur.pendingActions.filter((a) => a.ownerId !== target.id),
          discard: [...cur.discard, ...dropped.map((d) => d.card)],
        };
      }
    }

    const advanceAfter = !head.resumeDeal;
    const fromIdx = head.resumeDeal ? state.turnIndex : state.turnIndex;
    const nextState = continueGameFlow(cur, rng, fromIdx, logs, advanceAfter);
    return { state: nextState, summary: logs.join(' · '), revealedHiddenInfo: true };
  },

  maskState(state: Flip7State): Flip7View {
    const discardCountsByValue: Record<string, number> = {};
    for (const c of state.discard) {
      if (c.kind === 'number') {
        const k = String(c.value);
        discardCountsByValue[k] = (discardCountsByValue[k] ?? 0) + 1;
      }
    }
    const head = state.pendingActions[0] ?? null;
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
        hasSecondChance: p.hasSecondChance,
        liveRoundScore: computeFlip7RoundBreakdown(p).roundTotal,
        lastRoundScore: p.lastRoundScore,
        score: p.score,
        history: p.history.map((h) => ({ ...h })),
      })),
      dealerId: state.players[state.dealerIndex]?.id ?? '',
      roundStarterId: starter?.id ?? '',
      currentPlayerId:
        state.phase === 'RESOLVE_ACTION'
          ? (head?.ownerId ?? null)
          : state.phase === 'TURN'
            ? (state.players[state.turnIndex]?.id ?? null)
            : null,
      roundNumber: state.roundNumber,
      phase: state.phase,
      deckCount: state.deck.length,
      discardCount: state.discard.length,
      discardCountsByValue,
      pendingAction:
        state.phase === 'RESOLVE_ACTION' && head
          ? {
              ownerId: head.ownerId,
              card: { ...head.card },
              validTargetIds: getValidFlip7Targets(state, head),
            }
          : null,
      roundEndedByFlip7: state.roundEndedByFlip7,
      targetScore: state.targetScore,
      lastEvent: state.lastEvent,
    };
  },

  isGameOver(state: Flip7State): boolean {
    return state.phase === 'GAME_OVER';
  },

  getScores(state: Flip7State): GameScore[] {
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
    state: Flip7State,
    playerId: string,
    rng: SeededRNG,
    difficulty: BotDifficulty = 'tactical',
  ): Flip7Action | null {
    if (state.phase === 'GAME_OVER') return null;

    if (state.phase === 'ROUND_SUMMARY') {
      const starter = state.players[nextIndex(state.dealerIndex, state.players.length)];
      return starter?.id === playerId ? { type: 'NEXT_ROUND' } : null;
    }

    if (state.phase === 'RESOLVE_ACTION') {
      const head = state.pendingActions[0];
      if (!head || head.ownerId !== playerId) return null;
      const targets = getValidFlip7Targets(state, head);
      if (targets.length === 0) return null;
      if (difficulty === 'chill') {
        return { type: 'RESOLVE_ACTION', targetPlayerId: targets[Math.floor(rng.next() * targets.length)]! };
      }

      const threatScore = (id: string) => {
        const p = state.players.find((x) => x.id === id)!;
        return p.score + computeFlip7RoundBreakdown(p).roundTotal * 1.4;
      };
      if (head.card.action === 'freeze') {
        // Freeze the biggest opponent threat (never self if others exist)
        const opps = targets.filter((id) => id !== playerId);
        const pool = opps.length > 0 ? opps : targets;
        pool.sort((a, b) => threatScore(b) - threatScore(a));
        return { type: 'RESOLVE_ACTION', targetPlayerId: pool[0]! };
      }
      if (head.card.action === 'flip_three') {
        // Force Flip Three on the opponent with the highest bust risk (most numbers & no Second Chance)
        const opps = targets.filter((id) => id !== playerId);
        const pool = opps.length > 0 ? opps : targets;
        pool.sort((a, b) => {
          const pa = state.players.find((x) => x.id === a)!;
          const pb = state.players.find((x) => x.id === b)!;
          const riskA = pa.numbers.length * 10 - (pa.hasSecondChance ? 30 : 0) + pa.score * 0.1;
          const riskB = pb.numbers.length * 10 - (pb.hasSecondChance ? 30 : 0) + pb.score * 0.1;
          return riskB - riskA;
        });
        return { type: 'RESOLVE_ACTION', targetPlayerId: pool[0]! };
      }
      // Gift duplicate Second Chance to trailing player
      targets.sort((a, b) => {
        const pa = state.players.find((x) => x.id === a)!;
        const pb = state.players.find((x) => x.id === b)!;
        return pa.score - pb.score;
      });
      return { type: 'RESOLVE_ACTION', targetPlayerId: targets[0]! };
    }

    const me = state.players[state.turnIndex];
    if (!me || me.id !== playerId) return null;

    const hasCards = me.numbers.length > 0 || me.modifiers.length > 0 || me.hasSecondChance;
    if (!hasCards) return { type: 'HIT' };
    if (me.hasSecondChance) return { type: 'HIT' }; // Shielded — strictly free EV

    // Zero-cheat bust probability using only public table + discard cards
    const seen = new Map<number, number>();
    for (const p of state.players) {
      for (const c of p.numbers) seen.set(c.value, (seen.get(c.value) ?? 0) + 1);
    }
    for (const c of state.discard) {
      if (c.kind === 'number') seen.set(c.value, (seen.get(c.value) ?? 0) + 1);
    }
    let bustCards = 0;
    let remainingNumbers = 0;
    for (let v = 0; v <= 12; v++) {
      const rem = Math.max(0, (FLIP7_VALUE_COUNTS[v] ?? 0) - (seen.get(v) ?? 0));
      remainingNumbers += rem;
      if (me.numbers.some((c) => c.value === v)) bustCards += rem;
    }
    const bustProb = remainingNumbers > 0 ? bustCards / (remainingNumbers + 8) : 0;
    const curPts = computeFlip7RoundBreakdown(me).roundTotal;
    const leaderScore = Math.max(...state.players.map((p) => p.score));
    const behind = leaderScore - me.score;

    // Immediate win check
    if (me.score + curPts >= state.targetScore) return { type: 'STAY' };

    const stayThreshold =
      difficulty === 'chill'
        ? 0.22 + rng.next() * 0.14
        : me.numbers.length >= 6
          ? 0.58 // One card away from Flip 7 (+15)
          : behind > 45
            ? 0.36
            : curPts >= 42
              ? 0.16
              : 0.28;

    if (bustProb > stayThreshold && curPts >= 18) return { type: 'STAY' };
    if (me.numbers.length >= 5 && bustProb > 0.32 && difficulty === 'tactical') return { type: 'STAY' };
    return { type: 'HIT' };
  },
};
