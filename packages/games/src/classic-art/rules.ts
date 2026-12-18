import {
  drawFromDeck,
  nextIndex,
  rankScores,
  type GameDefinition,
  type GameScore,
  type PlayerSeat,
  type SeededRNG,
} from '@meepletable/engine';
import { BET_SLOTS, buildClassicArtDeck, EXHIBITIONS } from './data.js';
import type {
  ArtCard,
  ClassicArtAction,
  ClassicArtMoveRecord,
  ClassicArtOptions,
  ClassicArtPlayerState,
  ClassicArtState,
  ClassicArtView,
  ExhibitionId,
} from './types.js';

function emptyGallery(): Record<ExhibitionId, ArtCard[]> {
  return {
    portraits: [],
    landscapes: [],
    still_life: [],
    sculptures: [],
    mythology: [],
  };
}

function netForCards(cards: readonly ArtCard[]): { positive: number; negative: number; net: number } {
  let positive = 0;
  let negative = 0;
  for (const c of cards) {
    if (c.value > 0) positive += 1;
    else negative += 1;
  }
  return { positive, negative, net: Math.max(0, positive - negative) };
}

function setupSeason(
  players: ClassicArtPlayerState[],
  seasonNumber: number,
  totalSeasons: number,
  starterIndex: number,
  rng: SeededRNG,
  moveSeq = 0,
): ClassicArtState {
  let deck = rng.shuffle(buildClassicArtDeck());
  const gallery = emptyGallery();
  const { drawn: starters, rest } = drawFromDeck(deck, 5);
  deck = rest;
  for (const c of starters) {
    gallery[c.exhibition].push(c);
  }

  const handSize = players.length <= 4 ? 10 : 8;
  const nextPlayers = players.map((p) => {
    const { drawn, rest: r2 } = drawFromDeck(deck, handSize);
    deck = r2;
    return {
      ...p,
      hand: drawn,
      highRiskAvailable: p.tokensRemaining > 0,
      hasResolvedHighRisk: false,
      lastSeasonDelta: 0,
    };
  });

  return {
    players: nextPlayers,
    seasonNumber,
    totalSeasons,
    starterIndex,
    turnIndex: starterIndex,
    phase: 'HIGH_RISK_BET',
    gallery,
    bets: [],
    hiddenRemovedCount: deck.length,
    lastSeasonTotals: null,
    moveSeq,
    recentMoves: [],
  };
}

function scoreSeason(state: ClassicArtState): ClassicArtState {
  const totals: Record<ExhibitionId, number> = {
    portraits: netForCards(state.gallery.portraits).net,
    landscapes: netForCards(state.gallery.landscapes).net,
    still_life: netForCards(state.gallery.still_life).net,
    sculptures: netForCards(state.gallery.sculptures).net,
    mythology: netForCards(state.gallery.mythology).net,
  };

  const deltas = new Map<string, number>();
  const refundedTokens = new Map<string, number>();
  for (const p of state.players) {
    deltas.set(p.id, 0);
    refundedTokens.set(p.id, 0);
  }

  for (const bet of state.bets) {
    const slot = BET_SLOTS.find((s) => s.id === bet.slotId)!;
    const net = totals[bet.exhibition];
    if (slot.matches(net)) {
      const pts = slot.points * (bet.isHighRisk ? 2 : 1);
      deltas.set(bet.playerId, (deltas.get(bet.playerId) ?? 0) + pts);
      refundedTokens.set(bet.playerId, (refundedTokens.get(bet.playerId) ?? 0) + 1);
    }
  }

  const players = state.players.map((p) => {
    const delta = deltas.get(p.id) ?? 0;
    let tokens = p.tokensRemaining + (refundedTokens.get(p.id) ?? 0);
    // Catch-up rule: if down to 1 or 0 tokens, refund all 6
    if (tokens <= 1) tokens = 6;
    return {
      ...p,
      prestige: p.prestige + delta,
      lastSeasonDelta: delta,
      tokensRemaining: tokens,
    };
  });

  const isFinal = state.seasonNumber >= state.totalSeasons;
  return {
    ...state,
    players,
    lastSeasonTotals: totals,
    phase: isFinal ? 'GAME_OVER' : 'SEASON_SUMMARY',
  };
}

