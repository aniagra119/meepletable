import type { RoomStatus } from '@meepletable/engine';

export interface PhaseBannerInfo {
  label: string;
  urgent?: boolean;
}

type PhaseResolverMap = Record<string, PhaseBannerInfo>;

const PHASE_LABELS: Record<string, PhaseResolverMap> = {
  'century-spice-road': {
    DISCARD_EXCESS: { label: 'Discard Excess Spices', urgent: true },
  },
  wingspan: {
    OPENING_DRAFT: { label: 'Opening Draft' },
  },
  decrypto: {
    ENCRYPT: { label: 'Write 3 Clues' },
    GUESS: { label: 'Submit Code Guess' },
    ROUND_RESULT: { label: 'Start Next Round' },
  },
  faraway: {
    SELECT_REGION: { label: 'Pick Region' },
    SANCTUARY_AND_DRAFT: { label: 'Sanctuary / Draft' },
  },
  'classic-art': {
    HIGH_RISK_BET: { label: 'Opening Wager' },
    SEASON_PLAY: { label: 'Play Artworks' },
    FINAL_ROUND: { label: 'Final Secret Play' },
    SEASON_SUMMARY: { label: 'Start Next Season' },
  },
  'skull-king': {
    BIDDING: { label: 'Lock Secret Bid' },
    TRICK_PLAY: { label: 'Play a Card' },
    ROUND_SUMMARY: { label: 'Deal Next Round' },
  },
  jungo: {
    RESOLVE_BEATEN: { label: 'Keep or Discard Beaten' },
    RESOLVE_DRAWN: { label: 'Resolve Drawn / JUNGO' },
    ROUND_END: { label: 'Deal Next Round' },
  },
  dixit: {
    STORYTELLER_CLUE: { label: 'Give Storyteller Clue' },
    SUBMIT_DECOYS: { label: 'Submit Decoy Card' },
    VOTE: { label: 'Cast Your Vote' },
    ROUND_REVEAL: { label: 'Start Next Round' },
  },
  splendor: {
    RETURN_TOKENS: { label: 'Return Excess Tokens', urgent: true },
    CHOOSE_NOBLE: { label: 'Choose Noble (+3 VP)', urgent: true },
  },
  'flip-7': {
    TURN: { label: 'Hit or Stay' },
    RESOLVE_ACTION: { label: 'Pick Action Target', urgent: true },
    ROUND_SUMMARY: { label: 'Deal Next Round' },
  },
  'flip-7-vengeance': {
    TURN: { label: 'Hit or Stay' },
    RESOLVE_MODIFIER: { label: 'Assign Red Penalty', urgent: true },
    RESOLVE_ACTION: { label: 'Resolve Vengeance Action', urgent: true },
    ROUND_SUMMARY: { label: 'Deal Next Round' },
  },
};

export interface GenericViewMeta {
  phase?: string;
  endTriggeredBy?: string | null;
  roundNumber?: number;
  totalRounds?: number;
  maxRounds?: number;
  seasonNumber?: number;
  totalSeasons?: number;
  pendingStep?: { kind?: string; sourceLabel?: string } | null;
}

export function resolveGamePhaseBanner(
  gameId: string,
  view: unknown,
  roomStatus: RoomStatus,
  actionPending: boolean,
): PhaseBannerInfo {
  if (roomStatus === 'finished') {
    return { label: 'Game Complete' };
  }
  const meta = view as GenericViewMeta | null;
  const phase = meta?.phase;
  if (phase) {
    const mapped = PHASE_LABELS[gameId]?.[phase];
    if (mapped) {
      return actionPending && !mapped.urgent ? { label: 'Sending…' } : mapped;
    }
  }
  if (meta?.pendingStep?.sourceLabel) {
    return { label: actionPending ? 'Sending…' : meta.pendingStep.sourceLabel };
  }
  return { label: actionPending ? 'Sending…' : 'Your Turn' };
}
