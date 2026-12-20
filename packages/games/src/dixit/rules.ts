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
import { DIXIT_DECK } from './data.js';
import type {
  DixitAction,
  DixitMotif,
  DixitOptions,
  DixitPlayerState,
  DixitPoolEntry,
  DixitRoundBreakdown,
  DixitState,
  DixitView,
} from './types.js';

const POETIC_CLUES: Record<DixitMotif, readonly string[]> = {
  floating_island: ['Drifting above yesterday', 'Roots with nowhere to land', 'Where clouds take root'],
  clockwork_owl: ['Midnight keeps its own time', 'Gears behind wide eyes', 'Wound up for wisdom'],
  paper_boat: ['Fragile passage across storm', 'Origami bravery', 'Folded wish upon the tide'],
  stairway_moon: ['Steps into silver silence', 'Climbing toward the crescent', 'One tread shy of starlight'],
  lantern_tree: ['Warmth hanging on winter branches', 'Harvest of small suns', 'Fireflies resting on bark'],
  whale_clouds: ['Gentle giant of upper air', 'Breaching the stratosphere', 'Tides made of mist'],
  mirror_door: ['Opening into yourself', 'A threshold that remembers', 'Two worlds, one frame'],
  hourglass_city: ['Skyscrapers built on grains', 'Borrowed time in stone', 'Even towers trickle down'],
  violin_forest: ['Wooden strings in deep moss', 'Music the pines remember', 'Bow across autumn leaves'],
  key_constellation: ['Starlight locks the sky', 'Tracing the brass heavens', 'One tooth made of Orion'],
  balloon_crown: ['Weighted royalty', 'Driftwood coronation', 'Lifting a heavy promise'],
  crystal_lighthouse: ['Refracting lost ships home', 'Prism against dark waters', 'Salt, glass, and beacon'],
};

function handSizeForCount(n: number): number {
  return n === 3 ? 7 : 6;
}

function decoysForCount(n: number): number {
  return n === 3 ? 2 : 1;
}

function drawWithReshuffle(
  deck: DixitState['deck'],
  discard: DixitState['discard'],
  count: number,
  rng: SeededRNG,
): { drawn: DixitState['deck']; deck: DixitState['deck']; discard: DixitState['discard'] } {
  let currentDeck = deck;
  let currentDiscard = discard;
  const drawn: DixitState['deck'] = [];

  while (drawn.length < count) {
    const remaining = count - drawn.length;
    if (currentDeck.length >= remaining) {
      const take = drawFromDeck(currentDeck, remaining);
      drawn.push(...take.drawn);
      currentDeck = take.rest;
      break;
    }

    if (currentDeck.length > 0) {
      drawn.push(...currentDeck);
      currentDeck = [];
    }

    if (currentDiscard.length === 0) {
      break;
    }

    currentDeck = rng.shuffle(currentDiscard);
    currentDiscard = [];
  }

  return { drawn, deck: currentDeck, discard: currentDiscard };
}