export const classicArtGame: GameDefinition<
  ClassicArtState,
  ClassicArtAction,
  ClassicArtView,
  ClassicArtOptions
> = {
  meta: {
    id: 'classic-art',
    name: 'Classic Art',
    tagline: 'Play artworks & outguess rival curators on 5 gallery exhibitions',
    minPlayers: 2,
    maxPlayers: 5,
    estimatedMinutes: 30,
    complexity: 'Light',
    categories: ['Betting', 'Hand Management', 'Deduction'],
    supportsAsync: true,
    supportsTeams: false,
    accentColor: '#ec4899',
    rulesSummary: [
      'Each season, some of the 65 cards (11 positive + 2 negative per exhibition) are set aside hidden; 5 starter cards begin in the gallery.',
      'Start each season with an optional High-Risk 2× prediction on any open slot (or skip).',
      'On your turn, play 2 cards from your hand into their exhibitions and optionally place 1 prediction chip on an unoccupied slot.',
      'Negative critique cards cancel positive works 1-for-1. Correct bets score Prestige and return your chip; missed bets forfeit the chip (refunding to 6 if you drop to ≤1).',
    ],
  },
  defaultOptions: {
    seasons: 3,
  },
  optionFields: [
    {
      key: 'seasons',
      label: 'Seasons',
      type: 'select',
      options: [
        { value: 3, label: '3 Seasons (Standard)' },
        { value: 2, label: '2 Seasons (Quick)' },
      ],
    },
  ],
  undoPolicy: 'until-hidden-reveal',

  setup(players: PlayerSeat[], options: ClassicArtOptions, rng: SeededRNG): ClassicArtState {
    const base: ClassicArtPlayerState[] = players.map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      hand: [],
      tokensRemaining: 6,
      highRiskAvailable: true,
      hasResolvedHighRisk: false,
      prestige: 0,
      lastSeasonDelta: 0,
    }));
    return setupSeason(base, 1, options.seasons || 3, 0, rng);
  },

  getActivePlayers(state: ClassicArtState): string[] {
    if (state.phase === 'GAME_OVER') return [];
    if (state.phase === 'HIGH_RISK_BET') {
      return state.players.filter((p) => !p.hasResolvedHighRisk).map((p) => p.id);
    }
    if (state.phase === 'SEASON_SUMMARY') {
      return [state.players[state.starterIndex]!.id];
    }
    return [state.players[state.turnIndex]!.id];
  },

  validateAction(state: ClassicArtState, playerId: string, action: ClassicArtAction) {
    const player = state.players.find((p) => p.id === playerId);
    if (!player) return { ok: false, error: 'Player not found' };

    if (state.phase === 'HIGH_RISK_BET') {
      if (player.hasResolvedHighRisk) return { ok: false, error: 'Already resolved high-risk bet' };
      if (action.type === 'SKIP_HIGH_RISK') return { ok: true };
      if (action.type === 'PLACE_HIGH_RISK') {
        if (!player.highRiskAvailable || player.tokensRemaining <= 0) {
          return { ok: false, error: 'No prediction token available' };
        }
        if (!EXHIBITIONS.some((e) => e.id === action.exhibition)) {
          return { ok: false, error: 'Invalid exhibition' };
        }
        if (!BET_SLOTS.some((s) => s.id === action.slotId)) {
          return { ok: false, error: 'Invalid betting slot' };
        }
        const occupied = state.bets.some(
          (b) => b.exhibition === action.exhibition && b.slotId === action.slotId,
        );
        if (occupied) return { ok: false, error: 'That betting slot is already taken' };
        return { ok: true };
      }
      return { ok: false, error: 'Place a High-Risk bet or skip' };
    }

    if (state.phase === 'SEASON_SUMMARY') {
      if (playerId !== state.players[state.starterIndex]!.id) {
        return { ok: false, error: 'Only the season starter advances to the next season' };
      }
      return action.type === 'NEXT_SEASON'
        ? { ok: true }
        : { ok: false, error: 'Advance to next season' };
    }

    if (state.phase === 'SEASON_PLAY') {
      if (state.players[state.turnIndex]!.id !== playerId) {
        return { ok: false, error: 'Not your turn' };
      }
      if (action.type !== 'PLAY_TURN') return { ok: false, error: 'Must play cards for your turn' };

      const expectedCount = Math.min(2, player.hand.length);
      if (action.cardIds.length !== expectedCount) {
        return { ok: false, error: `Must play ${expectedCount} card(s)` };
      }
      if (new Set(action.cardIds).size !== action.cardIds.length) {
        return { ok: false, error: 'Cannot play the same card twice' };
      }
      for (const cid of action.cardIds) {
        if (!player.hand.some((c) => c.id === cid)) {
          return { ok: false, error: 'Card not in your hand' };
        }
      }
      if (action.bet) {
        if (player.tokensRemaining <= 0) {
          return { ok: false, error: 'No prediction tokens left' };
        }
        if (!EXHIBITIONS.some((e) => e.id === action.bet!.exhibition)) {
          return { ok: false, error: 'Invalid exhibition' };
        }
        if (!BET_SLOTS.some((s) => s.id === action.bet!.slotId)) {
          return { ok: false, error: 'Invalid betting slot' };
        }
        const occupied = state.bets.some(
          (b) => b.exhibition === action.bet!.exhibition && b.slotId === action.bet!.slotId,
        );
        if (occupied) return { ok: false, error: 'Betting slot is already taken' };
      }
      return { ok: true };
    }

    return { ok: false, error: 'Game over' };
  },

  applyAction(state: ClassicArtState, playerId: string, action: ClassicArtAction, rng: SeededRNG) {
    if (action.type === 'SKIP_HIGH_RISK' || action.type === 'PLACE_HIGH_RISK') {
      const player = state.players.find((p) => p.id === playerId)!;
      const bets =
        action.type === 'PLACE_HIGH_RISK'
          ? [
              ...state.bets,
              {
                playerId,
                exhibition: action.exhibition,
                slotId: action.slotId,
                isHighRisk: true,
              },
            ]
          : state.bets;

      const players = state.players.map((p) =>
        p.id === playerId
          ? {
              ...p,
              hasResolvedHighRisk: true,
              tokensRemaining:
                action.type === 'PLACE_HIGH_RISK' ? p.tokensRemaining - 1 : p.tokensRemaining,
              highRiskAvailable: action.type === 'PLACE_HIGH_RISK' ? false : p.highRiskAvailable,
            }
          : p,
      );

      const allDone = players.every((p) => p.hasResolvedHighRisk);
      const exName =
        action.type === 'PLACE_HIGH_RISK'
          ? (EXHIBITIONS.find((e) => e.id === action.exhibition)?.name ?? action.exhibition)
          : '';
      const slotLabel =
        action.type === 'PLACE_HIGH_RISK'
          ? (BET_SLOTS.find((s) => s.id === action.slotId)?.label ?? action.slotId)
          : '';
      const nextSeq = (state.moveSeq ?? 0) + 1;
      const moveRecord: ClassicArtMoveRecord = {
        id: nextSeq,
        seasonNumber: state.seasonNumber,
        playerId: player.id,
        playerName: player.name,
        playerAvatar: player.avatar,
        playerColor: player.color,
        kind: action.type,
        cardsPlayed: [],
        betPlaced:
          action.type === 'PLACE_HIGH_RISK'
            ? { exhibition: action.exhibition, slotId: action.slotId, isHighRisk: true }
            : null,
      };
      const recentMoves = [...(state.recentMoves ?? []), moveRecord].slice(-15);
      return {
        state: {
          ...state,
          players,
          bets,
          phase: allDone ? 'SEASON_PLAY' : 'HIGH_RISK_BET',
          moveSeq: nextSeq,
          recentMoves,
        },
        summary:
          action.type === 'PLACE_HIGH_RISK'
            ? `${player.name} placed a 2× High-Risk bet on ${exName} [${slotLabel}]`
            : `${player.name} skipped High-Risk bet`,
      };
    }

    if (action.type === 'NEXT_SEASON') {
      const nextSeason = state.seasonNumber + 1;
      const nextStarter = nextIndex(state.starterIndex, state.players.length);
      return {
        state: setupSeason(
          state.players,
          nextSeason,
          state.totalSeasons,
          nextStarter,
          rng,
          state.moveSeq ?? 0,
        ),
        summary: `Started Season ${nextSeason}`,
        revealedHiddenInfo: true,
      };
    }

    // PLAY_TURN
    const pIdx = state.turnIndex;
    const player = state.players[pIdx]!;
    const playedCards = action.cardIds.map((id) => player.hand.find((c) => c.id === id)!);
    const nextHand = player.hand.filter((c) => !action.cardIds.includes(c.id));

    const nextGallery: Record<ExhibitionId, ArtCard[]> = {
      portraits: [...state.gallery.portraits],
      landscapes: [...state.gallery.landscapes],
      still_life: [...state.gallery.still_life],
      sculptures: [...state.gallery.sculptures],
      mythology: [...state.gallery.mythology],
    };
    for (const c of playedCards) {
      nextGallery[c.exhibition].push(c);
    }

    const nextBets = action.bet
      ? [
          ...state.bets,
          {
            playerId,
            exhibition: action.bet.exhibition,
            slotId: action.bet.slotId,
            isHighRisk: false,
          },
        ]
      : state.bets;

    const players = state.players.map((p, i) =>
      i === pIdx
        ? {
            ...p,
            hand: nextHand,
            tokensRemaining: action.bet ? p.tokensRemaining - 1 : p.tokensRemaining,
          }
        : p,
    );

    const nextSeq = (state.moveSeq ?? 0) + 1;
    const moveRecord: ClassicArtMoveRecord = {
      id: nextSeq,
      seasonNumber: state.seasonNumber,
      playerId: player.id,
      playerName: player.name,
      playerAvatar: player.avatar,
      playerColor: player.color,
      kind: 'PLAY_TURN',
      cardsPlayed: playedCards.map((c) => ({
        id: c.id,
        exhibition: c.exhibition,
        value: c.value,
        title: c.title,
      })),
      betPlaced: action.bet
        ? { exhibition: action.bet.exhibition, slotId: action.bet.slotId, isHighRisk: false }
        : null,
    };
    const recentMoves = [...(state.recentMoves ?? []), moveRecord].slice(-15);

    const updated: ClassicArtState = {
      ...state,
      players,
      gallery: nextGallery,
      bets: nextBets,
      turnIndex: nextIndex(pIdx, players.length),
      moveSeq: nextSeq,
      recentMoves,
    };

    const cardsSummary = playedCards
      .map((c) => {
        const name = EXHIBITIONS.find((e) => e.id === c.exhibition)?.name ?? c.exhibition;
        return `${c.value > 0 ? '+1' : '−1'} ${name}`;
      })
      .join(', ');
    const betExName = action.bet
      ? EXHIBITIONS.find((e) => e.id === action.bet!.exhibition)?.name ?? action.bet.exhibition
      : '';
    const betSlotLabel = action.bet
      ? BET_SLOTS.find((s) => s.id === action.bet!.slotId)?.label ?? action.bet.slotId
      : '';

    const allHandsEmpty = players.every((p) => p.hand.length === 0);
    if (allHandsEmpty) {
      return {
        state: scoreSeason(updated),
        summary: `${player.name} hung ${cardsSummary}${
          action.bet ? ` & bet ${betExName} [${betSlotLabel}]` : ''
        } — Season ${state.seasonNumber} scored!`,
        revealedHiddenInfo: true,
      };
    }

    return {
      state: updated,
      summary: `${player.name} hung ${cardsSummary}${
        action.bet ? ` & bet ${betExName} [${betSlotLabel}]` : ''
      }`,
    };
  },

  maskState(state: ClassicArtState, viewerId: string | null): ClassicArtView {
    const gallerySummary = {} as ClassicArtView['gallery'];
    for (const ex of EXHIBITIONS) {
      const cards = state.gallery[ex.id];
      const counts = netForCards(cards);
      gallerySummary[ex.id] = { ...counts, cards };
    }

    const activeIds = classicArtGame.getActivePlayers(state);
    return {
      players: state.players.map((p) => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        color: p.color,
        handCount: p.hand.length,
        hand: viewerId === p.id ? p.hand : null,
        tokensRemaining: p.tokensRemaining,
        highRiskAvailable: p.highRiskAvailable,
        hasResolvedHighRisk: p.hasResolvedHighRisk,
        prestige: p.prestige,
        lastSeasonDelta: p.lastSeasonDelta,
      })),
      seasonNumber: state.seasonNumber,
      totalSeasons: state.totalSeasons,
      turnIndex: state.turnIndex,
      currentPlayerId:
        state.phase === 'SEASON_PLAY' ? state.players[state.turnIndex]!.id : null,
      activePlayerIds: activeIds,
      phase: state.phase,
      gallery: gallerySummary,
      bets: state.bets,
      hiddenRemovedCount: state.hiddenRemovedCount,
      lastSeasonTotals: state.lastSeasonTotals,
      recentMoves: state.recentMoves ?? [],
    };
  },

  isGameOver(state: ClassicArtState): boolean {
    return state.phase === 'GAME_OVER';
  },

  getScores(state: ClassicArtState): GameScore[] {
    return rankScores(
      state.players.map((p) => ({
        playerId: p.id,
        score: p.prestige,
        tieBreaker: p.tokensRemaining,
        breakdown: {
          Prestige: p.prestige,
        },
      })),
    );
  },

  botAction(state: ClassicArtState, playerId: string, rng: SeededRNG): ClassicArtAction | null {
    const player = state.players.find((p) => p.id === playerId);
    if (!player) return null;

    if (state.phase === 'HIGH_RISK_BET') {
      if (player.tokensRemaining > 0 && rng.next() < 0.4) {
        const openSlots: Array<{ exhibition: ExhibitionId; slotId: (typeof BET_SLOTS)[number]['id'] }> = [];
        for (const ex of EXHIBITIONS) {
          for (const sl of BET_SLOTS) {
            if (!state.bets.some((b) => b.exhibition === ex.id && b.slotId === sl.id)) {
              openSlots.push({ exhibition: ex.id, slotId: sl.id });
            }
          }
        }
        if (openSlots.length > 0) {
          const pick = rng.pick(openSlots);
          return { type: 'PLACE_HIGH_RISK', ...pick };
        }
      }
      return { type: 'SKIP_HIGH_RISK' };
    }

    if (state.phase === 'SEASON_SUMMARY') {
      return { type: 'NEXT_SEASON' };
    }

    if (state.phase === 'SEASON_PLAY') {
      const count = Math.min(2, player.hand.length);
      const played = player.hand.slice(0, count);
      const cardIds = played.map((c) => c.id);
      let bet: { exhibition: ExhibitionId; slotId: (typeof BET_SLOTS)[number]['id'] } | undefined;
      if (player.tokensRemaining > 0 && rng.next() < 0.65) {
        const targetExId = played[0]?.exhibition ?? rng.pick(EXHIBITIONS).id;
        const delta = played
          .filter((c) => c.exhibition === targetExId)
          .reduce((s, c) => s + c.value, 0);
        const curNet = netForCards(state.gallery[targetExId]).net;
        const projected = Math.max(0, Math.min(8, curNet + delta + 1));
        const preferred =
          BET_SLOTS.find(
            (s) =>
              s.matches(projected) &&
              !state.bets.some((b) => b.exhibition === targetExId && b.slotId === s.id),
          ) ??
          BET_SLOTS.find(
            (s) => !state.bets.some((b) => b.exhibition === targetExId && b.slotId === s.id),
          );
        if (preferred) {
          bet = { exhibition: targetExId, slotId: preferred.id };
        }
      }
      return { type: 'PLAY_TURN', cardIds, bet };
    }

    return null;
  },
};
