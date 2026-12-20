export type ExhibitionId =
  | 'portraits'
  | 'landscapes'
  | 'still_life'
  | 'sculptures'
  | 'mythology';

export interface ArtCard {
  id: string;
  exhibition: ExhibitionId;
  value: 1 | -1;
  title: string;
  artist?: string;
  year?: string;
  artSlug?: string;
  /** @deprecated Legacy field kept for backwards compatibility with serialized rooms. */
  artUrl?: string;
  focal?: 'top' | 'center';
}

export type BetSlotId = 'le1' | 'le2' | 'le3' | 'le4' | 'ge5' | 'ge6' | 'ge7' | 'ge8';

export interface BetSlotDef {
  id: BetSlotId;
  label: string;
  points: number;
  matches: (netCount: number) => boolean;
}

export interface PlacedBet {
  playerId: string;
  exhibition: ExhibitionId;
  slotId: BetSlotId;
  isHighRisk: boolean;
  tokenCount?: 1 | 2;
  multiplier?: 1 | 2 | 3;
}

export interface ClassicArtMoveRecord {
  id: number;
  seasonNumber: number;
  playerId: string;
  playerName: string;
  playerAvatar: string;
  playerColor: string;
  kind: 'PLACE_HIGH_RISK' | 'SKIP_HIGH_RISK' | 'PLAY_TURN' | 'FINAL_REVEAL' | 'NEXT_SEASON';
  cardsPlayed: Array<{ id: string; exhibition: ExhibitionId; value: 1 | -1; title: string }>;
  houseCardsPlayed?: Array<{ id: string; exhibition: ExhibitionId; value: 1 | -1; title: string }>;
  betPlaced: {
    exhibition: ExhibitionId;
    slotId: BetSlotId;
    isHighRisk: boolean;
    tokenCount?: 1 | 2;
    multiplier?: 1 | 2 | 3;
  } | null;
  discardedHidden?: boolean;
}

export interface ClassicArtPlayerState {
  id: string;
  name: string;
  avatar: string;
  color: string;
  hand: ArtCard[];
  tokensRemaining: number;
  highRiskAvailable: boolean;
  hasResolvedHighRisk: boolean;
  usedDoubleDownThisSeason?: boolean;
  pendingFinalPlay?: { cardIds: string[]; discardCardId: string } | null;
  categoryPrestige?: Record<ExhibitionId, number>;
  lastSeasonCategoryDeltas?: Record<ExhibitionId, number>;
  rawPrestige?: number;
  /** @deprecated Legacy alias kept for older serialized rooms. */
  hasDoubleChip?: boolean;
  /** @deprecated Legacy alias kept for older serialized rooms. */
  doubleChipAvailable?: boolean;
  prestige: number;
  lastSeasonDelta: number;
}

export interface ClassicArtOptions {
  mode?: 'official' | 'quick';
  /** @deprecated Legacy option retained for compatibility with serialized rooms. */
  seasons?: number;
}

export type ClassicArtPhase =
  | 'HIGH_RISK_BET'
  | 'SEASON_PLAY'
  | 'FINAL_ROUND'
  | 'SEASON_SUMMARY'
  | 'GAME_OVER';

export interface ClassicArtState {
  players: ClassicArtPlayerState[];
  mode?: 'official' | 'quick';
  seasonNumber: number;
  totalSeasons: number;
  starterIndex: number;
  turnIndex: number;
  phase: ClassicArtPhase;
  gallery: Record<ExhibitionId, ArtCard[]>;
  houseDeck?: ArtCard[];
  bets: PlacedBet[];
  hiddenRemovedCount: number;
  lastSeasonTotals: Record<ExhibitionId, number> | null;
  moveSeq?: number;
  recentMoves?: ClassicArtMoveRecord[];
}

export type ClassicArtAction =
  | {
      type: 'PLACE_HIGH_RISK';
      exhibition: ExhibitionId;
      slotId: BetSlotId;
      useDoubleChip?: boolean;
    }
  | { type: 'SKIP_HIGH_RISK' }
  | {
      type: 'PLAY_TURN';
      cardIds: string[]; // 2 cards (on final 3-card round, remaining 1 card is discarded hidden)
      discardCardId?: string;
      bet?: { exhibition: ExhibitionId; slotId: BetSlotId; useDoubleChip?: boolean };
    }
  | { type: 'NEXT_SEASON' };

export interface ClassicArtView {
  players: Array<{
    id: string;
    name: string;
    avatar: string;
    color: string;
    handCount: number;
    hand: ArtCard[] | null;
    tokensRemaining: number;
    highRiskAvailable: boolean;
    hasResolvedHighRisk: boolean;
    hasDoubleChip: boolean;
    doubleChipAvailable: boolean;
    doubleDownAvailable: boolean;
    hasSubmittedFinal: boolean;
    categoryPrestige: Record<ExhibitionId, number>;
    lastSeasonCategoryDeltas: Record<ExhibitionId, number>;
    rawPrestige: number;
    prestige: number;
    lastSeasonDelta: number;
  }>;
  mode: 'official' | 'quick';
  seasonNumber: number;
  totalSeasons: number | null;
  categoriesQualifiedCount: number;
  houseDeckCount: number;
  turnIndex: number;
  currentPlayerId: string | null;
  activePlayerIds: string[];
  phase: ClassicArtPhase;
  gallery: Record<ExhibitionId, { positive: number; negative: number; net: number; cards: ArtCard[] }>;
  bets: PlacedBet[];
  hiddenRemovedCount: number;
  lastSeasonTotals: Record<ExhibitionId, number> | null;
  recentMoves: ClassicArtMoveRecord[];
}
