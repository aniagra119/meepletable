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

  const handSize = players.length <= 4 ? 11 : 9;
  const nextPlayers = players.map((p) => {
    const { drawn, rest: r2 } = drawFromDeck(deck, handSize);
    deck = r2;
    const hasDouble = p.hasDoubleChip ?? true;
    return {
      ...p,
      hand: drawn,
      highRiskAvailable: p.tokensRemaining > 0,
      hasResolvedHighRisk: false,
      hasDoubleChip: hasDouble,
      doubleChipAvailable: hasDouble && p.tokensRemaining > 0,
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
  const wonDoubleChip = new Map<string, boolean>();
  const usedDoubleChip = new Map<string, boolean>();
  for (const p of state.players) {
    deltas.set(p.id, 0);
    refundedTokens.set(p.id, 0);
    wonDoubleChip.set(p.id, false);
    usedDoubleChip.set(p.id, false);
  }

  for (const bet of state.bets) {
    const mult = bet.multiplier ?? (bet.isHighRisk ? 2 : 1);
    const spentDouble = mult === 3 || (mult === 2 && !bet.isHighRisk);
    if (spentDouble) {
      usedDoubleChip.set(bet.playerId, true);
    }
    const slot = BET_SLOTS.find((s) => s.id === bet.slotId)!;
    const net = totals[bet.exhibition];
    if (slot.matches(net)) {
      const pts = slot.points * mult;
      deltas.set(bet.playerId, (deltas.get(bet.playerId) ?? 0) + pts);
      refundedTokens.set(bet.playerId, (refundedTokens.get(bet.playerId) ?? 0) + 1);
      if (spentDouble) {
        wonDoubleChip.set(bet.playerId, true);
      }
    }
  }

  const players = state.players.map((p) => {
    const delta = deltas.get(p.id) ?? 0;
    let tokens = p.tokensRemaining + (refundedTokens.get(p.id) ?? 0);
    let hasDouble = usedDoubleChip.get(p.id)
      ? Boolean(wonDoubleChip.get(p.id))
      : (p.hasDoubleChip ?? true);
    // Catch-up rule: if down to 1 or 0 tokens, restock to all 6 chips (including Double chip)
    if (tokens <= 1) {
      tokens = 6;
      hasDouble = true;
    }
    return {
      ...p,
      prestige: p.prestige + delta,
      lastSeasonDelta: delta,
      tokensRemaining: tokens,
      hasDoubleChip: hasDouble,
      doubleChipAvailable: hasDouble && tokens > 0,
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
      'Each season deals 11 cards (9 in 5p) after placing 5 starter cards in the gallery; leftover cards remain hidden out of play.',
      'Start each season with an optional Opening High-Risk bet: 2× with a standard chip, or 3× TRIPLE Bet using your Double chip (or skip).',
      'On regular turns, hang 2 artworks from your hand and optionally place 1 prediction chip (1× or your 2× Double chip) on an open slot.',
      'Final Round (3 cards left): betting is closed! Hang 2 artworks and secretly discard your final 1 card face-down. Correct bets score Prestige & return your chips (auto-restock to 6 at ≤1).',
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
      hasDoubleChip: true,
      doubleChipAvailable: true,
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
        if (action.useDoubleChip && !(player.doubleChipAvailable ?? player.hasDoubleChip ?? true)) {
          return { ok: false, error: 'Your Double chip is not available this season' };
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
      const isFinalTurn = player.hand.length <= 3;
      if (isFinalTurn && action.bet) {
        return { ok: false, error: 'No betting allowed on the final round of a season' };
      }
      if (player.hand.length === 3 && action.discardCardId) {
        if (!player.hand.some((c) => c.id === action.discardCardId)) {
          return { ok: false, error: 'Discard card not in your hand' };
        }
        if (action.cardIds.includes(action.discardCardId)) {
          return { ok: false, error: 'Cannot both hang and discard the same card' };
        }
      }
      if (action.bet) {
        if (player.tokensRemaining <= 0) {
          return { ok: false, error: 'No prediction tokens left' };
        }
        if (action.bet.useDoubleChip && !(player.doubleChipAvailable ?? player.hasDoubleChip ?? false)) {
          return { ok: false, error: 'Double chip already used this season' };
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
      const multiplier: 2 | 3 = action.type === 'PLACE_HIGH_RISK' && action.useDoubleChip ? 3 : 2;
      const bets =
        action.type === 'PLACE_HIGH_RISK'
          ? [
              ...state.bets,
              {
                playerId,
                exhibition: action.exhibition,
                slotId: action.slotId,
                isHighRisk: true,
                multiplier,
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
              doubleChipAvailable:
                action.type === 'PLACE_HIGH_RISK' && action.useDoubleChip
                  ? false
                  : (p.doubleChipAvailable ?? p.hasDoubleChip ?? true),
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
            ? {
                exhibition: action.exhibition,
                slotId: action.slotId,
                isHighRisk: true,
                multiplier,
              }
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
            ? multiplier === 3
              ? `${player.name} placed a 3× Triple Bet on ${exName} [${slotLabel}]`
              : `${player.name} placed a 2× High-Risk bet on ${exName} [${slotLabel}]`
            : `${player.name} skipped opening High-Risk bet`,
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
    const isFinalTurn = player.hand.length <= 3;
    const playedCards = action.cardIds.map((id) => player.hand.find((c) => c.id === id)!);
    let discardedCard: ArtCard | null = null;
    if (player.hand.length === 3) {
      discardedCard =
        (action.discardCardId
          ? player.hand.find((c) => c.id === action.discardCardId)
          : null) ??
        player.hand.find((c) => !action.cardIds.includes(c.id)) ??
        null;
    }
    const nextHand = discardedCard
      ? []
      : player.hand.filter((c) => !action.cardIds.includes(c.id));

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

    const betObj = !isFinalTurn ? action.bet : undefined;
    const betMult: 1 | 2 = betObj?.useDoubleChip ? 2 : 1;
    const nextBets = betObj
      ? [
          ...state.bets,
          {
            playerId,
            exhibition: betObj.exhibition,
            slotId: betObj.slotId,
            isHighRisk: false,
            multiplier: betMult,
          },
        ]
      : state.bets;

    const players = state.players.map((p, i) =>
      i === pIdx
        ? {
            ...p,
            hand: nextHand,
            tokensRemaining: betObj ? p.tokensRemaining - 1 : p.tokensRemaining,
            doubleChipAvailable:
              betObj?.useDoubleChip
                ? false
                : (p.doubleChipAvailable ?? p.hasDoubleChip ?? true),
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
      betPlaced: betObj
        ? {
            exhibition: betObj.exhibition,
            slotId: betObj.slotId,
            isHighRisk: false,
            multiplier: betMult,
          }
        : null,
      discardedHidden: Boolean(discardedCard),
    };
    const recentMoves = [...(state.recentMoves ?? []), moveRecord].slice(-15);

    const updated: ClassicArtState = {
      ...state,
      players,
      gallery: nextGallery,
      bets: nextBets,
      turnIndex: nextIndex(pIdx, players.length),
      hiddenRemovedCount: state.hiddenRemovedCount + (discardedCard ? 1 : 0),
      moveSeq: nextSeq,
      recentMoves,
    };

    const cardsSummary = playedCards
      .map((c) => {
        const name = EXHIBITIONS.find((e) => e.id === c.exhibition)?.name ?? c.exhibition;
        return `${c.value > 0 ? '+1' : '−1'} ${name}`;
      })
      .join(', ');
    const betExName = betObj
      ? EXHIBITIONS.find((e) => e.id === betObj.exhibition)?.name ?? betObj.exhibition
      : '';
    const betSlotLabel = betObj
      ? BET_SLOTS.find((s) => s.id === betObj.slotId)?.label ?? betObj.slotId
      : '';
    const discardNote = discardedCard ? ' (discarded 1 hidden)' : '';
    const betNote = betObj
      ? ` & ${betMult === 2 ? '2× ' : ''}bet ${betExName} [${betSlotLabel}]`
      : '';

    const allHandsEmpty = players.every((p) => p.hand.length === 0);
    if (allHandsEmpty) {
      return {
        state: scoreSeason(updated),
        summary: `${player.name} hung ${cardsSummary}${discardNote}${betNote} — Season ${state.seasonNumber} scored!`,
        revealedHiddenInfo: true,
      };
    }

    return {
      state: updated,
      summary: `${player.name} hung ${cardsSummary}${discardNote}${betNote}`,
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
        hasDoubleChip: p.hasDoubleChip ?? true,
        doubleChipAvailable: p.doubleChipAvailable ?? (p.hasDoubleChip ?? true),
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

  botAction(
    state: ClassicArtState,
    playerId: string,
    rng: SeededRNG,
    difficulty: BotDifficulty = 'tactical',
  ): ClassicArtAction | null {
    const player = state.players.find((p) => p.id === playerId);
    if (!player) return null;

    const myBets = state.bets.filter((b) => b.playerId === playerId);
    const otherBets = state.bets.filter((b) => b.playerId !== playerId);

    const slotDef = (slotId: (typeof BET_SLOTS)[number]['id']) =>
      BET_SLOTS.find((s) => s.id === slotId)!;

    const betMultiplier = (b: { isHighRisk: boolean; multiplier?: 1 | 2 | 3 }) =>
      b.multiplier ?? (b.isHighRisk ? 3 : 1);

    const estimateProjectedNet = (ex: ExhibitionId, extraDelta: number, remainingCardsInHand: ArtCard[]): number => {
      const cur = netForCards(state.gallery[ex]).net;
      const myRemainingInEx = remainingCardsInHand.filter((c) => c.exhibition === ex);
      const myPos = myRemainingInEx.filter((c) => c.value > 0).length;
      const myNeg = myRemainingInEx.filter((c) => c.value < 0).length;
      // Modest expected opponent drift: roughly proportional to remaining hand size
      const oppDrift = remainingCardsInHand.length >= 6 ? 1 : remainingCardsInHand.length >= 3 ? 0.5 : 0;
      const projected = cur + extraDelta + Math.max(0, myPos - myNeg) * 0.5 + oppDrift;
      return Math.max(0, Math.min(9, Math.round(projected)));
    };

    if (state.phase === 'HIGH_RISK_BET') {
      if (player.tokensRemaining > 0) {
        // Only place a 3x opening bet on an exhibition we strongly control in hand
        let bestChoice: {
          exhibition: ExhibitionId;
          slotId: (typeof BET_SLOTS)[number]['id'];
          confidence: number;
        } | null = null;

        for (const ex of EXHIBITIONS) {
          const inHand = player.hand.filter((c) => c.exhibition === ex.id);
          const pos = inHand.filter((c) => c.value > 0).length;
          const neg = inHand.filter((c) => c.value < 0).length;
          const control = inHand.length * 1.5 + Math.abs(pos - neg) * 1.2;
          if (inHand.length < 3 && Math.abs(pos - neg) < 3) continue;

          const proj = estimateProjectedNet(ex.id, 0, player.hand);
          const openMatch = BET_SLOTS.find(
            (s) =>
              s.matches(proj) &&
              !state.bets.some((b) => b.exhibition === ex.id && b.slotId === s.id),
          );
          if (!openMatch) continue;
          const conf = control + openMatch.points * 0.3;
          if (!bestChoice || conf > bestChoice.confidence) {
            bestChoice = { exhibition: ex.id, slotId: openMatch.id, confidence: conf };
          }
        }

        if (bestChoice && !(difficulty === 'chill' && rng.next() < 0.35)) {
          return {
            type: 'PLACE_HIGH_RISK',
            exhibition: bestChoice.exhibition,
            slotId: bestChoice.slotId,
          };
        }
      }
      return { type: 'SKIP_HIGH_RISK' };
    }

    if (state.phase === 'SEASON_SUMMARY') {
      return { type: 'NEXT_SEASON' };
    }

    if (state.phase === 'SEASON_PLAY') {
      const hand = player.hand;
      const playCount = Math.min(2, hand.length);
      const isFinalTurn = hand.length <= 3;

      type TurnCand = {
        cardIds: string[];
        discardCardId?: string;
        score: number;
      };
      const candidates: TurnCand[] = [];

      const evalPlay = (played: ArtCard[], remaining: ArtCard[]) => {
        const deltaByEx = new Map<ExhibitionId, number>();
        for (const c of played) {
          deltaByEx.set(c.exhibition, (deltaByEx.get(c.exhibition) ?? 0) + c.value);
        }

        let score = 0;

        // Protect our own active bets heavily
        for (const b of myBets) {
          const def = slotDef(b.slotId);
          const mult = betMultiplier(b);
          const curNet = netForCards(state.gallery[b.exhibition]).net;
          const delta = deltaByEx.get(b.exhibition) ?? 0;
          const nextNet = Math.max(0, curNet + delta);
          const projNet = isFinalTurn
            ? nextNet
            : estimateProjectedNet(b.exhibition, delta, remaining);
          const wasMatch = def.matches(curNet);
          const nextMatch = def.matches(projNet);

          if (nextMatch) {
            score += 24 * mult;
          } else if (wasMatch && !nextMatch) {
            score -= 30 * mult;
          } else {
            // Distance reduction toward target slot center
            const targetCenter =
              b.slotId === 'le2' ? 1.5 : b.slotId === 'ge8' ? 8.5 : Number(b.slotId.slice(2));
            score += (Math.abs(curNet - targetCenter) - Math.abs(nextNet - targetCenter)) * 6 * mult;
          }
        }

        // Disrupt opponent bets when affordable
        for (const b of otherBets) {
          const delta = deltaByEx.get(b.exhibition) ?? 0;
          if (delta === 0) continue;
          const def = slotDef(b.slotId);
          const mult = betMultiplier(b);
          const curNet = netForCards(state.gallery[b.exhibition]).net;
          const nextNet = Math.max(0, curNet + delta);
          if (def.matches(curNet) && !def.matches(nextNet)) {
            score += 6 * mult;
          } else if (!def.matches(curNet) && def.matches(nextNet)) {
            score -= 4 * mult;
          }
        }

        // Preserve flexibility in exhibitions we bet on until late turns
        if (!isFinalTurn) {
          for (const c of remaining) {
            if (myBets.some((b) => b.exhibition === c.exhibition)) {
              score += 1.5;
            }
          }
        }

        return score;
      };

      if (playCount === 1) {
        candidates.push({
          cardIds: [hand[0]!.id],
          score: evalPlay([hand[0]!], []),
        });
      } else {
        for (let i = 0; i < hand.length; i++) {
          for (let j = i + 1; j < hand.length; j++) {
            const played = [hand[i]!, hand[j]!];
            const remaining = hand.filter((_, idx) => idx !== i && idx !== j);
            if (isFinalTurn && remaining.length === 1) {
              candidates.push({
                cardIds: [hand[i]!.id, hand[j]!.id],
                discardCardId: remaining[0]!.id,
                score: evalPlay(played, []),
              });
            } else {
              candidates.push({
                cardIds: [hand[i]!.id, hand[j]!.id],
                score: evalPlay(played, remaining),
              });
            }
          }
        }
      }

      candidates.sort((a, b) => b.score - a.score);
      const chosen =
        difficulty === 'chill' && candidates.length >= 2 && rng.next() < 0.25
          ? candidates[1]!
          : candidates[0]!;

      const playedCards = hand.filter((c) => chosen.cardIds.includes(c.id));
      const remainingCards = hand.filter(
        (c) => !chosen.cardIds.includes(c.id) && c.id !== chosen.discardCardId,
      );

      // Select best confident open bet (if allowed)
      let bet:
        | { exhibition: ExhibitionId; slotId: (typeof BET_SLOTS)[number]['id']; useDoubleChip?: boolean }
        | undefined;
      if (!isFinalTurn && player.tokensRemaining > 0) {
        let bestBet: {
          exhibition: ExhibitionId;
          slotId: (typeof BET_SLOTS)[number]['id'];
          score: number;
          confident: boolean;
        } | null = null;

        for (const ex of EXHIBITIONS) {
          const delta = playedCards
            .filter((c) => c.exhibition === ex.id)
            .reduce((s, c) => s + c.value, 0);
          const proj = estimateProjectedNet(ex.id, delta, remainingCards);
          const alreadyMyBet = myBets.some((b) => b.exhibition === ex.id);
          const matchSlot = BET_SLOTS.find(
            (s) =>
              s.matches(proj) &&
              !state.bets.some((b) => b.exhibition === ex.id && b.slotId === s.id),
          );
          if (!matchSlot) continue;
          const handControl = remainingCards.filter((c) => c.exhibition === ex.id).length;
          const confident = handControl >= 1 || hand.length <= 5 || delta !== 0;
          const betScore =
            matchSlot.points + (delta !== 0 ? 1.8 : 0) + handControl * 1.1 - (alreadyMyBet ? 2 : 0);
          if (!bestBet || betScore > bestBet.score) {
            bestBet = { exhibition: ex.id, slotId: matchSlot.id, score: betScore, confident };
          }
        }

        if (bestBet && (bestBet.confident || player.tokensRemaining >= 2)) {
          const useDouble =
            (player.doubleChipAvailable ?? false) &&
            hand.length <= 5 &&
            bestBet.score >= 5 &&
            !(difficulty === 'chill' && rng.next() < 0.5);
          bet = {
            exhibition: bestBet.exhibition,
            slotId: bestBet.slotId,
            ...(useDouble ? { useDoubleChip: true } : {}),
          };
        }
      }

      return {
        type: 'PLAY_TURN',
        cardIds: chosen.cardIds,
        ...(chosen.discardCardId ? { discardCardId: chosen.discardCardId } : {}),
        ...(bet ? { bet } : {}),
      };
    }

    return null;
  },
};
