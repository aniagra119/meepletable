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
}

export type BetSlotId = 'le2' | 'eq3' | 'eq4' | 'eq5' | 'eq6' | 'eq7' | 'ge8';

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
  prestige: number;
  lastSeasonDelta: number;
}

export interface ClassicArtOptions {
  seasons: number; // 2, 3 (standard), or 4
}

export type ClassicArtPhase = 'HIGH_RISK_BET' | 'SEASON_PLAY' | 'SEASON_SUMMARY' | 'GAME_OVER';

export interface ClassicArtState {
  players: ClassicArtPlayerState[];
  seasonNumber: number;
  totalSeasons: number;
  starterIndex: number;
  turnIndex: number;
  phase: ClassicArtPhase;
  gallery: Record<ExhibitionId, ArtCard[]>;
  bets: PlacedBet[];
  hiddenRemovedCount: number;
  lastSeasonTotals: Record<ExhibitionId, number> | null;
}

export type ClassicArtAction =
  | {
      type: 'PLACE_HIGH_RISK';
      exhibition: ExhibitionId;
      slotId: BetSlotId;
    }
  | { type: 'SKIP_HIGH_RISK' }
  | {
      type: 'PLAY_TURN';
      cardIds: string[]; // 2 cards (or 1 if hand has 1)
      bet?: { exhibition: ExhibitionId; slotId: BetSlotId };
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
    prestige: number;
    lastSeasonDelta: number;
  }>;
  seasonNumber: number;
  totalSeasons: number;
  turnIndex: number;
  currentPlayerId: string | null;
  activePlayerIds: string[];
  phase: ClassicArtPhase;
  gallery: Record<ExhibitionId, { positive: number; negative: number; net: number; cards: ArtCard[] }>;
  bets: PlacedBet[];
  hiddenRemovedCount: number;
  lastSeasonTotals: Record<ExhibitionId, number> | null;
}
