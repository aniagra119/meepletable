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
import type {
  JungoAction,
  JungoCard,
  JungoOptions,
  JungoPlayerState,
  JungoState,
  JungoView,
  TableCombo,
} from './types.js';

export function buildJungoDeck(): JungoCard[] {
  const deck: JungoCard[] = [];
  for (let val = 1; val <= 8; val++) {
    for (let copy = 1; copy <= 8; copy++) {
      deck.push({ id: `j-${val}-${copy}`, values: [val] });
    }
  }
  const duals: Array<readonly [number, number]> = [
    [1, 2],
    [3, 4],
    [5, 6],
    [7, 8],
  ];
  for (const pair of duals) {
    for (let copy = 1; copy <= 2; copy++) {
      deck.push({ id: `j-d-${pair[0]}${pair[1]}-${copy}`, values: pair });
    }
  }
  return deck;
}

export function handSizeForPlayers(count: number): number {
  if (count <= 3) return 10;
  return 8;
}

export function canBeatTable(
  count: number,
  declaredValue: number,
  table: TableCombo | null,
): boolean {
  if (!table) return count >= 1;
  if (count > table.cards.length) return true;
  if (count === table.cards.length && declaredValue > table.declaredValue) return true;
  return false;
}

export function allCardsMatchValue(cards: readonly JungoCard[], val: number): boolean {
  return cards.length > 0 && cards.every((c) => c.values.includes(val));
}

function dealRound(
  players: JungoPlayerState[],
  roundNumber: number,
  startingTurn: number,
  targetWins: number,
  rng: SeededRNG,
): JungoState {
  let deck = rng.shuffle(buildJungoDeck());
  const handSize = handSizeForPlayers(players.length);
  const nextPlayers = players.map((p) => {
    const { drawn, rest } = drawFromDeck(deck, handSize);
    deck = rest;
    return { ...p, hand: drawn };
  });
  return {
    players: nextPlayers,
    turnIndex: startingTurn,
    roundNumber,
    phase: 'TURN',
    deck,
    discard: [],
    table: null,
    pendingBeaten: null,
    drawnCard: null,
    roundWinnerId: null,
    targetWins,
    lastEvent: null,
  };
}

function advanceTurnClearingIfOwner(state: JungoState): JungoState {
  const nextIdx = nextIndex(state.turnIndex, state.players.length);
  const nextPlayer = state.players[nextIdx]!;
  if (state.table && state.table.ownerId === nextPlayer.id) {
    return {
      ...state,
      turnIndex: nextIdx,
      phase: 'TURN',
      discard: [...state.discard, ...state.table.cards],
      table: null,
      lastEvent: {
        kind: 'clear',
        text: `Everyone passed — table cleared for ${nextPlayer.name} to lead!`,
      },
    };
  }
  return { ...state, turnIndex: nextIdx, phase: 'TURN' };
}

function finishRound(state: JungoState, winnerId: string): JungoState {
  const players = state.players.map((p) =>
    p.id === winnerId ? { ...p, roundWins: p.roundWins + 1 } : p,
  );
  const winner = players.find((p) => p.id === winnerId)!;
  const gameOver = winner.roundWins >= state.targetWins;
  return {
    ...state,
    players,
    pendingBeaten: null,
    drawnCard: null,
    roundWinnerId: winnerId,
    phase: gameOver ? 'GAME_OVER' : 'ROUND_END',
    lastEvent: {
      kind: 'round_win',
      text: `${winner.name} shed their last card and won Round ${state.roundNumber}!`,
    },
  };
}

