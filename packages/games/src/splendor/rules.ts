import {
  drawFromDeck,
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
import { SPLENDOR_DECK_DATA, SPLENDOR_NOBLES_DATA } from './data.js';
import {
  GEM_COLORS,
  TOKEN_COLORS,
  type CardTier,
  type GemColor,
  type GemCost,
  type SplendorAction,
  type SplendorCard,
  type SplendorNoble,
  type SplendorOptions,
  type SplendorPlayerState,
  type SplendorState,
  type SplendorView,
  type TokenBank,
} from './types.js';

const MAX_TOKENS = 10;
const MAX_RESERVED = 3;
const MARKET_SLOTS = 4;

export function emptyTokenBank(): TokenBank {
  return { white: 0, blue: 0, green: 0, red: 0, black: 0, gold: 0 };
}

export function totalTokens(bank: TokenBank): number {
  return TOKEN_COLORS.reduce((sum, c) => sum + bank[c], 0);
}

export function computeBonuses(purchased: readonly SplendorCard[]): GemCost {
  const b: GemCost = { white: 0, blue: 0, green: 0, red: 0, black: 0 };
  for (const card of purchased) {
    b[card.bonus] += 1;
  }
  return b;
}

export function computePoints(player: Pick<SplendorPlayerState, 'purchased' | 'nobles'>): number {
  let pts = 0;
  for (const c of player.purchased) pts += c.points;
  for (const n of player.nobles) pts += n.points;
  return pts;
}

export function computePayment(
  card: SplendorCard,
  bonuses: GemCost,
  tokens: TokenBank,
): { canAfford: boolean; pay: TokenBank; goldNeeded: number } {
  const pay = emptyTokenBank();
  let goldNeeded = 0;
  for (const c of GEM_COLORS) {
    const netCost = Math.max(0, card.cost[c] - bonuses[c]);
    const paidGem = Math.min(netCost, tokens[c]);
    pay[c] = paidGem;
    goldNeeded += netCost - paidGem;
  }
  pay.gold = goldNeeded;
  return { canAfford: tokens.gold >= goldNeeded, pay, goldNeeded };
}

function meetsNoble(bonuses: GemCost, noble: SplendorNoble): boolean {
  return GEM_COLORS.every((c) => bonuses[c] >= noble.req[c]);
}

function hasAnyStandardMove(state: SplendorState, player: SplendorPlayerState): boolean {
  if (GEM_COLORS.some((c) => state.supply[c] > 0)) return true;
  if (
    player.reserved.length < MAX_RESERVED &&
    ([1, 2, 3] as CardTier[]).some(
      (t) => state.market[t].some((c) => c !== null) || state.decks[t].length > 0,
    )
  ) {
    return true;
  }
  const bonuses = computeBonuses(player.purchased);
  if (player.reserved.some((r) => computePayment(r.card, bonuses, player.tokens).canAfford)) {
    return true;
  }
  for (const t of [1, 2, 3] as CardTier[]) {
    if (
      state.market[t].some(
        (c) => c !== null && computePayment(c, bonuses, player.tokens).canAfford,
      )
    ) {
      return true;
    }
  }
  return false;
}

function refillMarketSlot(
  state: SplendorState,
  tier: CardTier,
  slotIndex: number,
): { market: Record<CardTier, Array<SplendorCard | null>>; decks: Record<CardTier, SplendorCard[]>; drew: boolean } {
  const tierDeck = state.decks[tier];
  const tierMarket = state.market[tier].slice();
  if (tierDeck.length > 0) {
    const { drawn, rest } = drawFromDeck(tierDeck, 1);
    tierMarket[slotIndex] = drawn[0] ?? null;
    return {
      market: { ...state.market, [tier]: tierMarket },
      decks: { ...state.decks, [tier]: rest },
      drew: true,
    };
  }
  tierMarket[slotIndex] = null;
  return {
    market: { ...state.market, [tier]: tierMarket },
    decks: state.decks,
    drew: false,
  };
}

function finishTurn(state: SplendorState, actorIdx: number, summary: string, revealedHiddenInfo: boolean): ApplyActionResult<SplendorState> {
  const actor = state.players[actorIdx]!;
  const bonuses = computeBonuses(actor.purchased);
  const eligible = state.nobles.filter((n) => meetsNoble(bonuses, n));

  if (eligible.length > 1) {
    return {
      state: {
        ...state,
        phase: 'CHOOSE_NOBLE',
        eligibleNobleIds: eligible.map((n) => n.id),
        lastActionSummary: `${actor.name} qualifies for ${eligible.length} nobles — choose one!`,
      },
      summary: `${summary} (choose a noble)`,
      revealedHiddenInfo,
    };
  }

  let nextNobles = state.nobles;
  let nextPlayers = state.players;
  let extra = '';
  if (eligible.length === 1) {
    const chosen = eligible[0]!;
    nextNobles = state.nobles.filter((n) => n.id !== chosen.id);
    nextPlayers = state.players.map((p, i) =>
      i === actorIdx ? { ...p, nobles: [...p.nobles, chosen] } : p,
    );
    extra = ` and attracted ${chosen.name} (+3 VP)`;
  }

  return advanceToNextPlayer(
    { ...state, players: nextPlayers, nobles: nextNobles, eligibleNobleIds: [] },
    actorIdx,
    `${summary}${extra}`,
    revealedHiddenInfo,
  );
}

function advanceToNextPlayer(
  state: SplendorState,
  actorIdx: number,
  summary: string,
  revealedHiddenInfo: boolean,
): ApplyActionResult<SplendorState> {
  const actor = state.players[actorIdx]!;
  const actorPts = computePoints(actor);
  const endTriggeredBy =
    state.endTriggeredBy ?? (actorPts >= state.targetPoints ? actor.id : null);

  const nextTurn = nextIndex(actorIdx, state.players.length);
  const nextRound = nextTurn === 0 ? state.roundNumber + 1 : state.roundNumber;

  if (endTriggeredBy !== null && nextTurn === 0) {
    return {
      state: {
        ...state,
        turnIndex: nextTurn,
        roundNumber: nextRound,
        endTriggeredBy,
        phase: 'GAME_OVER',
        eligibleNobleIds: [],
        lastActionSummary: summary,
      },
      summary: `${summary} — game complete!`,
      revealedHiddenInfo,
    };
  }

  return {
    state: {
      ...state,
      turnIndex: nextTurn,
      roundNumber: nextRound,
      endTriggeredBy,
      phase: 'PLAY',
      eligibleNobleIds: [],
      lastActionSummary: summary,
    },
    summary,
    revealedHiddenInfo,
  };
}

function afterTokenGain(
  state: SplendorState,
  actorIdx: number,
  summary: string,
  revealedHiddenInfo: boolean,
): ApplyActionResult<SplendorState> {
  const actor = state.players[actorIdx]!;
  if (totalTokens(actor.tokens) > MAX_TOKENS) {
    return {
      state: {
        ...state,
        phase: 'RETURN_TOKENS',
        lastActionSummary: `${actor.name} must return ${totalTokens(actor.tokens) - MAX_TOKENS} token(s).`,
      },
      summary: `${summary} (must return down to 10 tokens)`,
      revealedHiddenInfo,
    };
  }
  return finishTurn(state, actorIdx, summary, revealedHiddenInfo);
}

function gemCountForPlayers(playerCount: number): number {
  if (playerCount <= 2) return 4;
  if (playerCount === 3) return 5;
  return 7;
}

function formatGems(gems: readonly GemColor[]): string {
  const label: Record<GemColor, string> = {
    white: 'Diamond',
    blue: 'Sapphire',
    green: 'Emerald',
    red: 'Ruby',
    black: 'Onyx',
  };
  return gems.map((g) => label[g]).join(', ');
}

export const splendorGame: GameDefinition<
  SplendorState,
  SplendorAction,
  SplendorView,
  SplendorOptions
> = {
  meta: {
    id: 'splendor',
    name: 'Splendor',
    tagline: 'Collect gem tokens, build jewel mines, and attract Renaissance nobles',
    minPlayers: 2,
    maxPlayers: 4,
    estimatedMinutes: 30,
    complexity: 'Light',
    categories: ['Engine Building', 'Set Collection', 'Strategy'],
    supportsAsync: true,
    supportsTeams: false,
    accentColor: '#10b981',
    rulesSummary: [
      'On your turn pick 1 action: Take 3 different gems, Take 2 same gems (if pile has ≥4), Reserve 1 card (+1 Gold, max 3), or Buy 1 card.',
      'Purchased cards give permanent gem discounts toward future cards and attract Nobles (+3 VP each, auto-visited at turn end, max 1/turn).',
      'End your turn with at most 10 tokens (gems + gold). If over 10, return excess tokens immediately.',
      'When someone hits 15 VP, finish the round so everyone gets equal turns. Tiebreaker: fewest purchased development cards.',
    ],
  },
  defaultOptions: {
    targetPoints: 15,
  },
  optionFields: [
    {
      key: 'targetPoints',
      label: 'Target Prestige Points',
      type: 'select',
      options: [
        { value: 15, label: 'Standard (15 VP)' },
        { value: 12, label: 'Quick (12 VP)' },
      ],
    },
  ],
  undoPolicy: 'until-hidden-reveal',

  setup(players: PlayerSeat[], options: SplendorOptions, rng: SeededRNG): SplendorState {
    const perGem = gemCountForPlayers(players.length);
    const supply: TokenBank = {
      white: perGem,
      blue: perGem,
      green: perGem,
      red: perGem,
      black: perGem,
      gold: 5,
    };

    const t1 = rng.shuffle(SPLENDOR_DECK_DATA.filter((c) => c.tier === 1));
    const t2 = rng.shuffle(SPLENDOR_DECK_DATA.filter((c) => c.tier === 2));
    const t3 = rng.shuffle(SPLENDOR_DECK_DATA.filter((c) => c.tier === 3));

    const d1 = drawFromDeck(t1, MARKET_SLOTS);
    const d2 = drawFromDeck(t2, MARKET_SLOTS);
    const d3 = drawFromDeck(t3, MARKET_SLOTS);

    const nobles = rng.shuffle([...SPLENDOR_NOBLES_DATA]).slice(0, players.length + 1);

    const playerStates: SplendorPlayerState[] = players.map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      tokens: emptyTokenBank(),
      purchased: [],
      reserved: [],
      nobles: [],
    }));

    return {
      players: playerStates,
      turnIndex: 0,
      roundNumber: 1,
      phase: 'PLAY',
      supply,
      decks: { 1: d1.rest, 2: d2.rest, 3: d3.rest },
      market: { 1: d1.drawn, 2: d2.drawn, 3: d3.drawn },
      nobles,
      eligibleNobleIds: [],
      targetPoints: options?.targetPoints === 12 ? 12 : 15,
      endTriggeredBy: null,
      lastActionSummary: null,
    };
  },

  getActivePlayers(state: SplendorState): string[] {
    if (state.phase === 'GAME_OVER') return [];
    const cur = state.players[state.turnIndex];
    return cur ? [cur.id] : [];
  },

  validateAction(
    state: SplendorState,
    playerId: string,
    action: SplendorAction,
  ): ValidationResult | ValidationFailure {
    if (state.phase === 'GAME_OVER') return { ok: false, error: 'Game is already over' };
    const player = state.players[state.turnIndex];
    if (!player || player.id !== playerId) return { ok: false, error: 'Not your turn' };
    if (!action || typeof action !== 'object') return { ok: false, error: 'Invalid action' };

    if (state.phase === 'RETURN_TOKENS') {
      if (action.type !== 'RETURN_TOKENS') {
        return { ok: false, error: 'Must return excess tokens first' };
      }
      if (!action.tokens || typeof action.tokens !== 'object') {
        return { ok: false, error: 'Invalid token selection' };
      }
      let returning = 0;
      for (const c of TOKEN_COLORS) {
        const amt = action.tokens[c] ?? 0;
        if (!Number.isInteger(amt) || amt < 0 || amt > player.tokens[c]) {
          return { ok: false, error: `Invalid return count for ${c}` };
        }
        returning += amt;
      }
      const after = totalTokens(player.tokens) - returning;
      if (after !== MAX_TOKENS) {
        return { ok: false, error: `Return tokens to reach exactly ${MAX_TOKENS}` };
      }
      return { ok: true };
    }

    if (state.phase === 'CHOOSE_NOBLE') {
      if (action.type !== 'CHOOSE_NOBLE') {
        return { ok: false, error: 'Must choose one noble tile first' };
      }
      if (!state.eligibleNobleIds.includes(action.nobleId)) {
        return { ok: false, error: 'That noble is not eligible' };
      }
      return { ok: true };
    }

    if (action.type === 'TAKE_GEMS') {
      if (!Array.isArray(action.gems) || action.gems.length < 1 || action.gems.length > 3) {
        return { ok: false, error: 'Take 3 different gems or 2 of the same color' };
      }
      for (const g of action.gems) {
        if (!GEM_COLORS.includes(g)) {
          return { ok: false, error: 'Cannot take invalid or gold tokens directly' };
        }
      }
      const nonEmptyColors = GEM_COLORS.filter((c) => state.supply[c] > 0);
      if (action.gems.length === 2 && action.gems[0] === action.gems[1]) {
        const color = action.gems[0]!;
        if (state.supply[color] < 4) {
          return { ok: false, error: `Need at least 4 ${color} gems in supply to take 2` };
        }
        return { ok: true };
      }
      const unique = new Set(action.gems);
      if (unique.size !== action.gems.length) {
        return { ok: false, error: 'Must take distinct colors (or 2 of the same with ≥4 available)' };
      }
      for (const c of unique) {
        if (state.supply[c] < 1) {
          return { ok: false, error: `No ${c} gems available` };
        }
      }
      const maxTakeable = Math.min(3, nonEmptyColors.length);
      if (action.gems.length < maxTakeable) {
        return { ok: false, error: `Take ${maxTakeable} different gems when available` };
      }
      return { ok: true };
    }

    if (action.type === 'RESERVE_CARD') {
      if (player.reserved.length >= MAX_RESERVED) {
        return { ok: false, error: 'You already have 3 reserved cards' };
      }
      if (action.tier !== 1 && action.tier !== 2 && action.tier !== 3) {
        return { ok: false, error: 'Invalid card tier' };
      }
      if (action.cardId) {
        const found = state.market[action.tier].find((c) => c?.id === action.cardId);
        if (!found) return { ok: false, error: 'Card not found in market' };
      } else if (state.decks[action.tier].length === 0) {
        return { ok: false, error: `Tier ${action.tier} deck is empty` };
      }
      return { ok: true };
    }

    if (action.type === 'BUY_CARD') {
      let card: SplendorCard | undefined;
      if (action.source === 'market') {
        const tiers: CardTier[] = action.tier ? [action.tier] : [1, 2, 3];
        for (const t of tiers) {
          card = state.market[t].find((c) => c?.id === action.cardId) ?? undefined;
          if (card) break;
        }
      } else if (action.source === 'reserved') {
        card = player.reserved.find((r) => r.card.id === action.cardId)?.card;
      }
      if (!card) return { ok: false, error: 'Card not available to purchase' };
      const bonuses = computeBonuses(player.purchased);
      const payment = computePayment(card, bonuses, player.tokens);
      if (!payment.canAfford) {
        return { ok: false, error: 'Not enough tokens to buy that card' };
      }
      return { ok: true };
    }

    if (action.type === 'PASS') {
      if (hasAnyStandardMove(state, player)) {
        return { ok: false, error: 'Cannot pass while a legal move is available' };
      }
      return { ok: true };
    }

    return { ok: false, error: 'Unknown Splendor action' };
  },

  applyAction(state: SplendorState, _playerId: string, action: SplendorAction): ApplyActionResult<SplendorState> {
    const actorIdx = state.turnIndex;
    const actor = state.players[actorIdx]!;

    if (action.type === 'RETURN_TOKENS') {
      const nextPlayerTokens = { ...actor.tokens };
      const nextSupply = { ...state.supply };
      for (const c of TOKEN_COLORS) {
        const amt = action.tokens[c] ?? 0;
        nextPlayerTokens[c] -= amt;
        nextSupply[c] += amt;
      }
      const nextPlayers = state.players.map((p, i) =>
        i === actorIdx ? { ...p, tokens: nextPlayerTokens } : p,
      );
      return finishTurn(
        { ...state, players: nextPlayers, supply: nextSupply },
        actorIdx,
        `${actor.name} returned excess tokens`,
        false,
      );
    }

    if (action.type === 'CHOOSE_NOBLE') {
      const chosen = state.nobles.find((n) => n.id === action.nobleId)!;
      const nextNobles = state.nobles.filter((n) => n.id !== chosen.id);
      const nextPlayers = state.players.map((p, i) =>
        i === actorIdx ? { ...p, nobles: [...p.nobles, chosen] } : p,
      );
      return advanceToNextPlayer(
        { ...state, players: nextPlayers, nobles: nextNobles, eligibleNobleIds: [] },
        actorIdx,
        `${actor.name} welcomed ${chosen.name} (+3 VP)`,
        false,
      );
    }

    if (action.type === 'TAKE_GEMS') {
      const nextPlayerTokens = { ...actor.tokens };
      const nextSupply = { ...state.supply };
      for (const g of action.gems) {
        nextSupply[g] -= 1;
        nextPlayerTokens[g] += 1;
      }
      const nextPlayers = state.players.map((p, i) =>
        i === actorIdx ? { ...p, tokens: nextPlayerTokens } : p,
      );
      const summary =
        action.gems.length === 2 && action.gems[0] === action.gems[1]
          ? `${actor.name} took 2 ${formatGems([action.gems[0]!])}`
          : `${actor.name} took ${formatGems(action.gems)}`;
      return afterTokenGain({ ...state, players: nextPlayers, supply: nextSupply }, actorIdx, summary, false);
    }

    if (action.type === 'RESERVE_CARD') {
      const nextSupply = { ...state.supply };
      const nextPlayerTokens = { ...actor.tokens };
      const gotGold = nextSupply.gold > 0;
      if (gotGold) {
        nextSupply.gold -= 1;
        nextPlayerTokens.gold += 1;
      }

      let reservedCard: SplendorCard;
      let isBlind = false;
      let nextMarket = state.market;
      let nextDecks = state.decks;
      let revealedHiddenInfo = false;

      if (action.cardId) {
        const slotIdx = state.market[action.tier].findIndex((c) => c?.id === action.cardId);
        reservedCard = state.market[action.tier][slotIdx]!;
        const refilled = refillMarketSlot(state, action.tier, slotIdx);
        nextMarket = refilled.market;
        nextDecks = refilled.decks;
        revealedHiddenInfo = refilled.drew;
      } else {
        const { drawn, rest } = drawFromDeck(state.decks[action.tier], 1);
        reservedCard = drawn[0]!;
        nextDecks = { ...state.decks, [action.tier]: rest };
        isBlind = true;
        revealedHiddenInfo = true;
      }

      const nextPlayers = state.players.map((p, i) =>
        i === actorIdx
          ? {
              ...p,
              tokens: nextPlayerTokens,
              reserved: [...p.reserved, { card: reservedCard, isBlind }],
            }
          : p,
      );

      const summary = `${actor.name} reserved a Tier ${action.tier} card${isBlind ? ' (blind)' : ''}${gotGold ? ' + 1 Gold' : ''}`;
      return afterTokenGain(
        {
          ...state,
          players: nextPlayers,
          supply: nextSupply,
          market: nextMarket,
          decks: nextDecks,
        },
        actorIdx,
        summary,
        revealedHiddenInfo,
      );
    }

    if (action.type === 'PASS') {
      return finishTurn(state, actorIdx, `${actor.name} passed (no legal moves)`, false);
    }

    // BUY_CARD
    let card: SplendorCard;
    let nextMarket = state.market;
    let nextDecks = state.decks;
    let nextReserved = actor.reserved;
    let revealedHiddenInfo = false;

    if (action.source === 'market') {
      let foundTier: CardTier = action.tier ?? 1;
      let slotIdx = -1;
      const tiers: CardTier[] = action.tier ? [action.tier] : [1, 2, 3];
      for (const t of tiers) {
        const idx = state.market[t].findIndex((c) => c?.id === action.cardId);
        if (idx >= 0) {
          foundTier = t;
          slotIdx = idx;
          break;
        }
      }
      card = state.market[foundTier][slotIdx]!;
      const refilled = refillMarketSlot(state, foundTier, slotIdx);
      nextMarket = refilled.market;
      nextDecks = refilled.decks;
      revealedHiddenInfo = refilled.drew;
    } else {
      card = actor.reserved.find((r) => r.card.id === action.cardId)!.card;
      nextReserved = actor.reserved.filter((r) => r.card.id !== action.cardId);
    }

    const bonuses = computeBonuses(actor.purchased);
    const { pay } = computePayment(card, bonuses, actor.tokens);
    const nextPlayerTokens = { ...actor.tokens };
    const nextSupply = { ...state.supply };
    for (const c of TOKEN_COLORS) {
      nextPlayerTokens[c] -= pay[c];
      nextSupply[c] += pay[c];
    }

    const nextPlayers = state.players.map((p, i) =>
      i === actorIdx
        ? {
            ...p,
            tokens: nextPlayerTokens,
            purchased: [...p.purchased, card],
            reserved: nextReserved,
          }
        : p,
    );

    const summary = `${actor.name} bought a Tier ${card.tier} ${card.bonus} card${card.points > 0 ? ` (${card.points} VP)` : ''}`;
    return finishTurn(
      { ...state, players: nextPlayers, supply: nextSupply, market: nextMarket, decks: nextDecks },
      actorIdx,
      summary,
      revealedHiddenInfo,
    );
  },

  maskState(state: SplendorState, viewerId: string | null): SplendorView {
    return {
      players: state.players.map((p) => {
        const isSelf = viewerId !== null && p.id === viewerId;
        return {
          id: p.id,
          name: p.name,
          avatar: p.avatar,
          color: p.color,
          tokens: { ...p.tokens },
          tokenCount: totalTokens(p.tokens),
          bonuses: computeBonuses(p.purchased),
          purchasedCount: p.purchased.length,
          purchased: p.purchased.map((c) => ({ ...c, cost: { ...c.cost } })),
          reservedCount: p.reserved.length,
          reserved: p.reserved.map((r) => {
            if (r.isBlind && !isSelf) {
              return { tier: r.card.tier, isBlind: true, hidden: true };
            }
            return {
              id: r.card.id,
              tier: r.card.tier,
              bonus: r.card.bonus,
              points: r.card.points,
              cost: { ...r.card.cost },
              isBlind: r.isBlind,
              hidden: false,
            };
          }),
          nobles: p.nobles.map((n) => ({ ...n, req: { ...n.req } })),
          points: computePoints(p),
        };
      }),
      currentPlayerId: state.players[state.turnIndex]?.id ?? '',
      roundNumber: state.roundNumber,
      phase: state.phase,
      supply: { ...state.supply },
      deckCounts: {
        1: state.decks[1].length,
        2: state.decks[2].length,
        3: state.decks[3].length,
      },
      market: {
        1: state.market[1].map((c) => (c ? { ...c, cost: { ...c.cost } } : null)),
        2: state.market[2].map((c) => (c ? { ...c, cost: { ...c.cost } } : null)),
        3: state.market[3].map((c) => (c ? { ...c, cost: { ...c.cost } } : null)),
      },
      nobles: state.nobles.map((n) => ({ ...n, req: { ...n.req } })),
      eligibleNobleIds: [...state.eligibleNobleIds],
      targetPoints: state.targetPoints,
      endTriggeredBy: state.endTriggeredBy,
      lastActionSummary: state.lastActionSummary,
    };
  },

  isGameOver(state: SplendorState): boolean {
    return state.phase === 'GAME_OVER';
  },

  getScores(state: SplendorState): GameScore[] {
    const entries = state.players.map((p) => {
      const cardPoints = p.purchased.reduce((s, c) => s + c.points, 0);
      const noblePoints = p.nobles.reduce((s, n) => s + n.points, 0);
      return {
        playerId: p.id,
        score: cardPoints + noblePoints,
        purchasedCount: p.purchased.length,
        breakdown: {
          cardPoints,
          noblePoints,
          cardsPurchased: p.purchased.length,
        },
      };
    });

    // Official tiebreaker: highest prestige points, then fewest purchased development cards
    entries.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.purchasedCount - b.purchasedCount;
    });

    let rank = 1;
    return entries.map((e, i) => {
      if (i > 0) {
        const prev = entries[i - 1]!;
        if (e.score !== prev.score || e.purchasedCount !== prev.purchasedCount) {
          rank = i + 1;
        }
      }
      return { playerId: e.playerId, score: e.score, rank, breakdown: e.breakdown };
    });
  },

  botAction(
    state: SplendorState,
    playerId: string,
    rng: SeededRNG,
    difficulty: BotDifficulty = 'tactical',
  ): SplendorAction | null {
    const player = state.players[state.turnIndex];
    if (!player || player.id !== playerId || state.phase === 'GAME_OVER') return null;

    const bonuses = computeBonuses(player.purchased);
    const currentPts = computePoints(player);

    // Phase: CHOOSE_NOBLE
    if (state.phase === 'CHOOSE_NOBLE') {
      const pick = state.eligibleNobleIds[0];
      return pick ? { type: 'CHOOSE_NOBLE', nobleId: pick } : null;
    }

    // Score helper for desirable cards (noble progress + VP + early engine discount)
    const nobleNeed = (color: GemColor) => {
      let need = 0;
      for (const n of state.nobles) {
        const gap = n.req[color] - bonuses[color];
        if (gap > 0) need += 1 / gap;
      }
      return need;
    };

    const cardScore = (card: SplendorCard) => {
      const effectiveCost = GEM_COLORS.reduce((s, c) => s + Math.max(0, card.cost[c] - bonuses[c]), 0);
      const triggersNoble = state.nobles.some((n) => {
        const after = { ...bonuses, [card.bonus]: bonuses[card.bonus] + 1 };
        return meetsNoble(after, n);
      });
      const winBonus = currentPts + card.points + (triggersNoble ? 3 : 0) >= state.targetPoints ? 100 : 0;
      const engineVal = player.purchased.length < 7 ? 2.4 : 0.8;
      return (
        winBonus +
        card.points * 4.5 +
        (triggersNoble ? 8 : 0) +
        nobleNeed(card.bonus) * 2.2 +
        engineVal -
        effectiveCost * 0.45 +
        (difficulty === 'chill' ? rng.next() * 2.5 : 0)
      );
    };

    // Phase: RETURN_TOKENS
    if (state.phase === 'RETURN_TOKENS') {
      const excess = totalTokens(player.tokens) - MAX_TOKENS;
      const toReturn: Partial<TokenBank> = {};
      const pool: TokenBank = { ...player.tokens };
      const deficit: Record<GemColor, number> = { white: 0, blue: 0, green: 0, red: 0, black: 0 };
      const allMarketCards = [...state.market[1], ...state.market[2], ...state.market[3]].filter(
        (c): c is SplendorCard => c !== null,
      );
      const targets = [
        ...player.reserved.map((r) => r.card),
        ...allMarketCards.sort((a, b) => cardScore(b) - cardScore(a)).slice(0, 3),
      ];
      for (const t of targets) {
        for (const c of GEM_COLORS) {
          deficit[c] += Math.max(0, t.cost[c] - bonuses[c] - player.tokens[c]);
        }
      }
      for (let i = 0; i < excess; i++) {
        // Return colored gems with lowest priority first; avoid returning gold unless needed
        const candidates = GEM_COLORS.filter((c) => pool[c] > 0).sort((a, b) => deficit[a] - deficit[b]);
        const chosen = candidates[0] ?? (pool.gold > 0 ? 'gold' : null);
        if (!chosen) break;
        pool[chosen] -= 1;
        toReturn[chosen] = (toReturn[chosen] ?? 0) + 1;
      }
      return { type: 'RETURN_TOKENS', tokens: toReturn };
    }

    // 1. Evaluate all affordable purchases (market + reserved)
    const affordable: Array<{ action: SplendorAction; score: number }> = [];
    for (const r of player.reserved) {
      if (computePayment(r.card, bonuses, player.tokens).canAfford) {
        affordable.push({
          action: { type: 'BUY_CARD', source: 'reserved', cardId: r.card.id },
          score: cardScore(r.card) + 1.2,
        });
      }
    }
    for (const tier of [1, 2, 3] as CardTier[]) {
      for (const card of state.market[tier]) {
        if (card && computePayment(card, bonuses, player.tokens).canAfford) {
          affordable.push({
            action: { type: 'BUY_CARD', source: 'market', tier, cardId: card.id },
            score: cardScore(card),
          });
        }
      }
    }
    if (affordable.length > 0) {
      affordable.sort((a, b) => b.score - a.score);
      if (difficulty === 'chill' && affordable.length > 1 && rng.next() < 0.25) {
        return affordable[1]!.action;
      }
      return affordable[0]!.action;
    }

    // 2. Plan target card(s) to take optimal gems
    const marketCards = [...state.market[1], ...state.market[2], ...state.market[3]].filter(
      (c): c is SplendorCard => c !== null,
    );
    const rankedTargets = [...player.reserved.map((r) => r.card), ...marketCards].sort((a, b) => {
      const gapA = GEM_COLORS.reduce(
        (s, c) => s + Math.max(0, a.cost[c] - bonuses[c] - player.tokens[c]),
        0,
      );
      const gapB = GEM_COLORS.reduce(
        (s, c) => s + Math.max(0, b.cost[c] - bonuses[c] - player.tokens[c]),
        0,
      );
      return cardScore(b) - gapB * 1.4 - (cardScore(a) - gapA * 1.4);
    });

    const gemPriority: Record<GemColor, number> = {
      white: nobleNeed('white') * 0.6,
      blue: nobleNeed('blue') * 0.6,
      green: nobleNeed('green') * 0.6,
      red: nobleNeed('red') * 0.6,
      black: nobleNeed('black') * 0.6,
    };
    rankedTargets.slice(0, 3).forEach((card, idx) => {
      const w = idx === 0 ? 4 : idx === 1 ? 1.8 : 0.8;
      for (const c of GEM_COLORS) {
        const gap = Math.max(0, card.cost[c] - bonuses[c] - player.tokens[c]);
        if (gap > 0) gemPriority[c] += gap * w;
      }
    });

    const nonEmpty = GEM_COLORS.filter((c) => state.supply[c] > 0);
    if (nonEmpty.length > 0 && totalTokens(player.tokens) < MAX_TOKENS) {
      const bestSingle = [...nonEmpty].sort((a, b) => gemPriority[b] - gemPriority[a]);
      const topColor = bestSingle[0]!;
      const topTarget = rankedTargets[0];
      const topGap = topTarget
        ? Math.max(0, topTarget.cost[topColor] - bonuses[topColor] - player.tokens[topColor])
        : 0;
      if (
        difficulty === 'tactical' &&
        state.supply[topColor] >= 4 &&
        topGap >= 2 &&
        totalTokens(player.tokens) <= 8
      ) {
        return { type: 'TAKE_GEMS', gems: [topColor, topColor] };
      }
      const takeCount = Math.min(3, nonEmpty.length);
      return { type: 'TAKE_GEMS', gems: bestSingle.slice(0, takeCount) };
    }

    // 3. Fallback: reserve a strong card (or blind reserve) if allowed
    if (player.reserved.length < MAX_RESERVED) {
      const bestMarket = [...marketCards].sort((a, b) => cardScore(b) - cardScore(a))[0];
      if (bestMarket) {
        return { type: 'RESERVE_CARD', tier: bestMarket.tier, cardId: bestMarket.id };
      }
      for (const t of [3, 2, 1] as CardTier[]) {
        if (state.decks[t].length > 0) {
          return { type: 'RESERVE_CARD', tier: t };
        }
      }
    }

    // 4. Last-resort token take (even at 10 tokens, returning excess cleanly on next step)
    if (nonEmpty.length > 0) {
      return { type: 'TAKE_GEMS', gems: nonEmpty.slice(0, Math.min(3, nonEmpty.length)) };
    }

    return { type: 'PASS' };
  },
};
