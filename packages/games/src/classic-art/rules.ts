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
  BetSlotId,
  ClassicArtAction,
  ClassicArtMoveRecord,
  ClassicArtOptions,
  ClassicArtPlayerState,
  ClassicArtState,
  ClassicArtView,
  ExhibitionId,
  PlacedBet,
} from './types.js';

const OFFICIAL_SEASON_CAP = 12;

function emptyGallery(): Record<ExhibitionId, ArtCard[]> {
  return {
    portraits: [],
    landscapes: [],
    still_life: [],
    sculptures: [],
    mythology: [],
  };
}

function emptyCategoryMap(): Record<ExhibitionId, number> {
  return {
    portraits: 0,
    landscapes: 0,
    still_life: 0,
    sculptures: 0,
    mythology: 0,
  };
}

function getCategoryMap(p: ClassicArtPlayerState): Record<ExhibitionId, number> {
  return {
    portraits: p.categoryPrestige?.portraits ?? 0,
    landscapes: p.categoryPrestige?.landscapes ?? 0,
    still_life: p.categoryPrestige?.still_life ?? 0,
    sculptures: p.categoryPrestige?.sculptures ?? 0,
    mythology: p.categoryPrestige?.mythology ?? 0,
  };
}

function sumCategoryPrestige(
  map: Record<ExhibitionId, number>,
  qualifiedOnly: boolean,
): number {
  let total = 0;
  for (const ex of EXHIBITIONS) {
    const val = map[ex.id] ?? 0;
    if (!qualifiedOnly || val >= 5) {
      total += val;
    }
  }
  return total;
}

function countQualifiedCategories(players: readonly ClassicArtPlayerState[]): number {
  let count = 0;
  for (const ex of EXHIBITIONS) {
    if (players.some((p) => (p.categoryPrestige?.[ex.id] ?? 0) >= 5)) {
      count += 1;
    }
  }
  return count;
}

function handSizeForPlayers(playerCount: number): number {
  if (playerCount <= 3) return 11;
  if (playerCount === 4) return 9;
  return 7;
}

function canDoubleDown(p: ClassicArtPlayerState): boolean {
  return p.tokensRemaining >= 2 && !(p.usedDoubleDownThisSeason ?? false);
}

function resolveMode(options: ClassicArtOptions): { mode: 'official' | 'quick'; totalSeasons: number } {
  if (options.mode === 'quick') {
    return { mode: 'quick', totalSeasons: options.seasons || 2 };
  }
  if (options.mode === 'official') {
    return { mode: 'official', totalSeasons: OFFICIAL_SEASON_CAP };
  }
  // Backwards-compatible handling if an older caller passed only { seasons: 2 }
  if (typeof options.seasons === 'number' && options.seasons > 0 && options.seasons < 3) {
    return { mode: 'quick', totalSeasons: options.seasons };
  }
  return { mode: 'official', totalSeasons: OFFICIAL_SEASON_CAP };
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
  mode: 'official' | 'quick',
  seasonNumber: number,
  totalSeasons: number,
  starterIndex: number,
  rng: SeededRNG,
  moveSeq = 0,
): ClassicArtState {
  let deck = rng.shuffle(buildClassicArtDeck());
  const gallery = emptyGallery();

  // Official CMON Classic Art: reveal 2 cards face-up into their matching Exhibitions
  const { drawn: starters, rest } = drawFromDeck(deck, 2);
  deck = rest;
  for (const c of starters) {
    gallery[c.exhibition].push(c);
  }

  const handSize = handSizeForPlayers(players.length);
  const nextPlayers: ClassicArtPlayerState[] = players.map((p) => {
    const { drawn, rest: r2 } = drawFromDeck(deck, handSize);
    deck = r2;
    const cat = getCategoryMap(p);
    const hasDouble = p.tokensRemaining >= 2;
    return {
      ...p,
      hand: drawn,
      highRiskAvailable: p.tokensRemaining > 0,
      hasResolvedHighRisk: false,
      usedDoubleDownThisSeason: false,
      pendingFinalPlay: null,
      categoryPrestige: cat,
      lastSeasonCategoryDeltas: emptyCategoryMap(),
      rawPrestige: sumCategoryPrestige(cat, false),
      hasDoubleChip: hasDouble,
      doubleChipAvailable: hasDouble,
      lastSeasonDelta: 0,
    };
  });

  // Official 2-player variant: separate 10-card facedown House deck
  let houseDeck: ArtCard[] = [];
  if (players.length === 2) {
    const { drawn: hCards, rest: r3 } = drawFromDeck(deck, 10);
    houseDeck = hCards;
    deck = r3;
  }

  return {
    players: nextPlayers,
    mode,
    seasonNumber,
    totalSeasons,
    starterIndex,
    turnIndex: starterIndex,
    phase: 'HIGH_RISK_BET',
    gallery,
    houseDeck,
    bets: [],
    hiddenRemovedCount: deck.length,
    lastSeasonTotals: null,
    moveSeq,
    recentMoves: [],
  };
}