export const jungoGame: GameDefinition<JungoState, JungoAction, JungoView, JungoOptions> = {
  meta: {
    id: 'jungo',
    name: 'Jungo',
    tagline: 'Shed your un-sortable hand by playing adjacent matching combos',
    minPlayers: 2,
    maxPlayers: 5,
    estimatedMinutes: 20,
    complexity: 'Light',
    categories: ['Shedding', 'Hand Management'],
    supportsAsync: true,
    supportsTeams: false,
    accentColor: '#10b981',
    rulesSummary: [
      'You may NEVER reorder the cards in your hand.',
      'Play a contiguous group of matching cards (using dual cards as either value) that beats the table: either MORE cards, or the SAME number of cards with a HIGHER value.',
      'When you beat the table combo, either discard the beaten cards or slot them anywhere into your hand.',
      'If you cannot or choose not to play, draw 1 card: insert it anywhere in your hand, discard it, or shout JUNGO! to immediately play a beating combo with it.',
    ],
  },
  defaultOptions: {
    targetWins: 2,
  },
  optionFields: [
    {
      key: 'targetWins',
      label: 'Rounds to Win',
      type: 'select',
      options: [
        { value: 1, label: '1 Round (Quick)' },
        { value: 2, label: 'First to 2 Rounds (Standard)' },
      ],
    },
  ],
  undoPolicy: 'until-hidden-reveal',

  setup(players: PlayerSeat[], options: JungoOptions, rng: SeededRNG): JungoState {
    const basePlayers: JungoPlayerState[] = players.map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      hand: [],
      roundWins: 0,
    }));
    return dealRound(basePlayers, 1, 0, options.targetWins || 2, rng);
  },

  getActivePlayers(state: JungoState): string[] {
    if (state.phase === 'GAME_OVER') return [];
    const current = state.players[state.turnIndex];
    return current ? [current.id] : [];
  },

  validateAction(state: JungoState, playerId: string, action: JungoAction) {
    const player = state.players[state.turnIndex];
    if (!player || player.id !== playerId) return { ok: false, error: 'Not your turn' };

    if (state.phase === 'ROUND_END') {
      return action.type === 'START_NEXT_ROUND'
        ? { ok: true }
        : { ok: false, error: 'Start the next round to continue' };
    }

    if (state.phase === 'RESOLVE_BEATEN') {
      if (action.type === 'DISCARD_BEATEN') return { ok: true };
      if (action.type === 'TAKE_BEATEN') {
        const beaten = state.pendingBeaten ?? [];
        if (action.insertPositions.length !== beaten.length) {
          return { ok: false, error: 'Must specify an insertion position for every beaten card' };
        }
        let len = player.hand.length;
        for (const pos of action.insertPositions) {
          if (!Number.isInteger(pos) || pos < 0 || pos > len) {
            return { ok: false, error: 'Invalid insertion position' };
          }
          len += 1;
        }
        return { ok: true };
      }
      return { ok: false, error: 'Must discard or take the beaten cards' };
    }

    if (state.phase === 'RESOLVE_DRAWN') {
      if (!state.drawnCard) return { ok: false, error: 'No drawn card' };
      if (action.type === 'DISCARD_DRAWN') return { ok: true };
      if (action.type === 'INSERT_DRAWN') {
        if (!Number.isInteger(action.index) || action.index < 0 || action.index > player.hand.length) {
          return { ok: false, error: 'Invalid insertion index' };
        }
        return { ok: true };
      }
      if (action.type === 'PLAY_JUNGO') {
        if (action.insertDrawnAt === -1) {
          if (!allCardsMatchValue([state.drawnCard], action.declaredValue)) {
            return { ok: false, error: 'Drawn card does not match declared value' };
          }
          if (!canBeatTable(1, action.declaredValue, state.table)) {
            return { ok: false, error: 'Drawn card alone does not beat the table' };
          }
          return { ok: true };
        }
        if (
          !Number.isInteger(action.insertDrawnAt) ||
          action.insertDrawnAt < 0 ||
          action.insertDrawnAt > player.hand.length
        ) {
          return { ok: false, error: 'Invalid insertion index for Jungo' };
        }
        const tempHand = player.hand.slice();
        tempHand.splice(action.insertDrawnAt, 0, state.drawnCard);
        if (
          action.startIndex < 0 ||
          action.endIndex >= tempHand.length ||
          action.startIndex > action.endIndex
        ) {
          return { ok: false, error: 'Invalid combo range' };
        }
        if (
          action.insertDrawnAt < action.startIndex ||
          action.insertDrawnAt > action.endIndex
        ) {
          return { ok: false, error: 'Jungo combo must include the drawn card' };
        }
        const slice = tempHand.slice(action.startIndex, action.endIndex + 1);
        if (!allCardsMatchValue(slice, action.declaredValue)) {
          return { ok: false, error: 'Selected cards do not match declared value' };
        }
        if (!canBeatTable(slice.length, action.declaredValue, state.table)) {
          return { ok: false, error: 'Combo does not beat the table' };
        }
        return { ok: true };
      }
      return { ok: false, error: 'Must resolve drawn card' };
    }

    // TURN phase
    if (action.type === 'PLAY_COMBO') {
      if (
        !Number.isInteger(action.startIndex) ||
        !Number.isInteger(action.endIndex) ||
        action.startIndex < 0 ||
        action.endIndex >= player.hand.length ||
        action.startIndex > action.endIndex
      ) {
        return { ok: false, error: 'Invalid card selection range' };
      }
      const slice = player.hand.slice(action.startIndex, action.endIndex + 1);
      if (!allCardsMatchValue(slice, action.declaredValue)) {
        return { ok: false, error: 'Cards must all share the declared value' };
      }
      if (!canBeatTable(slice.length, action.declaredValue, state.table)) {
        return { ok: false, error: 'Combo must beat the current table combo' };
      }
      return { ok: true };
    }

    if (action.type === 'DRAW_CARD') {
      if (!state.table) {
        return { ok: false, error: 'Table is clear — you must lead at least 1 card' };
      }
      if (state.deck.length === 0 && state.discard.length === 0) {
        return { ok: false, error: 'Both deck and discard are empty' };
      }
      return { ok: true };
    }

    if (action.type === 'PASS_EMPTY_DECK') {
      if (!state.table) {
        return { ok: false, error: 'Table is clear — you must lead at least 1 card' };
      }
      if (state.deck.length > 0 || state.discard.length > 0) {
        return { ok: false, error: 'Deck still has cards; draw instead' };
      }
      return { ok: true };
    }

    return { ok: false, error: 'Invalid action for current phase' };
  },

  applyAction(state: JungoState, playerId: string, action: JungoAction, rng: SeededRNG) {
    const pIdx = state.turnIndex;
    const player = state.players[pIdx]!;

    if (action.type === 'START_NEXT_ROUND') {
      const nextStarter = nextIndex(pIdx, state.players.length);
      return {
        state: dealRound(state.players, state.roundNumber + 1, nextStarter, state.targetWins, rng),
        summary: `Started round ${state.roundNumber + 1}`,
        revealedHiddenInfo: true,
      };
    }

    if (action.type === 'PLAY_COMBO') {
      const played = player.hand.slice(action.startIndex, action.endIndex + 1);
      const nextHand = [
        ...player.hand.slice(0, action.startIndex),
        ...player.hand.slice(action.endIndex + 1),
      ];
      const players = state.players.map((p, i) => (i === pIdx ? { ...p, hand: nextHand } : p));
      const newTable: TableCombo = {
        cards: played,
        declaredValue: action.declaredValue,
        ownerId: playerId,
      };

      if (nextHand.length === 0) {
        const discard = state.table ? [...state.discard, ...state.table.cards] : state.discard;
        return {
          state: finishRound({ ...state, players, table: newTable, discard }, playerId),
          summary: `${player.name} played ${played.length}× ${action.declaredValue} and emptied their hand!`,
        };
      }

      if (state.table) {
        return {
          state: {
            ...state,
            players,
            table: newTable,
            pendingBeaten: state.table.cards,
            phase: 'RESOLVE_BEATEN',
            lastEvent: {
              kind: 'play',
              text: `${player.name} beat the table with ${played.length}× ${action.declaredValue}!`,
            },
          },
          summary: `${player.name} beat table with ${played.length}× ${action.declaredValue}`,
        };
      }

      return {
        state: advanceTurnClearingIfOwner({
          ...state,
          players,
          table: newTable,
          lastEvent: {
            kind: 'play',
            text: `${player.name} led ${played.length}× ${action.declaredValue}`,
          },
        }),
        summary: `${player.name} led ${played.length}× ${action.declaredValue}`,
      };
    }

    if (action.type === 'DISCARD_BEATEN') {
      const beaten = state.pendingBeaten ?? [];
      return {
        state: advanceTurnClearingIfOwner({
          ...state,
          discard: [...state.discard, ...beaten],
          pendingBeaten: null,
        }),
        summary: `${player.name} discarded beaten cards`,
      };
    }

    if (action.type === 'TAKE_BEATEN') {
      const beaten = state.pendingBeaten ?? [];
      const nextHand = player.hand.slice();
      for (let i = 0; i < beaten.length; i++) {
        nextHand.splice(action.insertPositions[i]!, 0, beaten[i]!);
      }
      const players = state.players.map((p, i) => (i === pIdx ? { ...p, hand: nextHand } : p));
      return {
        state: advanceTurnClearingIfOwner({
          ...state,
          players,
          pendingBeaten: null,
          lastEvent: {
            kind: 'take_beaten',
            text: `${player.name} slotted ${beaten.length} beaten card${beaten.length === 1 ? '' : 's'} into their hand`,
          },
        }),
        summary: `${player.name} added ${beaten.length} beaten card(s) to hand`,
      };
    }

    if (action.type === 'DRAW_CARD') {
      let deck = state.deck;
      let discard = state.discard;
      if (deck.length === 0 && discard.length > 0) {
        deck = rng.shuffle(discard);
        discard = [];
      }
      const { drawn, rest } = drawFromDeck(deck, 1);
      return {
        state: {
          ...state,
          deck: rest,
          discard,
          drawnCard: drawn[0]!,
          phase: 'RESOLVE_DRAWN',
          lastEvent: {
            kind: 'draw',
            text: `${player.name} drew from the jungle deck…`,
          },
        },
        summary: `${player.name} drew a card`,
        revealedHiddenInfo: true,
      };
    }

    if (action.type === 'PASS_EMPTY_DECK') {
      return {
        state: advanceTurnClearingIfOwner({
          ...state,
          lastEvent: {
            kind: 'draw',
            text: `${player.name} passed (empty deck)`,
          },
        }),
        summary: `${player.name} passed (empty deck)`,
      };
    }

    if (action.type === 'DISCARD_DRAWN') {
      const drawn = state.drawnCard!;
      return {
        state: advanceTurnClearingIfOwner({
          ...state,
          discard: [...state.discard, drawn],
          drawnCard: null,
          lastEvent: {
            kind: 'draw',
            text: `${player.name} drew and discarded`,
          },
        }),
        summary: `${player.name} discarded drawn card`,
      };
    }

    if (action.type === 'INSERT_DRAWN') {
      const nextHand = player.hand.slice();
      nextHand.splice(action.index, 0, state.drawnCard!);
      const players = state.players.map((p, i) => (i === pIdx ? { ...p, hand: nextHand } : p));
      return {
        state: advanceTurnClearingIfOwner({
          ...state,
          players,
          drawnCard: null,
          lastEvent: {
            kind: 'take_beaten',
            text: `${player.name} tucked their drawn card into their hand`,
          },
        }),
        summary: `${player.name} kept drawn card`,
      };
    }

    // PLAY_JUNGO
    const drawn = state.drawnCard!;
    let played: JungoCard[];
    let nextHand: JungoCard[];
    if (action.insertDrawnAt === -1) {
      played = [drawn];
      nextHand = player.hand;
    } else {
      const combined = player.hand.slice();
      combined.splice(action.insertDrawnAt, 0, drawn);
      played = combined.slice(action.startIndex, action.endIndex + 1);
      nextHand = [
        ...combined.slice(0, action.startIndex),
        ...combined.slice(action.endIndex + 1),
      ];
    }

    const players = state.players.map((p, i) => (i === pIdx ? { ...p, hand: nextHand } : p));
    const newTable: TableCombo = {
      cards: played,
      declaredValue: action.declaredValue,
      ownerId: playerId,
    };

    if (nextHand.length === 0) {
      const discard = state.table ? [...state.discard, ...state.table.cards] : state.discard;
      return {
        state: finishRound(
          { ...state, players, table: newTable, discard, drawnCard: null },
          playerId,
        ),
        summary: `${player.name} shouted JUNGO! (${played.length}× ${action.declaredValue}) and won the round!`,
      };
    }

    if (state.table) {
      return {
        state: {
          ...state,
          players,
          table: newTable,
          drawnCard: null,
          pendingBeaten: state.table.cards,
          phase: 'RESOLVE_BEATEN',
          lastEvent: {
            kind: 'jungo',
            text: `${player.name} shouted JUNGO! (${played.length}× ${action.declaredValue})`,
          },
        },
        summary: `${player.name} shouted JUNGO! (${played.length}× ${action.declaredValue})`,
      };
    }

    return {
      state: advanceTurnClearingIfOwner({
        ...state,
        players,
        table: newTable,
        drawnCard: null,
        lastEvent: {
          kind: 'jungo',
          text: `${player.name} shouted JUNGO! (${played.length}× ${action.declaredValue})`,
        },
      }),
      summary: `${player.name} shouted JUNGO! (${played.length}× ${action.declaredValue})`,
    };
  },

  maskState(state: JungoState, viewerId: string | null): JungoView {
    const activeId = state.players[state.turnIndex]!.id;
    return {
      players: state.players.map((p) => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        color: p.color,
        handCount: p.hand.length,
        hand: viewerId === p.id ? p.hand : null,
        roundWins: p.roundWins,
      })),
      turnIndex: state.turnIndex,
      currentPlayerId: activeId,
      roundNumber: state.roundNumber,
      phase: state.phase,
      deckCount: state.deck.length,
      discardCount: state.discard.length,
      table: state.table,
      pendingBeaten: state.pendingBeaten,
      drawnCard: viewerId === activeId ? state.drawnCard : null,
      roundWinnerId: state.roundWinnerId,
      targetWins: state.targetWins,
      lastEvent: state.lastEvent,
    };
  },

  isGameOver(state: JungoState): boolean {
    return state.phase === 'GAME_OVER';
  },

  getScores(state: JungoState): GameScore[] {
    return rankScores(
      state.players.map((p) => ({
        playerId: p.id,
        score: p.roundWins,
        tieBreaker: -p.hand.length,
        breakdown: {
          'Round Wins': p.roundWins,
        },
      })),
    );
  },

  botAction(
    state: JungoState,
    playerId: string,
    rng: SeededRNG,
    difficulty: BotDifficulty = 'tactical',
  ): JungoAction | null {
    const player = state.players.find((p) => p.id === playerId);
    if (!player) return null;

    const maxContiguousRun = (cards: readonly JungoCard[]): number => {
      let best = 0;
      for (let i = 0; i < cards.length; i++) {
        for (const v of cards[i]!.values) {
          let j = i;
          while (j + 1 < cards.length && cards[j + 1]!.values.includes(v)) j++;
          best = Math.max(best, j - i + 1);
        }
      }
      return best;
    };

    if (state.phase === 'ROUND_END') {
      return { type: 'START_NEXT_ROUND' };
    }
    if (state.phase === 'RESOLVE_BEATEN') {
      const beaten = state.pendingBeaten ?? [];
      if (beaten.length === 1 && player.hand.length >= 3) {
        const card = beaten[0]!;
        const baseRun = maxContiguousRun(player.hand);
        let bestPos = -1;
        let bestRun = baseRun;
        let bestVal = 0;
        for (let i = 0; i <= player.hand.length; i++) {
          const temp = player.hand.slice();
          temp.splice(i, 0, card);
          for (const val of card.values) {
            let s = i;
            while (s > 0 && temp[s - 1]!.values.includes(val)) s--;
            let e = i;
            while (e + 1 < temp.length && temp[e + 1]!.values.includes(val)) e++;
            const run = e - s + 1;
            if (run > bestRun || (run === bestRun && val > bestVal && run >= 2)) {
              bestRun = run;
              bestPos = i;
              bestVal = val;
            }
          }
        }
        if (bestPos >= 0 && (bestRun >= 3 || (bestRun >= 2 && bestVal >= 6))) {
          return { type: 'TAKE_BEATEN', insertPositions: [bestPos] };
        }
      }
      return { type: 'DISCARD_BEATEN' };
    }
    if (state.phase === 'RESOLVE_DRAWN') {
      const drawn = state.drawnCard!;
      type JungoMove = { action: JungoAction; score: number };
      const jungoMoves: JungoMove[] = [];

      // Direct single-card play from draw
      for (const val of drawn.values) {
        if (canBeatTable(1, val, state.table)) {
          jungoMoves.push({
            action: {
              type: 'PLAY_JUNGO',
              insertDrawnAt: -1,
              startIndex: 0,
              endIndex: 0,
              declaredValue: val,
            },
            score: 10 - val * 0.5,
          });
        }
      }
      // Inserting drawn card to complete an immediate contiguous combo!
      for (let i = 0; i <= player.hand.length; i++) {
        const temp = player.hand.slice();
        temp.splice(i, 0, drawn);
        for (const val of drawn.values) {
          let s = i;
          while (s > 0 && temp[s - 1]!.values.includes(val)) s--;
          let e = i;
          while (e + 1 < temp.length && temp[e + 1]!.values.includes(val)) e++;
          const len = e - s + 1;
          if (canBeatTable(len, val, state.table)) {
            jungoMoves.push({
              action: {
                type: 'PLAY_JUNGO',
                insertDrawnAt: i,
                startIndex: s,
                endIndex: e,
                declaredValue: val,
              },
              score: len * 12 - val * 0.5 + (len === temp.length ? 1000 : 0),
            });
          }
        }
      }
      if (jungoMoves.length > 0) {
        jungoMoves.sort((a, b) => b.score - a.score);
        return jungoMoves[0]!.action;
      }

      // Otherwise insert if it improves our max contiguous run & hand has room
      if (player.hand.length >= 2) {
        const baseRun = maxContiguousRun(player.hand);
        let bestIdx = -1;
        let bestRun = baseRun;
        for (let i = 0; i <= player.hand.length; i++) {
          const temp = player.hand.slice();
          temp.splice(i, 0, drawn);
          const run = maxContiguousRun(temp);
          if (run > bestRun) {
            bestRun = run;
            bestIdx = i;
          }
        }
        if (bestIdx >= 0) {
          return { type: 'INSERT_DRAWN', index: bestIdx };
        }
      }
      return { type: 'DISCARD_DRAWN' };
    }

    // Score every legal contiguous combo (winning move first, else merges + shedding + low values)
    const combos: Array<{ action: JungoAction; score: number }> = [];
    for (let s = 0; s < player.hand.length; s++) {
      for (const val of player.hand[s]!.values) {
        let e = s;
        while (e + 1 < player.hand.length && player.hand[e + 1]!.values.includes(val)) {
          e++;
        }
        const len = e - s + 1;
        if (!canBeatTable(len, val, state.table)) continue;
        if (len === player.hand.length) {
          return { type: 'PLAY_COMBO', startIndex: s, endIndex: e, declaredValue: val };
        }

        // Check if removing [s..e] stitches neighbors together into a matching pair/run!
        let mergeBonus = 0;
        if (s > 0 && e + 1 < player.hand.length) {
          const left = player.hand[s - 1]!;
          const right = player.hand[e + 1]!;
          if (left.values.some((v) => right.values.includes(v))) {
            mergeBonus = 15;
          }
        }

        // Slight penalty if playing a sub-slice splits an existing larger run on either side
        const splitsLeft = s > 0 && player.hand[s - 1]!.values.includes(val);
        const splitsRight = e + 1 < player.hand.length && player.hand[e + 1]!.values.includes(val);
        const splitPenalty = (splitsLeft || splitsRight) ? 8 : 0;

        // Avoid breaking an adjacent pair inside our hand when playing a dual card
        let score = len * 10 + mergeBonus - val * 1.2 - splitPenalty;
        if (player.hand.length - len === 1) score += 6;
        combos.push({
          action: { type: 'PLAY_COMBO', startIndex: s, endIndex: e, declaredValue: val },
          score,
        });
      }
    }

    if (combos.length > 0) {
      combos.sort((a, b) => b.score - a.score);
      if (difficulty === 'chill' && combos.length >= 2 && rng.next() < 0.25) {
        return combos[1]!.action;
      }
      return combos[0]!.action;
    }

    if (state.deck.length > 0 || state.discard.length > 0) {
      return { type: 'DRAW_CARD' };
    }
    return { type: 'PASS_EMPTY_DECK' };
  },
};
