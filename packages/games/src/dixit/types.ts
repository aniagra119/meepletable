export type DixitSky = 'twilight' | 'aurora' | 'solar' | 'storm' | 'starfield' | 'dawn';
export type DixitMotif =
  | 'floating_island'
  | 'clockwork_owl'
  | 'paper_boat'
  | 'stairway_moon'
  | 'lantern_tree'
  | 'whale_clouds'
  | 'mirror_door'
  | 'hourglass_city'
  | 'violin_forest'
  | 'key_constellation'
  | 'balloon_crown'
  | 'crystal_lighthouse';

export interface DixitCard {
  id: string;
  num: number; // 1..84
  title: string;
  sky: DixitSky;
  motif: DixitMotif;
  palette: [string, string, string];
  accent: string;
  seed: number;
  tags?: readonly string[];
  clues?: readonly string[];
}

export interface DixitPoolEntry {
  slotIndex: number;
  card: DixitCard;
  ownerId: string;
  voterIds: string[];
}

export interface DixitRoundBreakdown {
  base: number;
  decoyBonus: number;
  reason: string;
}

export interface DixitPlayerState {
  id: string;
  name: string;
  avatar: string;
  color: string;
  hand: DixitCard[];
  score: number;
  lastDelta: number;
  lastBreakdown: DixitRoundBreakdown | null;
  submittedIds: string[];
  votedSlot: number | null;
}

export interface DixitOptions {
  targetScore: number; // 30 (standard) or 20 (quick)
}

export type DixitPhase =
  | 'STORYTELLER_CLUE'
  | 'SUBMIT_DECOYS'
  | 'VOTE'
  | 'ROUND_REVEAL'
  | 'GAME_OVER';

export interface DixitState {
  players: DixitPlayerState[];
  storytellerIndex: number;
  roundNumber: number;
  targetScore: number;
  phase: DixitPhase;
  deck: DixitCard[];
  discard: DixitCard[];
  clue: string | null;
  pool: DixitPoolEntry[];
  roundSummary: string | null;
}

export type DixitAction =
  | { type: 'SUBMIT_STORYTELLER_CLUE'; cardId: string; clue: string }
  | { type: 'SUBMIT_DECOYS'; cardIds: string[] }
  | { type: 'SUBMIT_VOTE'; slotIndex: number }
  | { type: 'NEXT_ROUND' };

export interface DixitView {
  players: Array<{
    id: string;
    name: string;
    avatar: string;
    color: string;
    handCount: number;
    hand: DixitCard[] | null;
    score: number;
    lastDelta: number;
    lastBreakdown: DixitRoundBreakdown | null;
    hasSubmitted: boolean;
    hasVoted: boolean;
  }>;
  storytellerId: string;
  roundNumber: number;
  targetScore: number;
  phase: DixitPhase;
  decoysRequired: number;
  deckCount: number;
  clue: string | null;
  mySubmittedIds: string[];
  myVotedSlot: number | null;
  pool: Array<{
    slotIndex: number;
    card: DixitCard;
    isYours: boolean;
    ownerId: string | null; // null until ROUND_REVEAL / GAME_OVER
    voterIds: string[]; // empty until ROUND_REVEAL / GAME_OVER
  }>;
  activePlayerIds: string[];
  roundSummary: string | null;
}