function scoreSeason(state: ClassicArtState): ClassicArtState {
  const mode = state.mode ?? 'official';
  const totals: Record<ExhibitionId, number> = {
    portraits: netForCards(state.gallery.portraits).net,
    landscapes: netForCards(state.gallery.landscapes).net,
    still_life: netForCards(state.gallery.still_life).net,
    sculptures: netForCards(state.gallery.sculptures).net,
    mythology: netForCards(state.gallery.mythology).net,
  };

  const catDeltasByPlayer = new Map<string, Record<ExhibitionId, number>>();
  const refundedTokens = new Map<string, number>();
  for (const p of state.players) {
    catDeltasByPlayer.set(p.id, emptyCategoryMap());
    refundedTokens.set(p.id, 0);
  }

  for (const bet of state.bets) {
    const tokensSpent = bet.tokenCount ?? 1;
    const mult = bet.multiplier ?? (bet.isHighRisk ? (tokensSpent === 2 ? 3 : 2) : tokensSpent);
    const slot = BET_SLOTS.find((s) => s.id === bet.slotId);
    if (!slot) continue;
    const net = totals[bet.exhibition];
    if (slot.matches(net)) {
      const pts = slot.points * mult;
      const dMap = catDeltasByPlayer.get(bet.playerId)!;
      dMap[bet.exhibition] += pts;
      refundedTokens.set(bet.playerId, (refundedTokens.get(bet.playerId) ?? 0) + tokensSpent);
    }
  }

  const players: ClassicArtPlayerState[] = state.players.map((p) => {
    const prevCat = getCategoryMap(p);
    const rawGain = catDeltasByPlayer.get(p.id)!;
    const nextCat = emptyCategoryMap();
    const appliedDelta = emptyCategoryMap();

    for (const ex of EXHIBITIONS) {
      const before = prevCat[ex.id];
      const after = Math.min(10, before + rawGain[ex.id]);
      nextCat[ex.id] = after;
      appliedDelta[ex.id] = after - before;
    }

    const prevScore = p.prestige;
    const rawPrestige = sumCategoryPrestige(nextCat, false);
    const qualifiedPrestige = sumCategoryPrestige(nextCat, mode === 'official');

    // Return successful prediction tokens; High-Risk always returns; if <= 1 left, recover all 6
    let tokens = Math.min(6, p.tokensRemaining + (refundedTokens.get(p.id) ?? 0));
    if (tokens <= 1) {
      tokens = 6;
    }

    return {
      ...p,
      categoryPrestige: nextCat,
      lastSeasonCategoryDeltas: appliedDelta,
      rawPrestige,
      prestige: qualifiedPrestige,
      lastSeasonDelta:
        mode === 'official'
          ? qualifiedPrestige - prevScore
          : Object.values(appliedDelta).reduce((s, v) => s + v, 0),
      tokensRemaining: tokens,
      hasDoubleChip: tokens >= 2,
      doubleChipAvailable: tokens >= 2,
    };
  });

  const allTracksQualified = countQualifiedCategories(players) >= EXHIBITIONS.length;
  const isFinal =
    mode === 'official'
      ? allTracksQualified || state.seasonNumber >= state.totalSeasons
      : state.seasonNumber >= state.totalSeasons;

  return {
    ...state,
    players,
    lastSeasonTotals: totals,
    phase: isFinal ? 'GAME_OVER' : 'SEASON_SUMMARY',
  };
}

