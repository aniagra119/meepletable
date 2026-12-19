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
  PlayedTrickCard,
  SkullCard,
  SkullKingAction,
  SkullKingOptions,
  SkullKingState,
  SkullKingView,
  SkullPlayerState,
  SkullSuit,
} from './types.js';

const SUITS: readonly { suit: SkullSuit; label: string }[] = [
  { suit: 'parrot', label: 'Parrot' },
  { suit: 'chest', label: 'Chest' },
  { suit: 'map', label: 'Map' },
  { suit: 'jolly_roger', label: 'Jolly Roger' },
];

const PIRATE_NAMES = [
  "Rosie D'Laney",
  'Bendt the Bandit',
  'Rascal of Roatan',
  'Juanita Jade',
  'Harry the Giant',
];

const MERMAID_NAMES = ['Sirena', 'Alyra'];

export function buildSkullKingDeck(): SkullCard[] {
  const deck: SkullCard[] = [];
  for (const { suit, label } of SUITS) {
    for (let value = 1; value <= 14; value++) {
      deck.push({
        id: `sk-${suit}-${value}`,
        kind: 'number',
        suit,
        value,
        label: `${label} ${value}`,
      });
    }
  }
  for (let i = 1; i <= 5; i++) {
    deck.push({ id: `sk-escape-${i}`, kind: 'escape', label: 'Escape' });
  }
  for (let i = 0; i < 5; i++) {
    deck.push({ id: `sk-pirate-${i + 1}`, kind: 'pirate', label: PIRATE_NAMES[i]! });
  }
  for (let i = 0; i < 2; i++) {
    deck.push({ id: `sk-mermaid-${i + 1}`, kind: 'mermaid', label: MERMAID_NAMES[i]! });
  }
  deck.push({ id: 'sk-king', kind: 'skull_king', label: 'Skull King' });
  deck.push({ id: 'sk-tigress', kind: 'tigress', label: 'Tigress' });
  return deck;
}

function cardsForRound(round: number, playerCount: number): number {
  return Math.min(round, Math.floor(70 / playerCount));
}

const HAND_SORT_ORDER: Record<string, number> = {
  escape: 0,
  parrot: 1,
  chest: 2,
  map: 3,
  jolly_roger: 4,
  mermaid: 5,
  pirate: 6,
  tigress: 7,
  skull_king: 8,
};

function sortSkullHand(hand: SkullCard[]): SkullCard[] {
  return [...hand].sort((a, b) => {
    const keyA = a.kind === 'number' ? a.suit : a.kind;
    const keyB = b.kind === 'number' ? b.suit : b.kind;
    const rankDiff = (HAND_SORT_ORDER[keyA] ?? 99) - (HAND_SORT_ORDER[keyB] ?? 99);
    if (rankDiff !== 0) return rankDiff;
    if (a.kind === 'number' && b.kind === 'number') {
      return a.value - b.value;
    }
    return a.id.localeCompare(b.id);
  });
}

function effectiveRole(p: PlayedTrickCard): 'escape' | 'pirate' | 'mermaid' | 'skull_king' | 'number' {
  if (p.card.kind === 'tigress') {
    return p.tigressAs === 'escape' ? 'escape' : 'pirate';
  }
  return p.card.kind;
}

export function getLegalCardIds(
  hand: readonly SkullCard[],
  ledSuit: SkullSuit | null,
  suitLockedNone: boolean,
): string[] {
  if (!ledSuit || suitLockedNone) {
    return hand.map((c) => c.id);
  }
  const hasLedSuit = hand.some((c) => c.kind === 'number' && c.suit === ledSuit);
  if (!hasLedSuit) {
    return hand.map((c) => c.id);
  }
  return hand
    .filter((c) => c.kind !== 'number' || c.suit === ledSuit)
    .map((c) => c.id);
}