function resolveVotes(state: DixitState): DixitState {
  const st = state.players[state.storytellerIndex]!;
  const stEntry = state.pool.find((e) => e.ownerId === st.id)!;
  const nonStorytellers = state.players.filter((p) => p.id !== st.id);
  const stVotes = stEntry.voterIds.length;
  const allOrNone = stVotes === 0 || stVotes === nonStorytellers.length;

  const bases = new Map<string, number>();
  const decoyBonuses = new Map<string, number>();
  for (const p of state.players) {
    bases.set(p.id, 0);
    decoyBonuses.set(p.id, 0);
  }

  if (allOrNone) {
    for (const p of nonStorytellers) {
      bases.set(p.id, 2);
    }
  } else {
    bases.set(st.id, 3);
    for (const voterId of stEntry.voterIds) {
      bases.set(voterId, (bases.get(voterId) ?? 0) + 3);
    }
  }

  // +1 bonus per vote received on decoy cards (uncapped per official base 1-vote Dixit rules)
  for (const entry of state.pool) {
    if (entry.ownerId !== st.id) {
      decoyBonuses.set(
        entry.ownerId,
        (decoyBonuses.get(entry.ownerId) ?? 0) + entry.voterIds.length,
      );
    }
  }

  const players = state.players.map((p) => {
    const base = bases.get(p.id) ?? 0;
    const decoyBonus = decoyBonuses.get(p.id) ?? 0;
    const d = base + decoyBonus;
    let reason = 'Missed Storyteller (0)';
    if (p.id === st.id) {
      reason = allOrNone
        ? stVotes === 0
          ? 'Nobody guessed it (0)'
          : 'Everyone guessed it (0)'
        : 'Goldilocks clue (+3)';
    } else if (allOrNone) {
      reason = decoyBonus > 0 ? `All/None (+2) & +${decoyBonus} decoy` : 'All/None bonus (+2)';
    } else if (stEntry.voterIds.includes(p.id)) {
      reason = decoyBonus > 0 ? `Found Storyteller (+3) & +${decoyBonus} decoy` : 'Found Storyteller (+3)';
    } else if (decoyBonus > 0) {
      reason = `Fooled ${decoyBonus} (+${decoyBonus} decoy)`;
    }
    const lastBreakdown: DixitRoundBreakdown = { base, decoyBonus, reason };
    return { ...p, score: p.score + d, lastDelta: d, lastBreakdown };
  });

  const maxScore = Math.max(...players.map((p) => p.score));
  const isOver = maxScore >= state.targetScore;

  const summary = allOrNone
    ? stVotes === 0
      ? `Nobody guessed ${st.name}'s card — Storyteller 0, others +2 (+1 per decoy vote)!`
      : `Everyone guessed ${st.name}'s card — Storyteller 0, others +2!`
    : `${stVotes} ${stVotes === 1 ? 'player' : 'players'} found ${st.name}'s card — Storyteller & guessers +3!`;

  return {
    ...state,
    players,
    phase: isOver ? 'GAME_OVER' : 'ROUND_REVEAL',
    roundSummary: summary,
  };
}

