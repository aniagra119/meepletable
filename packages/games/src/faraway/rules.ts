import {
  drawFromDeck,
  rankScores,
  type BotDifficulty,
  type GameDefinition,
  type GameScore,
  type PlayerSeat,
  type SeededRNG,
} from '@meepletable/engine';
import { REGION_CARDS, SANCTUARY_CARDS } from './data.js';
import type {
  Biome,
  FarawayAction,
  FarawayOptions,
  FarawayPlayerState,
  FarawayState,
  FarawayView,
  QuestRule,
  RegionCard,
  ReverseScoreStep,
  SanctuaryCard,
  WonderCount,
} from './types.js';

function tallyCards(regions: readonly RegionCard[], sanctuaries: readonly SanctuaryCard[]) {
  const wonders: WonderCount = { stone: 0, chimera: 0, thistle: 0 };
  const biomes: Record<Biome, number> = { red: 0, green: 0, blue: 0, yellow: 0 };
  let nights = 0;
  let clues = 0;

  for (const r of regions) {
    wonders.stone += r.wonders.stone;
    wonders.chimera += r.wonders.chimera;
    wonders.thistle += r.wonders.thistle;
    biomes[r.biome] += 1;
    if (r.night) nights += 1;
    if (r.clue) clues += 1;
  }
  for (const s of sanctuaries) {
    wonders.stone += s.wonders.stone;
    wonders.chimera += s.wonders.chimera;
    wonders.thistle += s.wonders.thistle;
    if (s.biome) biomes[s.biome] += 1;
    if (s.night) nights += 1;
    if (s.clue) clues += 1;
  }
  return { wonders, biomes, nights, clues };
}

function evaluateQuest(
  quest: QuestRule,
  tally: ReturnType<typeof tallyCards>,
): number {
  switch (quest.type) {
    case 'none':
      return 0;
    case 'flat':
      return quest.points;
    case 'per_wonder':
      return tally.wonders[quest.wonder] * quest.points;
    case 'per_biome':
      return tally.biomes[quest.biome] * quest.points;
    case 'per_biomes_any':
      return quest.biomes.reduce((sum, b) => sum + tally.biomes[b], 0) * quest.points;
    case 'per_night':
      return tally.nights * quest.points;
    case 'per_clue':
      return tally.clues * quest.points;
    case 'per_all_four_biomes': {
      const sets = Math.min(
        tally.biomes.red,
        tally.biomes.green,
        tally.biomes.blue,
        tally.biomes.yellow,
      );
      return sets * quest.points;
    }
  }
}

export function scoreFarawayPlayer(
  tableau: readonly RegionCard[],
  sanctuaries: readonly SanctuaryCard[],
): {
  reverseSteps: ReverseScoreStep[];
  sanctuaryPoints: number;
  totalScore: number;
} {
  const reverseSteps: ReverseScoreStep[] = [];
  let runningTotal = 0;

  // Score right-to-left: only cards to the right (inclusive) + sanctuaries exist
  for (let i = tableau.length - 1; i >= 0; i--) {
    const card = tableau[i]!;
    const visibleRegions = tableau.slice(i);
    const tally = tallyCards(visibleRegions, sanctuaries);
    const met =
      tally.wonders.stone >= (card.prerequisites.stone ?? 0) &&
      tally.wonders.chimera >= (card.prerequisites.chimera ?? 0) &&
      tally.wonders.thistle >= (card.prerequisites.thistle ?? 0);

    const pts = met ? evaluateQuest(card.quest, tally) : 0;
    runningTotal += pts;
    reverseSteps.push({
      slotIndex: i,
      regionId: card.id,
      duration: card.duration,
      metPrerequisites: met,
      points: pts,
      runningTotal,
    });
  }

  const fullTally = tallyCards(tableau, sanctuaries);
  let sanctuaryPoints = 0;
  for (const s of sanctuaries) {
    sanctuaryPoints += evaluateQuest(s.quest, fullTally);
  }

  return {
    reverseSteps,
    sanctuaryPoints,
    totalScore: runningTotal + sanctuaryPoints,
  };
}

function visibleCluesForPlayer(p: FarawayPlayerState): number {
  return tallyCards(p.tableau, p.sanctuaries).clues;
}