export function resolveTrick(
  trick: readonly PlayedTrickCard[],
  ledSuit: SkullSuit | null,
): { winnerId: string; bonusPoints: number; reason: string } {
  const roles = trick.map((t) => ({ play: t, role: effectiveRole(t) }));

  const hasSkullKing = roles.some((r) => r.role === 'skull_king');
  const firstMermaid = roles.find((r) => r.role === 'mermaid');
  const firstPirate = roles.find((r) => r.role === 'pirate');
  const skullKingPlay = roles.find((r) => r.role === 'skull_king');

  let winnerPlay: PlayedTrickCard;
  let reason: string;

  if (roles.every((r) => r.role === 'escape')) {
    winnerPlay = roles[0]!.play;
    reason = 'First Escape wins all-Escape trick';
  } else if (hasSkullKing && firstMermaid) {
    winnerPlay = firstMermaid.play;
    reason = 'Mermaid lures the Skull King!';
  } else if (skullKingPlay) {
    winnerPlay = skullKingPlay.play;
    reason = 'Skull King rules the trick';
  } else if (firstPirate) {
    winnerPlay = firstPirate.play;
    reason = 'Pirate takes the trick';
  } else if (firstMermaid) {
    winnerPlay = firstMermaid.play;
    reason = 'Mermaid takes the trick';
  } else {
    const numbered = trick.filter(
      (t): t is PlayedTrickCard & { card: Extract<SkullCard, { kind: 'number' }> } =>
        t.card.kind === 'number',
    );
    const trumps = numbered.filter((t) => t.card.suit === 'jolly_roger');
    const candidates =
      trumps.length > 0
        ? trumps
        : numbered.filter((t) => t.card.suit === (ledSuit ?? numbered[0]?.card.suit));
    winnerPlay = candidates.reduce((best, cur) =>
      cur.card.value > best.card.value ? cur : best,
    );
    reason = `Highest ${winnerPlay.card.label}`;
  }

  // 2021 Edition Bonus Points
  let bonusPoints = 0;
  const winnerRole = effectiveRole(winnerPlay);

  for (const { play, role } of roles) {
    if (play.card.kind === 'number' && play.card.value === 14) {
      bonusPoints += play.card.suit === 'jolly_roger' ? 20 : 10;
    }
    if (winnerRole === 'mermaid' && role === 'skull_king') {
      bonusPoints += 40;
    } else if (winnerRole === 'skull_king' && role === 'pirate') {
      bonusPoints += 30;
    } else if (winnerRole === 'pirate' && role === 'mermaid') {
      bonusPoints += 20;
    }
  }

  return { winnerId: winnerPlay.playerId, bonusPoints, reason };
}

function dealRound(
  players: SkullPlayerState[],
  roundNumber: number,
  totalRounds: number,
  roundStarterIndex: number,
  rng: SeededRNG,
): SkullKingState {
  let deck = rng.shuffle(buildSkullKingDeck());
  const count = cardsForRound(roundNumber, players.length);
  const nextPlayers = players.map((p) => {
    const { drawn, rest } = drawFromDeck(deck, count);
    deck = rest;
    return {
      ...p,
      hand: sortSkullHand(drawn),
      bid: null,
      tricksWon: 0,
      bonusPoints: 0,
    };
  });

  return {
    players: nextPlayers,
    roundNumber,
    totalRounds,
    roundStarterIndex,
    turnIndex: roundStarterIndex,
    phase: 'BIDDING',
    trick: [],
    ledSuit: null,
    suitLockedNone: false,
    lastTrickWinnerId: null,
    lastTrickSummary: null,
    lastTrick: null,
  };
}

export const skullKingGame: GameDefinition<
  SkullKingState,
  SkullKingAction,
  SkullKingView,
  SkullKingOptions