function cloneGallery(gallery: Record<ExhibitionId, ArtCard[]>): Record<ExhibitionId, ArtCard[]> {
  return {
    portraits: [...gallery.portraits],
    landscapes: [...gallery.landscapes],
    still_life: [...gallery.still_life],
    sculptures: [...gallery.sculptures],
    mythology: [...gallery.mythology],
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
    tagline: 'Play artworks & outguess rival curators across 5 gallery exhibitions',
    minPlayers: 2,
    maxPlayers: 5,
    estimatedMinutes: 30,
    complexity: 'Light',
    categories: ['Betting', 'Hand Management', 'Deduction'],
    supportsAsync: true,
    supportsTeams: false,
    accentColor: '#ec4899',
    rulesSummary: [
      'Each season reveals 2 starter cards and deals 11 cards (2–3p, plus a 10-card House deck in 2p), 9 (4p), or 7 (5p). Remaining cards stay hidden out of play.',
      'Opening Wager (clockwise): optionally place 1 token (2×) or Double Down with 2 tokens (3×) using your High-Risk token on any unoccupied slot.',
      'Regular turns: hang 2 artworks (+1 House card in 2p) and optionally place 1 token (1×) or Double Down with 2 tokens (2×, once per season) on 1−..4− (Rarity ≤4) or 5+..8+ (Grand ≥5).',
      'Final Round (3 cards left): simultaneously hide 1 card facedown and reveal 2 (+2 House cards in 2p). Winning bets advance that Category track (max 10); only tracks at 5–10 count when every Category has a curator at 5+!',
    ],
  },
  defaultOptions: {
    mode: 'official',
  },
  optionFields: [
    {
      key: 'mode',
      label: 'Game Mode',
      type: 'select',
      options: [
        { value: 'official', label: 'Official Rules (All 5 Tracks ≥5)' },
        { value: 'quick', label: 'Quick Mode (2 Seasons)' },
      ],
    },
  ],
  undoPolicy: 'until-hidden-reveal',

  setup(players: PlayerSeat[], options: ClassicArtOptions, rng: SeededRNG): ClassicArtState {
    const { mode, totalSeasons } = resolveMode(options);
    const base: ClassicArtPlayerState[] = players.map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      hand: [],
      tokensRemaining: 6,
      highRiskAvailable: true,
      hasResolvedHighRisk: false,
      usedDoubleDownThisSeason: false,
      pendingFinalPlay: null,
      categoryPrestige: emptyCategoryMap(),
      lastSeasonCategoryDeltas: emptyCategoryMap(),
      rawPrestige: 0,
      hasDoubleChip: true,
      doubleChipAvailable: true,
      prestige: 0,
      lastSeasonDelta: 0,
    }));
    return setupSeason(base, mode, 1, totalSeasons, 0, rng);
  },

  getActivePlayers(state: ClassicArtState): string[] {
    if (state.phase === 'GAME_OVER') return [];
    if (state.phase === 'HIGH_RISK_BET') {
      return [state.players[state.turnIndex]!.id];
    }
    if (state.phase === 'FINAL_ROUND') {
      return state.players.filter((p) => !p.pendingFinalPlay).map((p) => p.id);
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
      if (state.players[state.turnIndex]!.id !== playerId) {
        return { ok: false, error: 'Not your turn for the opening wager' };
      }
      if (player.hasResolvedHighRisk) return { ok: false, error: 'Already resolved opening wager' };
      if (action.type === 'SKIP_HIGH_RISK') return { ok: true };
      if (action.type === 'PLACE_HIGH_RISK') {
        const tokenCost = action.useDoubleChip ? 2 : 1;
        if (!player.highRiskAvailable || player.tokensRemaining < tokenCost) {
          return {
            ok: false,
            error:
              tokenCost === 2
                ? 'Need at least 2 prediction tokens to Double Down'
                : 'No prediction token available',
          };
        }
        if (action.useDoubleChip && (player.usedDoubleDownThisSeason ?? false)) {
          return { ok: false, error: 'Already used Double Down this season' };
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
      return { ok: false, error: 'Place an opening High-Risk wager or skip' };
    }

    if (state.phase === 'FINAL_ROUND') {
      if (player.pendingFinalPlay) {
        return { ok: false, error: 'Already locked your final cards' };
      }
      if (action.type !== 'PLAY_TURN') {
        return { ok: false, error: 'Choose 2 final cards to hang and 1 to discard' };
      }
      if (action.bet) {
        return { ok: false, error: 'No betting allowed in the final round' };
      }
      const expectedCount = Math.min(2, player.hand.length);
      if (action.cardIds.length !== expectedCount) {
        return { ok: false, error: `Must select ${expectedCount} card(s) to hang` };
      }
      if (new Set(action.cardIds).size !== action.cardIds.length) {
        return { ok: false, error: 'Cannot play the same card twice' };
      }
      for (const cid of action.cardIds) {
        if (!player.hand.some((c) => c.id === cid)) {
          return { ok: false, error: 'Card not in your hand' };
        }
      }
      if (action.discardCardId) {
        if (!player.hand.some((c) => c.id === action.discardCardId)) {
          return { ok: false, error: 'Discard card not in your hand' };
        }
        if (action.cardIds.includes(action.discardCardId)) {
          return { ok: false, error: 'Cannot both hang and discard the same card' };
        }
      }
      return { ok: true };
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
        const tokenCost = action.bet.useDoubleChip ? 2 : 1;
        if (player.tokensRemaining < tokenCost) {
          return {
            ok: false,
            error:
              tokenCost === 2
                ? 'Need at least 2 prediction tokens to Double Down'
                : 'No prediction tokens left',
          };
        }
        if (action.bet.useDoubleChip && (player.usedDoubleDownThisSeason ?? false)) {
          return { ok: false, error: 'Double Down already used this season' };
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
      const isDouble = action.type === 'PLACE_HIGH_RISK' && Boolean(action.useDoubleChip);
      const tokenCost: 1 | 2 = isDouble ? 2 : 1;
      const multiplier: 2 | 3 = isDouble ? 3 : 2;
      const bets: PlacedBet[] =
        action.type === 'PLACE_HIGH_RISK'
          ? [
              ...state.bets,
              {
                playerId,
                exhibition: action.exhibition,
                slotId: action.slotId,
                isHighRisk: true,
                tokenCount: tokenCost,
                multiplier,
              },
            ]
          : state.bets;

      const players = state.players.map((p) => {
        if (p.id !== playerId) return p;
        const nextTokens =
          action.type === 'PLACE_HIGH_RISK' ? p.tokensRemaining - tokenCost : p.tokensRemaining;
        const nextUsedDouble = (p.usedDoubleDownThisSeason ?? false) || isDouble;
        return {
          ...p,
          hasResolvedHighRisk: true,
          tokensRemaining: nextTokens,
          highRiskAvailable: action.type === 'PLACE_HIGH_RISK' ? false : p.highRiskAvailable,
          usedDoubleDownThisSeason: nextUsedDouble,
          doubleChipAvailable: nextTokens >= 2 && !nextUsedDouble,
        };
      });

      const allDone = players.every((p) => p.hasResolvedHighRisk);
      const nextTurn = allDone
        ? state.starterIndex
        : nextIndex(state.turnIndex, players.length);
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
                tokenCount: tokenCost,
                multiplier,
              }
            : null,
      };
      const recentMoves = [...(state.recentMoves ?? []), moveRecord].slice(-18);

      return {
        state: {
          ...state,
          players,
          bets,
          phase: allDone ? 'SEASON_PLAY' : 'HIGH_RISK_BET',
          turnIndex: nextTurn,
          moveSeq: nextSeq,
          recentMoves,
        },
        summary:
          action.type === 'PLACE_HIGH_RISK'
            ? multiplier === 3
              ? `${player.name} doubled down + High-Risk (3×) on ${exName} [${slotLabel}]`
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
          state.mode ?? 'official',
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

    // FINAL_ROUND (simultaneous secret submission of 2 artworks + 1 facedown discard)
    if (state.phase === 'FINAL_ROUND') {
      const player = state.players.find((p) => p.id === playerId)!;
      const discardId =
        action.discardCardId ??
        player.hand.find((c) => !action.cardIds.includes(c.id))?.id ??
        '';
      const playersWithSubmission = state.players.map((p) =>
        p.id === playerId
          ? { ...p, pendingFinalPlay: { cardIds: [...action.cardIds], discardCardId: discardId } }
          : p,
      );

      const allSubmitted = playersWithSubmission.every((p) => Boolean(p.pendingFinalPlay));
      if (!allSubmitted) {
        return {
          state: {
            ...state,
            players: playersWithSubmission,
          },
          summary: `${player.name} locked final artworks`,
        };
      }

      // Reveal everyone's final 2 artworks simultaneously + remaining House cards (2 in 2p)
      const nextGallery = cloneGallery(state.gallery);
      const revealedAll: ClassicArtMoveRecord['cardsPlayed'] = [];
      let discardedCount = 0;

      const clearedPlayers = playersWithSubmission.map((p) => {
        const sub = p.pendingFinalPlay!;
        for (const cid of sub.cardIds) {
          const card = p.hand.find((c) => c.id === cid);
          if (card) {
            nextGallery[card.exhibition].push(card);
            revealedAll.push({
              id: card.id,
              exhibition: card.exhibition,
              value: card.value,
              title: card.title,
            });
          }
        }
        if (sub.discardCardId && p.hand.some((c) => c.id === sub.discardCardId)) {
          discardedCount += 1;
        }
        return {
          ...p,
          hand: [],
          pendingFinalPlay: null,
        };
      });

      const houseRemaining = state.houseDeck ?? [];
      const houseCardsPlayed: NonNullable<ClassicArtMoveRecord['houseCardsPlayed']> = [];
      for (const hCard of houseRemaining) {
        nextGallery[hCard.exhibition].push(hCard);
        houseCardsPlayed.push({
          id: hCard.id,
          exhibition: hCard.exhibition,
          value: hCard.value,
          title: hCard.title,
        });
      }

      const nextSeq = (state.moveSeq ?? 0) + 1;
      const revealRecord: ClassicArtMoveRecord = {
        id: nextSeq,
        seasonNumber: state.seasonNumber,
        playerId: player.id,
        playerName: 'Table',
        playerAvatar: '🏛️',
        playerColor: '#d4b982',
        kind: 'FINAL_REVEAL',
        cardsPlayed: revealedAll,
        ...(houseCardsPlayed.length > 0 ? { houseCardsPlayed } : {}),
        betPlaced: null,
        discardedHidden: discardedCount > 0,
      };
      const recentMoves = [...(state.recentMoves ?? []), revealRecord].slice(-18);

      const preScored: ClassicArtState = {
        ...state,
        players: clearedPlayers,
        gallery: nextGallery,
        houseDeck: [],
        hiddenRemovedCount: state.hiddenRemovedCount + discardedCount,
        moveSeq: nextSeq,
        recentMoves,
      };
      const scored = scoreSeason(preScored);
      const houseNote = houseCardsPlayed.length > 0 ? ` (+${houseCardsPlayed.length} House cards)` : '';

      return {
        state: scored,
        summary: `Final round revealed${houseNote} — Season ${state.seasonNumber} scored!`,
        revealedHiddenInfo: true,
      };
    }

    // SEASON_PLAY (regular clockwise turn)
    const pIdx = state.turnIndex;
    const player = state.players[pIdx]!;
    const playedCards = action.cardIds.map((id) => player.hand.find((c) => c.id === id)!);
    const nextHand = player.hand.filter((c) => !action.cardIds.includes(c.id));

    const nextGallery = cloneGallery(state.gallery);
    for (const c of playedCards) {
      nextGallery[c.exhibition].push(c);
    }

    // Official 2-player variant: reveal 1 House card on every regular turn
    const currentHouseDeck = state.houseDeck ?? [];
    const houseCardsPlayed: NonNullable<ClassicArtMoveRecord['houseCardsPlayed']> = [];
    let nextHouseDeck = currentHouseDeck;
    if (currentHouseDeck.length > 0) {
      const [topHouse, ...restHouse] = currentHouseDeck;
      nextHouseDeck = restHouse;
      if (topHouse) {
        nextGallery[topHouse.exhibition].push(topHouse);
        houseCardsPlayed.push({
          id: topHouse.id,
          exhibition: topHouse.exhibition,
          value: topHouse.value,
          title: topHouse.title,
        });
      }
    }

    const betObj = action.bet;
    const isDouble = Boolean(betObj?.useDoubleChip);
    const tokenCost: 1 | 2 = isDouble ? 2 : 1;
    const betMult: 1 | 2 = isDouble ? 2 : 1;
    const nextBets: PlacedBet[] = betObj
      ? [
          ...state.bets,
          {
            playerId,
            exhibition: betObj.exhibition,
            slotId: betObj.slotId,
            isHighRisk: false,
            tokenCount: tokenCost,
            multiplier: betMult,
          },
        ]
      : state.bets;

    const players = state.players.map((p, i) => {
      if (i !== pIdx) return p;
      const nextTokens = betObj ? p.tokensRemaining - tokenCost : p.tokensRemaining;
      const nextUsedDouble = (p.usedDoubleDownThisSeason ?? false) || isDouble;
      return {
        ...p,
        hand: nextHand,
        tokensRemaining: nextTokens,
        usedDoubleDownThisSeason: nextUsedDouble,
        doubleChipAvailable: nextTokens >= 2 && !nextUsedDouble,
      };
    });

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
      ...(houseCardsPlayed.length > 0 ? { houseCardsPlayed } : {}),
      betPlaced: betObj
        ? {
            exhibition: betObj.exhibition,
            slotId: betObj.slotId,
            isHighRisk: false,
            tokenCount: tokenCost,
            multiplier: betMult,
          }
        : null,
    };
    const recentMoves = [...(state.recentMoves ?? []), moveRecord].slice(-18);

    const allAtFinalThree = players.every((p) => p.hand.length <= 3);
    const updated: ClassicArtState = {
      ...state,
      players,
      gallery: nextGallery,
      houseDeck: nextHouseDeck,
      bets: nextBets,
      phase: allAtFinalThree ? 'FINAL_ROUND' : 'SEASON_PLAY',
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
    const houseNote =
      houseCardsPlayed.length > 0
        ? ` (+ House: ${houseCardsPlayed
            .map((c) => `${c.value > 0 ? '+1' : '−1'} ${EXHIBITIONS.find((e) => e.id === c.exhibition)?.name ?? c.exhibition}`)
            .join(', ')})`
        : '';
    const betExName = betObj
      ? (EXHIBITIONS.find((e) => e.id === betObj.exhibition)?.name ?? betObj.exhibition)
      : '';
    const betSlotLabel = betObj
      ? (BET_SLOTS.find((s) => s.id === betObj.slotId)?.label ?? betObj.slotId)
      : '';
    const betNote = betObj
      ? ` & ${betMult === 2 ? '2× Double ' : ''}bet ${betExName} [${betSlotLabel}]`
      : '';
    const finalNote = allAtFinalThree ? ' — Final simultaneous round!' : '';

    return {
      state: updated,
      summary: `${player.name} hung ${cardsSummary}${houseNote}${betNote}${finalNote}`,
    };
  },

  maskState(state: ClassicArtState, viewerId: string | null): ClassicArtView {
    const mode = state.mode ?? 'official';
    const gallerySummary = {} as ClassicArtView['gallery'];
    for (const ex of EXHIBITIONS) {
      const cards = state.gallery[ex.id];
      const counts = netForCards(cards);
      gallerySummary[ex.id] = { ...counts, cards };
    }

    const activeIds = classicArtGame.getActivePlayers(state);
    return {
      players: state.players.map((p) => {
        const cat = getCategoryMap(p);
        const ddAvail = canDoubleDown(p);
        return {
          id: p.id,
          name: p.name,
          avatar: p.avatar,
          color: p.color,
          handCount: p.hand.length,
          hand: viewerId === p.id ? p.hand : null,
          tokensRemaining: p.tokensRemaining,
          highRiskAvailable: p.highRiskAvailable,
          hasResolvedHighRisk: p.hasResolvedHighRisk,
          hasDoubleChip: ddAvail,
          doubleChipAvailable: ddAvail,
          doubleDownAvailable: ddAvail,
          hasSubmittedFinal: Boolean(p.pendingFinalPlay),
          categoryPrestige: cat,
          lastSeasonCategoryDeltas: p.lastSeasonCategoryDeltas ?? emptyCategoryMap(),
          rawPrestige: p.rawPrestige ?? sumCategoryPrestige(cat, false),
          prestige: p.prestige,
          lastSeasonDelta: p.lastSeasonDelta,
        };
      }),
      mode,
      seasonNumber: state.seasonNumber,
      totalSeasons: mode === 'quick' ? state.totalSeasons : null,
      categoriesQualifiedCount: countQualifiedCategories(state.players),
      houseDeckCount: state.houseDeck?.length ?? 0,
      turnIndex: state.turnIndex,
      currentPlayerId:
        state.phase === 'SEASON_PLAY' || state.phase === 'HIGH_RISK_BET'
          ? state.players[state.turnIndex]!.id
          : null,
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
    const mode = state.mode ?? 'official';
    return rankScores(
      state.players.map((p) => {
        const cat = getCategoryMap(p);
        const rawTotal = sumCategoryPrestige(cat, false);
        const qualified = sumCategoryPrestige(cat, mode === 'official');
        const breakdown: Record<string, number> =
          mode === 'official'
            ? {
                'Qualified (5–10)': qualified,
                'Unqualified (1–4)': rawTotal - qualified,
              }
            : {
                Prestige: rawTotal,
              };
        return {
          playerId: p.id,
          score: p.prestige,
          tieBreaker: rawTotal * 100 + p.tokensRemaining,
          breakdown,
        };
      }),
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

    const myCat = getCategoryMap(player);
    const myBets = state.bets.filter((b) => b.playerId === playerId);
    const otherBets = state.bets.filter((b) => b.playerId !== playerId);

    const slotDef = (slotId: BetSlotId) => BET_SLOTS.find((s) => s.id === slotId)!;

    const betMultiplier = (b: PlacedBet) =>
      b.multiplier ?? (b.isHighRisk ? ((b.tokenCount ?? 1) === 2 ? 3 : 2) : (b.tokenCount ?? 1));

    const slotThreshold = (slotId: BetSlotId): { isLow: boolean; value: number } => {
      const isLow = slotId.startsWith('le');
      return { isLow, value: Number(slotId.slice(2)) };
    };

    const estimateProjectedNet = (
      ex: ExhibitionId,
      extraDelta: number,
      remainingCardsInHand: ArtCard[],
    ): number => {
      const cur = netForCards(state.gallery[ex]).net;
      const myRemainingInEx = remainingCardsInHand.filter((c) => c.exhibition === ex);
      const myPos = myRemainingInEx.filter((c) => c.value > 0).length;
      const myNeg = myRemainingInEx.filter((c) => c.value < 0).length;
      const oppDrift =
        remainingCardsInHand.length >= 7 ? 1.2 : remainingCardsInHand.length >= 4 ? 0.6 : 0;
      const projected = cur + extraDelta + Math.max(0, myPos - myNeg) * 0.5 + oppDrift;
      return Math.max(0, Math.min(10, Math.round(projected)));
    };

    const trackUrgency = (ex: ExhibitionId): number => {
      const mine = myCat[ex];
      if (mine >= 10) return 0.15;
      const anyQualified = state.players.some((p) => (p.categoryPrestige?.[ex] ?? 0) >= 5);
      // Huge priority on pushing an unqualified track (or our own 1-4 track) past 5!
      if (!anyQualified) return 1.65;
      if (mine >= 1 && mine < 5) return 1.45;
      return 1.0;
    };

    if (state.phase === 'HIGH_RISK_BET') {
      if (player.tokensRemaining > 0) {
        let bestChoice: {
          exhibition: ExhibitionId;
          slotId: BetSlotId;
          confidence: number;
          useDouble: boolean;
        } | null = null;

        for (const ex of EXHIBITIONS) {
          if (myCat[ex.id] >= 10) continue;
          const inHand = player.hand.filter((c) => c.exhibition === ex.id);
          const pos = inHand.filter((c) => c.value > 0).length;
          const neg = inHand.filter((c) => c.value < 0).length;
          const urgency = trackUrgency(ex.id);
          const control = (inHand.length * 1.4 + Math.abs(pos - neg) * 1.1) * urgency;
          if (inHand.length < 3 && Math.abs(pos - neg) < 3) continue;

          const proj = estimateProjectedNet(ex.id, 0, player.hand);
          // Pick the safest open slot matching proj (prefer higher payout if strongly controlled)
          const matchingOpen = BET_SLOTS.filter(
            (s) =>
              s.matches(proj) &&
              !state.bets.some((b) => b.exhibition === ex.id && b.slotId === s.id),
          ).sort((a, b) => b.points - a.points);
          const chosenSlot = matchingOpen[0];
          if (!chosenSlot) continue;

          const conf = control + chosenSlot.points * 0.45;
          const useDouble =
            canDoubleDown(player) &&
            chosenSlot.points >= 2 &&
            conf >= 8.2 &&
            difficulty !== 'chill';
          if (!bestChoice || conf > bestChoice.confidence) {
            bestChoice = {
              exhibition: ex.id,
              slotId: chosenSlot.id,
              confidence: conf,
              useDouble,
            };
          }
        }

        if (bestChoice && !(difficulty === 'chill' && rng.next() < 0.35)) {
          return {
            type: 'PLACE_HIGH_RISK',
            exhibition: bestChoice.exhibition,
            slotId: bestChoice.slotId,
            ...(bestChoice.useDouble ? { useDoubleChip: true } : {}),
          };
        }
      }
      return { type: 'SKIP_HIGH_RISK' };
    }

    if (state.phase === 'SEASON_SUMMARY') {
      return { type: 'NEXT_SEASON' };
    }

    if (state.phase === 'SEASON_PLAY' || state.phase === 'FINAL_ROUND') {
      const hand = player.hand;
      const playCount = Math.min(2, hand.length);
      const isFinalTurn = state.phase === 'FINAL_ROUND';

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
            const { isLow, value } = slotThreshold(b.slotId);
            const curDist = isLow ? Math.max(0, curNet - value) : Math.max(0, value - curNet);
            const nextDist = isLow ? Math.max(0, nextNet - value) : Math.max(0, value - nextNet);
            score += (curDist - nextDist) * 7 * mult;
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

      let bet:
        | { exhibition: ExhibitionId; slotId: BetSlotId; useDoubleChip?: boolean }
        | undefined;
      if (!isFinalTurn && player.tokensRemaining > 0) {
        let bestBet: {
          exhibition: ExhibitionId;
          slotId: BetSlotId;
          score: number;
          useDouble: boolean;
        } | null = null;

        for (const ex of EXHIBITIONS) {
          if (myCat[ex.id] >= 10) continue;
          const delta = playedCards
            .filter((c) => c.exhibition === ex.id)
            .reduce((s, c) => s + c.value, 0);
          const projNet = estimateProjectedNet(ex.id, delta, remainingCards);
          const remInEx = remainingCards.filter((c) => c.exhibition === ex.id).length;
          const urgency = trackUrgency(ex.id);

          for (const sl of BET_SLOTS) {
            if (state.bets.some((b) => b.exhibition === ex.id && b.slotId === sl.id)) continue;
            if (!sl.matches(projNet)) continue;
            const { isLow, value } = slotThreshold(sl.id);
            const safetyMargin = isLow ? value - projNet : projNet - value;
            const ev = (sl.points * 2.1 + safetyMargin * 1.1 + remInEx * 0.9) * urgency;
            const useDouble =
              canDoubleDown(player) &&
              sl.points >= 2 &&
              safetyMargin >= 0 &&
              remainingCards.length <= 7 &&
              difficulty !== 'chill';
            if (!bestBet || ev > bestBet.score) {
              bestBet = { exhibition: ex.id, slotId: sl.id, score: ev, useDouble };
            }
          }
        }

        const betThreshold =
          player.tokensRemaining <= 2 && remainingCards.length <= 5 ? 1.5 : 3.2;
        if (bestBet && bestBet.score >= betThreshold) {
          if (!(difficulty === 'chill' && rng.next() < 0.25)) {
            bet = {
              exhibition: bestBet.exhibition,
              slotId: bestBet.slotId,
              ...(bestBet.useDouble ? { useDoubleChip: true } : {}),
            };
          }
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