function setupResolutionStep(state: FarawayState): FarawayState {
  if (state.resolutionCursor >= state.resolutionOrder.length) {
    // End of round!
    if (state.roundNumber >= state.totalRounds) {
      // Score all players in reverse
      const scored = state.players.map((p) => {
        const res = scoreFarawayPlayer(p.tableau, p.sanctuaries);
        return {
          ...p,
          reverseSteps: res.reverseSteps,
          sanctuaryPoints: res.sanctuaryPoints,
          totalScore: res.totalScore,
        };
      });
      return {
        ...state,
        players: scored,
        phase: 'GAME_OVER',
      };
    }

    // Discard remaining card in centerMarket and refill for next round (skip market on final round!)
    const nextRound = state.roundNumber + 1;
    let nextMarket: RegionCard[] = [];
    let nextRegionDeck = state.regionDeck;
    if (nextRound < state.totalRounds) {
      const dealt = drawFromDeck(state.regionDeck, state.players.length + 1);
      nextMarket = dealt.drawn;
      nextRegionDeck = dealt.rest;
    }
    return {
      ...state,
      roundNumber: nextRound,
      phase: 'SELECT_REGION',
      regionDeck: nextRegionDeck,
      centerMarket: nextMarket,
      resolutionOrder: [],
      resolutionCursor: 0,
    };
  }

  const activeId = state.resolutionOrder[state.resolutionCursor]!;
  const player = state.players.find((p) => p.id === activeId)!;

  // Check if player needs sanctuary pick (round >= 2 and duration strictly > previous duration)
  const prevCard = player.tableau[player.tableau.length - 2];
  const latestCard = player.tableau[player.tableau.length - 1]!;
  const earnedSanctuary =
    state.roundNumber >= 2 &&
    prevCard !== undefined &&
    latestCard.duration > prevCard.duration &&
    state.sanctuaryDeck.length > 0;

  let sanctuaryDeck = state.sanctuaryDeck;
  let sanctuaryChoices: SanctuaryCard[] | null = null;
  if (earnedSanctuary) {
    const drawCount = 1 + visibleCluesForPlayer(player);
    const { drawn, rest } = drawFromDeck(sanctuaryDeck, drawCount);
    sanctuaryDeck = rest;
    sanctuaryChoices = drawn;
  }

  const needsDraftPick = state.roundNumber < state.totalRounds;
  const players = state.players.map((p) =>
    p.id === activeId
      ? {
          ...p,
          sanctuaryChoices,
          needsSanctuaryPick: earnedSanctuary,
          needsDraftPick,
        }
      : p,
  );

  // If neither sanctuary nor draft needed (e.g., final round and didn't earn sanctuary), advance cursor immediately!
  if (!earnedSanctuary && !needsDraftPick) {
    return setupResolutionStep({
      ...state,
      players,
      sanctuaryDeck,
      resolutionCursor: state.resolutionCursor + 1,
    });
  }

  return {
    ...state,
    players,
    sanctuaryDeck,
  };
}

export const farawayGame: GameDefinition<
  FarawayState,
  FarawayAction,
  FarawayView,
  FarawayOptions