> = {
  meta: {
    id: 'skull-king',
    name: 'Skull King',
    tagline: 'Bid your exact tricks and clash Pirates, Mermaids & the Skull King',
    minPlayers: 2,
    maxPlayers: 8,
    estimatedMinutes: 35,
    complexity: 'Light',
    categories: ['Trick-Taking', 'Bidding'],
    supportsAsync: true,
    supportsTeams: false,
    accentColor: '#ef4444',
    rulesSummary: [
      'Each round deals 1 card in Round 1 up to 10 in Round 10. Everyone simultaneously bids how many tricks they will win.',
      'Follow the led suit if able (Jolly Roger black is trump). Special cards (Escape, Pirate, Mermaid, Skull King, Tigress) can be played anytime.',
      'Hierarchy: Mermaid beats Skull King (+40), Skull King beats Pirates (+30 each), Pirate beats Mermaids (+20 each). Capturing 14s adds +10 (+20 for Black 14).',
      'Hit your bid exact: 20 pts per trick + bonuses (or +10×cards dealt for a 0 bid). Miss your bid: -10 pts per trick off (or -10×cards dealt for failed 0 bid) and 0 bonus.',
    ],
  },
  defaultOptions: {
    totalRounds: 10,
  },
  optionFields: [
    {
      key: 'totalRounds',
      label: 'Rounds',
      type: 'select',
      options: [
        { value: 10, label: '10 Rounds (Full Voyage)' },
        { value: 5, label: '5 Rounds (Quick)' },
      ],
    },
  ],
  undoPolicy: 'until-hidden-reveal',

  setup(players: PlayerSeat[], options: SkullKingOptions, rng: SeededRNG): SkullKingState {
    const base: SkullPlayerState[] = players.map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      hand: [],
      bid: null,
      tricksWon: 0,
      bonusPoints: 0,
      score: 0,
      history: [],
    }));
    return dealRound(base, 1, options.totalRounds || 10, 0, rng);
  },

  getActivePlayers(state: SkullKingState): string[] {
    if (state.phase === 'GAME_OVER') return [];
    if (state.phase === 'BIDDING') {
      return state.players.filter((p) => p.bid === null).map((p) => p.id);
    }
    if (state.phase === 'ROUND_SUMMARY') {
      return [state.players[state.roundStarterIndex]!.id];
    }
    return [state.players[state.turnIndex]!.id];
  },

  validateAction(state: SkullKingState, playerId: string, action: SkullKingAction) {
    const player = state.players.find((p) => p.id === playerId);
    if (!player) return { ok: false, error: 'Player not in game' };

    if (state.phase === 'BIDDING') {
      if (action.type !== 'SUBMIT_BID') return { ok: false, error: 'Must submit a bid' };
      if (player.bid !== null) return { ok: false, error: 'Bid already submitted' };
      const maxBid = player.hand.length;
      if (!Number.isInteger(action.bid) || action.bid < 0 || action.bid > maxBid) {
        return { ok: false, error: `Bid must be between 0 and ${maxBid}` };
      }
      return { ok: true };
    }

    if (state.phase === 'ROUND_SUMMARY') {
      if (action.type !== 'NEXT_ROUND') {
        return { ok: false, error: 'Advance to next round' };
      }
      const captain = state.players[state.roundStarterIndex];
      if (captain && captain.id !== playerId) {
        return { ok: false, error: `Waiting for ${captain.name} to deal next round` };
      }
      return { ok: true };
    }

    if (state.phase === 'TRICK_PLAY') {
      const active = state.players[state.turnIndex]!;
      if (active.id !== playerId) return { ok: false, error: 'Not your turn' };
      if (action.type !== 'PLAY_CARD') return { ok: false, error: 'Must play a card' };
      const card = player.hand.find((c) => c.id === action.cardId);
      if (!card) return { ok: false, error: 'Card not in hand' };
      const legal = getLegalCardIds(player.hand, state.ledSuit, state.suitLockedNone);
      if (!legal.includes(card.id)) {
        return { ok: false, error: `Must follow led suit (${state.ledSuit}) or play a special card` };
      }
      if (card.kind === 'tigress' && action.tigressAs !== 'pirate' && action.tigressAs !== 'escape') {
        return { ok: false, error: 'Must declare Tigress as Pirate or Escape' };
      }
      return { ok: true };
    }

    return { ok: false, error: 'Game is over' };
  },

  applyAction(state: SkullKingState, playerId: string, action: SkullKingAction, rng: SeededRNG) {
    if (action.type === 'SUBMIT_BID') {
      const players = state.players.map((p) =>
        p.id === playerId ? { ...p, bid: action.bid } : p,
      );
      const allBid = players.every((p) => p.bid !== null);
      const player = state.players.find((p) => p.id === playerId)!;
      return {
        state: {
          ...state,
          players,
          phase: allBid ? 'TRICK_PLAY' : 'BIDDING',
          turnIndex: state.roundStarterIndex,
        },
        summary: allBid
          ? `${player.name} locked final bid — bids revealed!`
          : `${player.name} locked in a secret bid`,
        revealedHiddenInfo: allBid,
      };
    }

    if (action.type === 'NEXT_ROUND') {
      const nextRound = state.roundNumber + 1;
      const nextStarter = nextIndex(state.roundStarterIndex, state.players.length);
      return {
        state: dealRound(state.players, nextRound, state.totalRounds, nextStarter, rng),
        summary: `Started Round ${nextRound}`,
        revealedHiddenInfo: true,
      };
    }

    // PLAY_CARD
    const pIdx = state.turnIndex;
    const player = state.players[pIdx]!;
    const card = player.hand.find((c) => c.id === action.cardId)!;
    const played: PlayedTrickCard = {
      playerId,
      card,
      tigressAs: card.kind === 'tigress' ? action.tigressAs : undefined,
    };

    const nextHand = player.hand.filter((c) => c.id !== card.id);
    const nextTrick = [...state.trick, played];

    let ledSuit = state.ledSuit;
    let suitLockedNone = state.suitLockedNone;
    const role = effectiveRole(played);
    if (!suitLockedNone && ledSuit === null) {
      if (role === 'number' && card.kind === 'number') {
        ledSuit = card.suit;
      } else if (role === 'pirate' || role === 'mermaid' || role === 'skull_king') {
        suitLockedNone = true;
      }
    }

    let players = state.players.map((p, i) => (i === pIdx ? { ...p, hand: nextHand } : p));

    // Trick incomplete
    if (nextTrick.length < players.length) {
      return {
        state: {
          ...state,
          players,
          trick: nextTrick,
          ledSuit,
          suitLockedNone,
          turnIndex: nextIndex(pIdx, players.length),
        },
        summary: `${player.name} played ${card.label}${
          card.kind === 'tigress' ? ` (${action.tigressAs})` : ''
        }`,
      };
    }

    // Trick complete!
    const { winnerId, bonusPoints, reason } = resolveTrick(nextTrick, ledSuit);
    const winnerIdx = players.findIndex((p) => p.id === winnerId);
    const winner = players[winnerIdx]!;
    players = players.map((p, i) =>
      i === winnerIdx
        ? { ...p, tricksWon: p.tricksWon + 1, bonusPoints: p.bonusPoints + bonusPoints }
        : p,
    );

    const trickSummary = `${winner.name} won trick (${reason}${
      bonusPoints > 0 ? `, +${bonusPoints} bonus` : ''
    })`;

    const cardsRemaining = players.some((p) => p.hand.length > 0);
    if (cardsRemaining) {
      return {
        state: {
          ...state,
          players,
          trick: [],
          ledSuit: null,
          suitLockedNone: false,
          turnIndex: winnerIdx,
          lastTrickWinnerId: winnerId,
          lastTrickSummary: trickSummary,
          lastTrick: nextTrick,
        },
        summary: trickSummary,
      };
    }

    // Round complete -> score everyone
    const dealtCount = cardsForRound(state.roundNumber, players.length);
    players = players.map((p) => {
      const bid = p.bid ?? 0;
      const won = p.tricksWon;
      let basePoints = 0;
      let earnedBonus = 0;
      if (bid === 0) {
        basePoints = won === 0 ? 10 * dealtCount : -10 * dealtCount;
      } else if (won === bid) {
        basePoints = 20 * bid;
        earnedBonus = p.bonusPoints;
      } else {
        basePoints = -10 * Math.abs(bid - won);
      }
      const roundTotal = basePoints + earnedBonus;
      const cumulative = p.score + roundTotal;
      return {
        ...p,
        score: cumulative,
        history: [
          ...p.history,
          {
            round: state.roundNumber,
            bid,
            won,
            basePoints,
            bonusPoints: earnedBonus,
            roundTotal,
            cumulative,
          },
        ],
      };
    });

    const isFinal = state.roundNumber >= state.totalRounds;
    return {
      state: {
        ...state,
        players,
        trick: [],
        ledSuit: null,
        suitLockedNone: false,
        phase: isFinal ? 'GAME_OVER' : 'ROUND_SUMMARY',
        lastTrickWinnerId: winnerId,
        lastTrickSummary: trickSummary,
        lastTrick: nextTrick,
      },
      summary: `${trickSummary} — Round ${state.roundNumber} scored!`,
      revealedHiddenInfo: true,
    };
  },

  maskState(state: SkullKingState, viewerId: string | null): SkullKingView {
    const activePlayer =
      state.phase === 'TRICK_PLAY'
        ? state.players[state.turnIndex]!
        : state.phase === 'ROUND_SUMMARY'
          ? state.players[state.roundStarterIndex]!
          : null;
    const viewer = viewerId ? state.players.find((p) => p.id === viewerId) : null;
    const legalCardIds =
      state.phase === 'TRICK_PLAY' && viewer && activePlayer?.id === viewer.id
        ? getLegalCardIds(viewer.hand, state.ledSuit, state.suitLockedNone)
        : [];

    return {
      players: state.players.map((p) => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        color: p.color,
        handCount: p.hand.length,
        hand: viewerId === p.id ? p.hand : null,
        bid: state.phase === 'BIDDING' && viewerId !== p.id ? null : p.bid,
        hasBid: p.bid !== null,
        tricksWon: p.tricksWon,
        bonusPoints: p.bonusPoints,
        score: p.score,
        history: p.history,
      })),
      roundNumber: state.roundNumber,
      totalRounds: state.totalRounds,
      cardsThisRound: cardsForRound(state.roundNumber, state.players.length),
      turnIndex: state.turnIndex,
      currentPlayerId: activePlayer ? activePlayer.id : null,
      phase: state.phase,
      trick: state.trick,
      ledSuit: state.ledSuit,
      suitLockedNone: state.suitLockedNone,
      lastTrickWinnerId: state.lastTrickWinnerId,
      lastTrickSummary: state.lastTrickSummary,
      lastTrick: state.lastTrick,
      legalCardIds,
    };
  },

  isGameOver(state: SkullKingState): boolean {
    return state.phase === 'GAME_OVER';
  },

  getScores(state: SkullKingState): GameScore[] {
    return rankScores(
      state.players.map((p) => ({
        playerId: p.id,
        score: p.score,
        breakdown: {
          'Total Score': p.score,
        },
      })),
    );
  },

  botAction(
    state: SkullKingState,
    playerId: string,
    rng: SeededRNG,
    difficulty: BotDifficulty = 'tactical',
  ): SkullKingAction | null {
    const player = state.players.find((p) => p.id === playerId);
    if (!player) return null;

    if (state.phase === 'BIDDING') {
      const n = Math.max(2, state.players.length);
      let expectedWins = 0;
      let hasAnchor = false;
      for (const c of player.hand) {
        if (c.kind === 'skull_king') {
          expectedWins += 0.92;
          hasAnchor = true;
        } else if (c.kind === 'pirate') {
          expectedWins += 0.82;
          hasAnchor = true;
        } else if (c.kind === 'tigress') {
          expectedWins += 0.68;
          hasAnchor = true;
        } else if (c.kind === 'mermaid') {
          expectedWins += 0.48;
        } else if (c.kind === 'number') {
          if (c.suit === 'jolly_roger') {
            if (c.value >= 12) {
              expectedWins += 0.72;
              hasAnchor = true;
            } else if (c.value >= 9) {
              expectedWins += 0.45;
            } else if (c.value >= 6) {
              expectedWins += 0.2;
            } else {
              expectedWins += 0.05;
            }
          } else if (c.value === 14) {
            expectedWins += Math.max(0.12, 0.55 - 0.04 * n);
          } else if (c.value === 13) {
            expectedWins += Math.max(0.08, 0.35 - 0.03 * n);
          } else if (c.value === 12) {
            expectedWins += 0.15;
          }
        }
      }

      let bid =
        expectedWins < 0.55 && !hasAnchor
          ? 0
          : Math.round(expectedWins);
      if (difficulty === 'chill' && rng.next() < 0.3) {
        bid += rng.next() < 0.5 ? 1 : -1;
      }
      bid = Math.max(0, Math.min(player.hand.length, bid));
      return { type: 'SUBMIT_BID', bid };
    }

    if (state.phase === 'ROUND_SUMMARY') {
      return { type: 'NEXT_ROUND' };
    }

    if (state.phase === 'TRICK_PLAY') {
      const legal = getLegalCardIds(player.hand, state.ledSuit, state.suitLockedNone);
      const wantWin = player.tricksWon < (player.bid ?? 0);
      const isLastToAct = state.trick.length === state.players.length - 1;
      const isLeading = state.trick.length === 0;

      const effectiveTrickRole = (card: SkullCard, tigressAs?: 'pirate' | 'escape') =>
        card.kind === 'tigress' ? (tigressAs === 'escape' ? 'escape' : 'pirate') : card.kind;

      const hasMermaidInTrick = state.trick.some(
        (t) => effectiveTrickRole(t.card, t.tigressAs) === 'mermaid',
      );
      const hasSkullKingInTrick = state.trick.some(
        (t) => effectiveTrickRole(t.card, t.tigressAs) === 'skull_king',
      );
      const pirateCountInTrick = state.trick.filter(
        (t) => effectiveTrickRole(t.card, t.tigressAs) === 'pirate',
      ).length;

      const powerScore = (card: SkullCard, tigressAs?: 'pirate' | 'escape'): number => {
        if (card.kind === 'escape') return 0;
        if (card.kind === 'tigress') return tigressAs === 'escape' ? 0 : 68;
        if (card.kind === 'number') {
          return card.suit === 'jolly_roger' ? 30 + card.value : card.value;
        }
        if (card.kind === 'mermaid') return 55;
        if (card.kind === 'pirate') return 70;
        return 85; // skull_king
      };

      type Candidate = {
        card: SkullCard;
        tigressAs?: 'pirate' | 'escape';
        winsNow: boolean;
        power: number;
        score: number;
      };

      const candidates: Candidate[] = [];
      for (const card of player.hand) {
        if (!legal.includes(card.id)) continue;
        const modes: Array<'pirate' | 'escape' | undefined> =
          card.kind === 'tigress' ? ['pirate', 'escape'] : [undefined];
        for (const tigressAs of modes) {
          const simPlay: PlayedTrickCard = {
            playerId,
            card,
            ...(tigressAs ? { tigressAs } : {}),
          };
          const simTrick = [...state.trick, simPlay];
          let simLedSuit = state.ledSuit;
          if (!simLedSuit && !state.suitLockedNone && card.kind === 'number') {
            simLedSuit = card.suit;
          }
          const winsNow = resolveTrick(simTrick, simLedSuit).winnerId === playerId;
          const power = powerScore(card, tigressAs);
          const role = effectiveTrickRole(card, tigressAs);

          let score = 0;
          if (wantWin) {
            if (winsNow) {
              score += 100;
              // Huge tactical bonuses/penalties around Mermaid/SK/Pirate triangle
              if (role === 'skull_king' && hasMermaidInTrick) {
                score -= 140; // Never walk SK into a Mermaid
              }
              if (role === 'mermaid' && hasSkullKingInTrick) {
                score += 60; // Capture SK for +40 bonus!
              }
              if (role === 'skull_king' && pirateCountInTrick > 0 && !hasMermaidInTrick) {
                score += 30 * pirateCountInTrick; // Capture Pirates for +30 each
              }
              if (isLastToAct) {
                // Save strongest cards when a cheaper card already wins
                score -= power * 0.6;
              } else if (isLeading) {
                // Lead medium-strong winners without recklessly burning SK
                if (role === 'skull_king') score -= 18;
                else if (role === 'pirate') score += 6;
                else score += power * 0.12;
              } else {
                // Mid-trick: strong enough to hold, but conserve SK when safe
                score -= role === 'skull_king' && pirateCountInTrick === 0 ? 15 : power * 0.2;
              }
            } else {
              // Cannot win right now -> dump weakest loser, preserve high cards
              score -= power * 1.1;
              if (role === 'skull_king' && hasMermaidInTrick) score -= 50;
            }
          } else {
            // Want to LOSE (already met bid or bid 0)
            if (isLeading) {
              // Lead escapes first, else lowest non-trump number
              if (role === 'escape') score += 100;
              else score -= power * 1.5;
            } else if (!winsNow) {
              score += 100;
              // Sluff dangerous high cards safely while saving escapes for later
              if (role === 'escape') {
                score -= 25;
              } else {
                // Prefer shedding high numbers & medium trumps safely, keep SK only if safe to avoid huge losses
                score += role === 'skull_king' && hasMermaidInTrick ? 10 : Math.min(power, 65) * 0.8;
              }
            } else {
              // Forced to win -> minimize power & bonus collateral
              score -= power * 1.2;
              if (role === 'skull_king' && pirateCountInTrick > 0) score -= 20;
            }
          }

          candidates.push({ card, tigressAs, winsNow, power, score });
        }
      }

      candidates.sort((a, b) => b.score - a.score);
      const best =
        difficulty === 'chill' && candidates.length >= 2 && rng.next() < 0.28
          ? candidates[1]!
          : candidates[0]!;
      if (best.card.kind === 'tigress') {
        return {
          type: 'PLAY_CARD',
          cardId: best.card.id,
          tigressAs: best.tigressAs ?? (wantWin ? 'pirate' : 'escape'),
        };
      }
      return { type: 'PLAY_CARD', cardId: best.card.id };
    }

    return null;
  },
};