export const dixitGame: GameDefinition<DixitState, DixitAction, DixitView, DixitOptions> = {
  meta: {
    id: 'dixit',
    name: 'Dixit',
    tagline: 'Craft poetic clues for surreal dreamscape cards without being too obvious',
    minPlayers: 3,
    maxPlayers: 8,
    estimatedMinutes: 30,
    complexity: 'Light',
    categories: ['Party', 'Storytelling', 'Bluffing'],
    supportsAsync: true,
    supportsTeams: false,
    accentColor: '#a855f7',
    rulesSummary: [
      'The Storyteller secretly picks 1 card from their hand and gives a clue (word, phrase, lyric, or mood).',
      'Other players secretly submit 1 matching decoy card (2 decoys each in a 3-player game). All cards are shuffled face-up.',
      'Everyone except the Storyteller secretly votes for which card belongs to the Storyteller (you cannot vote for your own).',
      'If SOME players guess right: Storyteller +3 and correct guessers +3. If ALL or NONE guess right: Storyteller 0 and others +2. Plus uncapped +1 per vote your decoy receives (even if nobody finds the Storyteller)!',
      'When the draw pile runs low, the discard pile reshuffles automatically. First player to 30 points (20 in Quick) wins!',
    ],
  },
  defaultOptions: {
    targetScore: 30,
  },
  optionFields: [
    {
      key: 'targetScore',
      label: 'Target Score',
      type: 'select',
      options: [
        { value: 30, label: '30 Points (Standard)' },
        { value: 20, label: '20 Points (Quick)' },
      ],
    },
  ],
  undoPolicy: 'until-hidden-reveal',

  setup(players: PlayerSeat[], options: DixitOptions, rng: SeededRNG): DixitState {
    let deck = rng.shuffle(DIXIT_DECK);
    const handSize = handSizeForCount(players.length);
    const playerStates: DixitPlayerState[] = players.map((p) => {
      const { drawn, rest } = drawFromDeck(deck, handSize);
      deck = rest;
      return {
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        color: p.color,
        hand: drawn,
        score: 0,
        lastDelta: 0,
        lastBreakdown: null,
        submittedIds: [],
        votedSlot: null,
      };
    });

    return {
      players: playerStates,
      storytellerIndex: 0,
      roundNumber: 1,
      targetScore: options.targetScore || 30,
      phase: 'STORYTELLER_CLUE',
      deck,
      discard: [],
      clue: null,
      pool: [],
      roundSummary: null,
    };
  },

  getActivePlayers(state: DixitState): string[] {
    if (state.phase === 'GAME_OVER') return [];
    const st = state.players[state.storytellerIndex]!;
    if (state.phase === 'STORYTELLER_CLUE' || state.phase === 'ROUND_REVEAL') {
      return [st.id];
    }
    if (state.phase === 'SUBMIT_DECOYS') {
      const needed = decoysForCount(state.players.length);
      return state.players
        .filter((p) => p.id !== st.id && p.submittedIds.length < needed)
        .map((p) => p.id);
    }
    if (state.phase === 'VOTE') {
      return state.players
        .filter((p) => p.id !== st.id && p.votedSlot === null)
        .map((p) => p.id);
    }
    return [];
  },

  validateAction(state: DixitState, playerId: string, action: DixitAction) {
    const player = state.players.find((p) => p.id === playerId);
    if (!player) return { ok: false, error: 'Player not found' };
    const st = state.players[state.storytellerIndex]!;

    if (state.phase === 'STORYTELLER_CLUE') {
      if (playerId !== st.id) return { ok: false, error: 'Only Storyteller acts now' };
      if (action.type !== 'SUBMIT_STORYTELLER_CLUE') return { ok: false, error: 'Submit clue & card' };
      if (!player.hand.some((c) => c.id === action.cardId)) {
        return { ok: false, error: 'Card not in hand' };
      }
      if (!action.clue || action.clue.trim().length === 0 || action.clue.trim().length > 120) {
        return { ok: false, error: 'Clue must be 1–120 characters' };
      }
      return { ok: true };
    }

    if (state.phase === 'SUBMIT_DECOYS') {
      if (playerId === st.id) return { ok: false, error: 'Storyteller already submitted' };
      if (action.type !== 'SUBMIT_DECOYS') return { ok: false, error: 'Submit decoy card(s)' };
      const needed = decoysForCount(state.players.length);
      if (player.submittedIds.length > 0) return { ok: false, error: 'Already submitted' };
      if (action.cardIds.length !== needed || new Set(action.cardIds).size !== needed) {
        return { ok: false, error: `Must select exactly ${needed} distinct card(s)` };
      }
      for (const cid of action.cardIds) {
        if (!player.hand.some((c) => c.id === cid)) return { ok: false, error: 'Card not in hand' };
      }
      return { ok: true };
    }

    if (state.phase === 'VOTE') {
      if (playerId === st.id) return { ok: false, error: 'Storyteller does not vote' };
      if (action.type !== 'SUBMIT_VOTE') return { ok: false, error: 'Must submit a vote' };
      if (player.votedSlot !== null) return { ok: false, error: 'Already voted' };
      const entry = state.pool[action.slotIndex];
      if (!entry) return { ok: false, error: 'Invalid card slot' };
      if (entry.ownerId === playerId) return { ok: false, error: 'Cannot vote for your own card' };
      return { ok: true };
    }

    if (state.phase === 'ROUND_REVEAL') {
      if (playerId !== st.id) return { ok: false, error: 'Storyteller advances to next round' };
      return action.type === 'NEXT_ROUND'
        ? { ok: true }
        : { ok: false, error: 'Advance to next round' };
    }

    return { ok: false, error: 'Game over' };
  },

  applyAction(state: DixitState, playerId: string, action: DixitAction, rng: SeededRNG) {
    if (action.type === 'SUBMIT_STORYTELLER_CLUE') {
      const player = state.players.find((p) => p.id === playerId)!;
      const players = state.players.map((p) =>
        p.id === playerId ? { ...p, submittedIds: [action.cardId] } : p,
      );
      return {
        state: {
          ...state,
          players,
          clue: action.clue.trim(),
          phase: 'SUBMIT_DECOYS',
        },
        summary: `${player.name} gave clue: "${action.clue.trim()}"`,
      };
    }

    if (action.type === 'SUBMIT_DECOYS') {
      const player = state.players.find((p) => p.id === playerId)!;
      let players = state.players.map((p) =>
        p.id === playerId ? { ...p, submittedIds: action.cardIds } : p,
      );
      const st = players[state.storytellerIndex]!;
      const needed = decoysForCount(players.length);
      const allReady = players.every(
        (p) => p.id === st.id || p.submittedIds.length === needed,
      );

      if (!allReady) {
        return {
          state: { ...state, players },
          summary: `${player.name} submitted decoy card(s)`,
        };
      }

      // Remove submitted cards from hands & build shuffled pool
      const rawPool: Array<{ card: DixitState['deck'][number]; ownerId: string }> = [];
      players = players.map((p) => {
        const subCards = p.submittedIds.map((id) => p.hand.find((c) => c.id === id)!);
        for (const c of subCards) rawPool.push({ card: c, ownerId: p.id });
        return {
          ...p,
          hand: p.hand.filter((c) => !p.submittedIds.includes(c.id)),
          submittedIds: [],
        };
      });

      const shuffled = rng.shuffle(rawPool);
      const pool: DixitPoolEntry[] = shuffled.map((item, idx) => ({
        slotIndex: idx,
        card: item.card,
        ownerId: item.ownerId,
        voterIds: [],
      }));

      return {
        state: { ...state, players, pool, phase: 'VOTE' },
        summary: `${player.name} submitted final decoy — cards revealed for voting!`,
        revealedHiddenInfo: true,
      };
    }

    if (action.type === 'SUBMIT_VOTE') {
      const player = state.players.find((p) => p.id === playerId)!;
      const st = state.players[state.storytellerIndex]!;
      const players = state.players.map((p) =>
        p.id === playerId ? { ...p, votedSlot: action.slotIndex } : p,
      );
      const pool = state.pool.map((e) =>
        e.slotIndex === action.slotIndex ? { ...e, voterIds: [...e.voterIds, playerId] } : e,
      );

      const allVoted = players.every((p) => p.id === st.id || p.votedSlot !== null);
      const nextState: DixitState = { ...state, players, pool };
      if (!allVoted) {
        return {
          state: nextState,
          summary: `${player.name} locked in a vote`,
        };
      }

      return {
        state: resolveVotes(nextState),
        summary: `${player.name} cast final vote — round scored!`,
        revealedHiddenInfo: true,
      };
    }

    // NEXT_ROUND
    let deck = state.deck;
    let discard = [...state.discard, ...state.pool.map((e) => e.card)];
    const targetHand = handSizeForCount(state.players.length);
    const players = state.players.map((p) => {
      const drawCount = Math.max(0, targetHand - p.hand.length);
      const refilled = drawWithReshuffle(deck, discard, drawCount, rng);
      deck = refilled.deck;
      discard = refilled.discard;
      return {
        ...p,
        hand: [...p.hand, ...refilled.drawn],
        submittedIds: [],
        votedSlot: null,
        lastDelta: 0,
        lastBreakdown: null,
      };
    });

    return {
      state: {
        ...state,
        players,
        deck,
        discard,
        storytellerIndex: nextIndex(state.storytellerIndex, players.length),
        roundNumber: state.roundNumber + 1,
        phase: 'STORYTELLER_CLUE',
        clue: null,
        pool: [],
        roundSummary: null,
      },
      summary: `Started Round ${state.roundNumber + 1}`,
      revealedHiddenInfo: true,
    };
  },

  maskState(state: DixitState, viewerId: string | null): DixitView {
    const st = state.players[state.storytellerIndex]!;
    const revealed = state.phase === 'ROUND_REVEAL' || state.phase === 'GAME_OVER';
    const needed = decoysForCount(state.players.length);
    const viewer = viewerId ? state.players.find((p) => p.id === viewerId) : null;

    return {
      players: state.players.map((p) => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        color: p.color,
        handCount: p.hand.length,
        hand: viewerId === p.id ? p.hand : null,
        score: p.score,
        lastDelta: p.lastDelta,
        lastBreakdown: p.lastBreakdown,
        hasSubmitted: p.id === st.id ? state.clue !== null : p.submittedIds.length >= needed,
        hasVoted: p.votedSlot !== null,
      })),
      storytellerId: st.id,
      roundNumber: state.roundNumber,
      targetScore: state.targetScore,
      phase: state.phase,
      decoysRequired: needed,
      deckCount: state.deck.length,
      clue: state.clue,
      mySubmittedIds: viewer ? viewer.submittedIds : [],
      myVotedSlot: viewer ? viewer.votedSlot : null,
      pool: state.pool.map((e) => ({
        slotIndex: e.slotIndex,
        card: e.card,
        isYours: viewerId !== null && e.ownerId === viewerId,
        ownerId: revealed ? e.ownerId : null,
        voterIds: revealed ? e.voterIds : [],
      })),
      activePlayerIds: dixitGame.getActivePlayers(state),
      roundSummary: state.roundSummary,
    };
  },

  isGameOver(state: DixitState): boolean {
    return state.phase === 'GAME_OVER';
  },

  getScores(state: DixitState): GameScore[] {
    return rankScores(
      state.players.map((p) => ({
        playerId: p.id,
        score: p.score,
        breakdown: {
          'Total Points': p.score,
        },
      })),
    );
  },

  botAction(
    state: DixitState,
    playerId: string,
    rng: SeededRNG,
    difficulty: BotDifficulty = 'tactical',
  ): DixitAction | null {
    const player = state.players.find((p) => p.id === playerId);
    if (!player) return null;

    const SKY_SYNONYMS: Record<string, readonly string[]> = {
      twilight: ['dusk', 'evening', 'shadow', 'purple', 'silent', 'silver', 'night', 'midnight'],
      aurora: ['glow', 'ribbon', 'mist', 'shimmer', 'north', 'air', 'clouds', 'sky'],
      solar: ['sun', 'warmth', 'gold', 'light', 'bright', 'amber', 'harvest', 'suns'],
      storm: ['dark', 'rain', 'thunder', 'wave', 'fragile', 'waters', 'wind', 'salt'],
      starfield: ['star', 'starlight', 'night', 'heavens', 'constellation', 'orion', 'midnight', 'cosmos'],
      dawn: ['morning', 'rise', 'horizon', 'hope', 'light', 'first', 'meadow', 'drift'],
    };

    const tokenize = (text: string): string[] =>
      text
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 3);

    const scoreDixitAffinity = (
      card: {
        motif: DixitMotif;
        sky: string;
        title: string;
        tags?: readonly string[];
        clues?: readonly string[];
      },
      clue: string,
    ): number => {
      const bank = card.clues?.length ? card.clues : POETIC_CLUES[card.motif];
      const clueTokens = new Set(tokenize(clue));
      if (clueTokens.size === 0) return 0;

      let score = 0;
      const motifTokens = tokenize(card.motif.replace(/_/g, ' '));
      for (const mt of motifTokens) {
        if (clueTokens.has(mt)) score += 18;
      }

      // Direct visual & emotional tag overlap (matches the actual painted illustration)
      if (card.tags?.length) {
        const tagSet = new Set(card.tags.flatMap((t) => tokenize(t)));
        for (const tok of clueTokens) {
          if (tagSet.has(tok)) score += 14;
        }
      }

      // Overlap with card's poetic clue descriptions (or motif fallback)
      const bankTokens = new Set(bank.flatMap((b) => tokenize(b)));
      for (const tok of clueTokens) {
        if (bankTokens.has(tok)) score += 8;
      }

      // Sky mood affinity
      const skyWords = SKY_SYNONYMS[card.sky] ?? [];
      for (const sw of skyWords) {
        if (clueTokens.has(sw)) score += 6;
      }

      // Title token overlap
      for (const tt of tokenize(card.title)) {
        if (clueTokens.has(tt)) score += 7;
      }

      return score;
    };

    if (state.phase === 'STORYTELLER_CLUE') {
      const card = rng.pick(player.hand);
      const bank = card.clues?.length ? card.clues : POETIC_CLUES[card.motif];
      return {
        type: 'SUBMIT_STORYTELLER_CLUE',
        cardId: card.id,
        clue: rng.pick(bank),
      };
    }

    if (state.phase === 'SUBMIT_DECOYS') {
      const needed = decoysForCount(state.players.length);
      const noiseScale = difficulty === 'chill' ? 14 : 6;
      const ranked = player.hand.map((c) => ({
        card: c,
        score: scoreDixitAffinity(c, state.clue ?? '') + rng.next() * noiseScale,
      }));
      ranked.sort((a, b) => b.score - a.score);
      const picked =
        difficulty === 'chill' && ranked.length > needed && rng.next() < 0.35
          ? rng.shuffle(ranked.slice(0, Math.min(ranked.length, needed + 2))).slice(0, needed).map((r) => r.card.id)
          : ranked.slice(0, needed).map((r) => r.card.id);
      return { type: 'SUBMIT_DECOYS', cardIds: picked };
    }

    if (state.phase === 'VOTE') {
      const noiseScale = difficulty === 'chill' ? 24 : 12;
      const candidates = state.pool
        .filter((e) => e.ownerId !== playerId)
        .map((e) => ({
          entry: e,
          score: scoreDixitAffinity(e.card, state.clue ?? '') + rng.next() * noiseScale,
        }));
      candidates.sort((a, b) => b.score - a.score);
      const pick =
        difficulty === 'chill' && candidates.length >= 2 && rng.next() < 0.35
          ? rng.pick(candidates.slice(0, Math.min(3, candidates.length)))
          : candidates[0]!;
      return { type: 'SUBMIT_VOTE', slotIndex: pick.entry.slotIndex };
    }

    if (state.phase === 'ROUND_REVEAL') {
      return { type: 'NEXT_ROUND' };
    }

    return null;
  },
};