> = {
  meta: {
    id: 'faraway',
    name: 'Faraway',
    tagline: 'Journey left-to-right across Alula, then score your quests in reverse',
    minPlayers: 2,
    maxPlayers: 6,
    estimatedMinutes: 25,
    complexity: 'Light',
    categories: ['Card Drafting', 'Tableau Building'],
    supportsAsync: true,
    supportsTeams: false,
    accentColor: '#06b6d4',
    rulesSummary: [
      'Over 8 rounds, simultaneously pick 1 Region card from your hand of 3 to add to the right end of your journey.',
      'Resolve in ascending order of Duration number: if your new card is higher than your previous card, draw 1 + Clues Sanctuaries and keep 1.',
      'Then draft 1 new Region from the center market (except on the final round).',
      'At game end, flip your row face down and score RIGHT-TO-LEFT: each card only sees itself, cards to its right, and your Sanctuaries!',
    ],
  },
  defaultOptions: {
    quickMode: false,
  },
  optionFields: [
    {
      key: 'quickMode',
      label: 'Length',
      type: 'select',
      options: [
        { value: false as unknown as string, label: '8 Rounds (Standard)' },
        { value: true as unknown as string, label: '6 Rounds (Quick)' },
      ],
    },
  ],
  undoPolicy: 'until-hidden-reveal',

  setup(players: PlayerSeat[], options: FarawayOptions, rng: SeededRNG): FarawayState {
    let regionDeck = rng.shuffle(REGION_CARDS);
    const sanctuaryDeck = rng.shuffle(SANCTUARY_CARDS);

    const playerStates: FarawayPlayerState[] = players.map((p) => {
      const { drawn, rest } = drawFromDeck(regionDeck, 3);
      regionDeck = rest;
      return {
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        color: p.color,
        hand: drawn,
        tableau: [],
        sanctuaries: [],
        pendingPlay: null,
        sanctuaryChoices: null,
        needsSanctuaryPick: false,
        needsDraftPick: false,
        reverseSteps: null,
        sanctuaryPoints: 0,
        totalScore: 0,
      };
    });

    const { drawn: centerMarket, rest: restRegions } = drawFromDeck(
      regionDeck,
      players.length + 1,
    );

    return {
      players: playerStates,
      roundNumber: 1,
      totalRounds: options.quickMode ? 6 : 8,
      phase: 'SELECT_REGION',
      regionDeck: restRegions,
      sanctuaryDeck,
      centerMarket,
      resolutionOrder: [],
      resolutionCursor: 0,
    };
  },

  getActivePlayers(state: FarawayState): string[] {
    if (state.phase === 'GAME_OVER') return [];
    if (state.phase === 'SELECT_REGION') {
      return state.players.filter((p) => p.pendingPlay === null).map((p) => p.id);
    }
    const id = state.resolutionOrder[state.resolutionCursor];
    return id ? [id] : [];
  },

  validateAction(state: FarawayState, playerId: string, action: FarawayAction) {
    const player = state.players.find((p) => p.id === playerId);
    if (!player) return { ok: false, error: 'Player not found' };

    if (state.phase === 'SELECT_REGION') {
      if (action.type !== 'PLAY_REGION') return { ok: false, error: 'Must select a Region card' };
      if (player.pendingPlay) return { ok: false, error: 'Already selected a Region this round' };
      if (!player.hand.some((c) => c.id === action.cardId)) {
        return { ok: false, error: 'Card not in your hand' };
      }
      return { ok: true };
    }

    if (state.phase === 'SANCTUARY_AND_DRAFT') {
      const activeId = state.resolutionOrder[state.resolutionCursor];
      if (activeId !== playerId) return { ok: false, error: 'Not your turn to resolve' };

      if (player.needsDraftPick) {
        if (action.type !== 'DRAFT_REGION') {
          return { ok: false, error: 'Must draft a Region card from the market first' };
        }
        if (!state.centerMarket.some((c) => c.id === action.cardId)) {
          return { ok: false, error: 'Region not in center market' };
        }
        return { ok: true };
      }

      if (player.needsSanctuaryPick) {
        if (action.type !== 'PICK_SANCTUARY') {
          return { ok: false, error: 'Must pick a Sanctuary card' };
        }
        if (!player.sanctuaryChoices?.some((s) => s.id === action.sanctuaryId)) {
          return { ok: false, error: 'Sanctuary choice not found' };
        }
        return { ok: true };
      }
    }

    return { ok: false, error: 'Invalid action for current phase' };
  },

  applyAction(state: FarawayState, playerId: string, action: FarawayAction) {
    if (action.type === 'PLAY_REGION') {
      const player = state.players.find((p) => p.id === playerId)!;
      const chosen = player.hand.find((c) => c.id === action.cardId)!;
      let players = state.players.map((p) =>
        p.id === playerId
          ? { ...p, hand: p.hand.filter((c) => c.id !== chosen.id), pendingPlay: chosen }
          : p,
      );

      const allSelected = players.every((p) => p.pendingPlay !== null);
      if (!allSelected) {
        return {
          state: { ...state, players },
          summary: `${player.name} selected a Region`,
        };
      }

      // Reveal all simultaneously and sort ascending by duration
      const order = players
        .slice()
        .sort((a, b) => a.pendingPlay!.duration - b.pendingPlay!.duration)
        .map((p) => p.id);

      players = players.map((p) => ({
        ...p,
        tableau: [...p.tableau, p.pendingPlay!],
        pendingPlay: null,
      }));

      const nextState = setupResolutionStep({
        ...state,
        players,
        phase: 'SANCTUARY_AND_DRAFT',
        resolutionOrder: order,
        resolutionCursor: 0,
      });

      return {
        state: nextState,
        summary: `${player.name} completed simultaneous reveal for Round ${state.roundNumber}`,
        revealedHiddenInfo: true,
      };
    }

    if (action.type === 'PICK_SANCTUARY') {
      const player = state.players.find((p) => p.id === playerId)!;
      const picked = player.sanctuaryChoices!.find((s) => s.id === action.sanctuaryId)!;
      const discarded = player.sanctuaryChoices!.filter((s) => s.id !== action.sanctuaryId);

      const players = state.players.map((p) =>
        p.id === playerId
          ? {
              ...p,
              sanctuaries: [...p.sanctuaries, picked],
              sanctuaryChoices: null,
              needsSanctuaryPick: false,
            }
          : p,
      );
      const sanctuaryDeck = [...state.sanctuaryDeck, ...discarded];

      const nextState = setupResolutionStep({
        ...state,
        players,
        sanctuaryDeck,
        resolutionCursor: state.resolutionCursor + 1,
      });
      return {
        state: nextState,
        summary: `${player.name} claimed a Sanctuary`,
        revealedHiddenInfo: true,
      };
    }

    // DRAFT_REGION
    const player = state.players.find((p) => p.id === playerId)!;
    const drafted = state.centerMarket.find((c) => c.id === action.cardId)!;
    const centerMarket = state.centerMarket.filter((c) => c.id !== action.cardId);
    const players = state.players.map((p) =>
      p.id === playerId
        ? { ...p, hand: [...p.hand, drafted], needsDraftPick: false }
        : p,
    );

    if (player.needsSanctuaryPick) {
      return {
        state: { ...state, players, centerMarket },
        summary: `${player.name} drafted Region #${drafted.duration}`,
      };
    }

    const nextState = setupResolutionStep({
      ...state,
      players,
      centerMarket,
      resolutionCursor: state.resolutionCursor + 1,
    });

    const revealedNext =
      nextState.phase !== state.phase ||
      Boolean(
        nextState.players.some((p) => p.needsSanctuaryPick && p.sanctuaryChoices && p.sanctuaryChoices.length > 0),
      );

    return {
      state: nextState,
      summary: `${player.name} drafted Region #${drafted.duration}`,
      ...(revealedNext ? { revealedHiddenInfo: true } : {}),
    };
  },

  maskState(state: FarawayState, viewerId: string | null): FarawayView {
    const activeIds = farawayGame.getActivePlayers(state);
    return {
      players: state.players.map((p) => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        color: p.color,
        handCount: p.hand.length,
        hand: viewerId === p.id ? p.hand : null,
        tableau: p.tableau,
        sanctuaries: p.sanctuaries,
        hasSelected: p.pendingPlay !== null,
        pendingPlayDuration: viewerId === p.id ? (p.pendingPlay?.duration ?? null) : null,
        sanctuaryChoices: viewerId === p.id ? p.sanctuaryChoices : null,
        needsSanctuaryPick: p.needsSanctuaryPick,
        needsDraftPick: p.needsDraftPick,
        reverseSteps: p.reverseSteps,
        sanctuaryPoints: p.sanctuaryPoints,
        totalScore: p.totalScore,
      })),
      roundNumber: state.roundNumber,
      totalRounds: state.totalRounds,
      phase: state.phase,
      regionDeckCount: state.regionDeck.length,
      sanctuaryDeckCount: state.sanctuaryDeck.length,
      centerMarket: state.centerMarket,
      resolutionOrder: state.resolutionOrder,
      activePlayerIds: activeIds,
    };
  },

  isGameOver(state: FarawayState): boolean {
    return state.phase === 'GAME_OVER';
  },

  getScores(state: FarawayState): GameScore[] {
    return rankScores(
      state.players.map((p) => {
        const lowestDuration =
          p.tableau.length > 0 ? Math.min(...p.tableau.map((c) => c.duration)) : 999;
        const regionPts = p.totalScore - p.sanctuaryPoints;
        return {
          playerId: p.id,
          score: p.totalScore,
          tieBreaker: -lowestDuration,
          breakdown: {
            'Region Quests': regionPts,
            Sanctuaries: p.sanctuaryPoints,
          },
        };
      }),
    );
  },

  botAction(
    state: FarawayState,
    playerId: string,
    rng: SeededRNG,
    difficulty: BotDifficulty = 'tactical',
  ): FarawayAction | null {
    const player = state.players.find((p) => p.id === playerId);
    if (!player) return null;

    const unmetPrereqs = (tableau: readonly RegionCard[], sanctuaries: readonly SanctuaryCard[]): WonderCount => {
      const need: WonderCount = { stone: 0, chimera: 0, thistle: 0 };
      for (let i = 0; i < tableau.length; i++) {
        const card = tableau[i]!;
        const tally = tallyCards(tableau.slice(i), sanctuaries);
        need.stone = Math.max(need.stone, Math.max(0, (card.prerequisites.stone ?? 0) - tally.wonders.stone));
        need.chimera = Math.max(need.chimera, Math.max(0, (card.prerequisites.chimera ?? 0) - tally.wonders.chimera));
        need.thistle = Math.max(need.thistle, Math.max(0, (card.prerequisites.thistle ?? 0) - tally.wonders.thistle));
      }
      return need;
    };

    const scoreRegion = (c: RegionCard): number => {
      const simScore = scoreFarawayPlayer([...player.tableau, c], player.sanctuaries).totalScore;
      const curScore = scoreFarawayPlayer(player.tableau, player.sanctuaries).totalScore;
      const exactDelta = simScore - curScore;
      const prevDur = player.tableau[player.tableau.length - 1]?.duration;
      const need = unmetPrereqs(player.tableau, player.sanctuaries);
      const prereqFit =
        Math.min(c.wonders.stone, need.stone) * 4.5 +
        Math.min(c.wonders.chimera, need.chimera) * 4.5 +
        Math.min(c.wonders.thistle, need.thistle) * 4.5;
      const wonderSum = c.wonders.stone + c.wonders.chimera + c.wonders.thistle;
      const isLate = player.tableau.length >= 5;

      let score = exactDelta * (isLate ? 2.4 : 1.3) + prereqFit * (isLate ? 2.0 : 1.1);
      if (!isLate) {
        if (c.quest.type !== 'none') score += 2.2;
        if (c.clue) score += 2.8;
        if (c.night) score += 1.2;
        score += wonderSum * 1.4;
        if (prevDur !== undefined) {
          if (c.duration > prevDur) {
            // Favor ascending with a smaller jump to leave room for future sanctuaries
            const jump = c.duration - prevDur;
            score += Math.max(2.5, 7 - jump * 0.14);
          } else {
            score -= 2.5;
          }
        } else {
          // Turn 1: prefer low-to-mid duration high-quest/wonder anchors so later turns ascend
          score += c.duration <= 28 ? 3.5 : c.duration >= 50 ? -2.5 : 1.0;
        }
      } else {
        // Late turns: score raw guaranteed points + fulfill earlier prerequisites
        if (prevDur !== undefined && c.duration > prevDur) score += 2.0;
        score += (c.quest.type === 'flat' ? c.quest.points * 0.6 : 0) + wonderSum * 0.8;
      }
      return score;
    };

    if (state.phase === 'SELECT_REGION') {
      const scored = player.hand.map((c) => ({ card: c, score: scoreRegion(c) }));
      scored.sort((a, b) => b.score - a.score);
      const chosen =
        difficulty === 'chill' && scored.length >= 2 && rng.next() < 0.28
          ? scored[1]!
          : scored[0]!;
      return { type: 'PLAY_REGION', cardId: chosen.card.id };
    }

    if (player.needsDraftPick && state.centerMarket.length > 0) {
      const scored = state.centerMarket.map((c) => ({
        card: c,
        score:
          scoreRegion(c) +
          (c.clue ? 1.5 : 0) +
          (c.wonders.stone + c.wonders.chimera + c.wonders.thistle) * 1.2,
      }));
      scored.sort((a, b) => b.score - a.score);
      const chosen =
        difficulty === 'chill' && scored.length >= 2 && rng.next() < 0.25
          ? scored[1]!
          : scored[0]!;
      return { type: 'DRAFT_REGION', cardId: chosen.card.id };
    }

    if (player.needsSanctuaryPick && player.sanctuaryChoices && player.sanctuaryChoices.length > 0) {
      const curScore = scoreFarawayPlayer(player.tableau, player.sanctuaries).totalScore;
      const need = unmetPrereqs(player.tableau, player.sanctuaries);
      const scored = player.sanctuaryChoices.map((s) => {
        const delta =
          scoreFarawayPlayer(player.tableau, [...player.sanctuaries, s]).totalScore - curScore;
        const prereqHelp =
          Math.min(s.wonders.stone, need.stone) * 6 +
          Math.min(s.wonders.chimera, need.chimera) * 6 +
          Math.min(s.wonders.thistle, need.thistle) * 6;
        const extras = (s.clue ? 2.5 : 0) + (s.night ? 1.2 : 0) + (s.biome ? 1.0 : 0);
        return { sanctuary: s, score: delta * 2 + prereqHelp + extras };
      });
      scored.sort((a, b) => b.score - a.score);
      const chosen =
        difficulty === 'chill' && scored.length >= 2 && rng.next() < 0.25
          ? scored[1]!
          : scored[0]!;
      return { type: 'PICK_SANCTUARY', sanctuaryId: chosen.sanctuary.id };
    }
    return null;
  },
};
