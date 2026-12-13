export type Biome = 'red' | 'green' | 'blue' | 'yellow';
export type WonderType = 'stone' | 'chimera' | 'thistle';

export interface WonderCount {
  stone: number;
  chimera: number;
  thistle: number;
}

export type QuestRule =
  | { type: 'none'; label: string }
  | { type: 'flat'; points: number; label: string }
  | { type: 'per_wonder'; wonder: WonderType; points: number; label: string }
  | { type: 'per_biome'; biome: Biome; points: number; label: string }
  | { type: 'per_biomes_any'; biomes: readonly Biome[]; points: number; label: string }
  | { type: 'per_night'; points: number; label: string }
  | { type: 'per_clue'; points: number; label: string }
  | { type: 'per_all_four_biomes'; points: number; label: string };

export interface RegionCard {
  id: string;
  duration: number; // 1..68
  biome: Biome;
  night: boolean;
  clue: boolean;
  wonders: WonderCount;
  prerequisites: Partial<WonderCount>;
  quest: QuestRule;
}

export interface SanctuaryCard {
  id: string;
  biome: Biome | null;
  night: boolean;
  clue: boolean;
  wonders: WonderCount;
  quest: QuestRule;
}

export interface ReverseScoreStep {
  slotIndex: number; // 7 down to 0
  regionId: string;
  duration: number;
  metPrerequisites: boolean;
  points: number;
  runningTotal: number;
}

export interface FarawayPlayerState {
  id: string;
  name: string;
  avatar: string;
  color: string;
  hand: RegionCard[];
  tableau: RegionCard[];
  sanctuaries: SanctuaryCard[];
  pendingPlay: RegionCard | null;
  sanctuaryChoices: SanctuaryCard[] | null;
  needsSanctuaryPick: boolean;
  needsDraftPick: boolean;
  reverseSteps: ReverseScoreStep[] | null;
  sanctuaryPoints: number;
  totalScore: number;
}

export interface FarawayOptions {
  quickMode: boolean; // false = 8 rounds, true = 6 rounds
}

export type FarawayPhase =
  | 'SELECT_REGION'
  | 'SANCTUARY_AND_DRAFT'
  | 'GAME_OVER';

export interface FarawayState {
  players: FarawayPlayerState[];
  roundNumber: number;
  totalRounds: number;
  phase: FarawayPhase;
  regionDeck: RegionCard[];
  sanctuaryDeck: SanctuaryCard[];
  centerMarket: RegionCard[];
  resolutionOrder: string[];
  resolutionCursor: number;
}

export type FarawayAction =
  | { type: 'PLAY_REGION'; cardId: string }
  | { type: 'PICK_SANCTUARY'; sanctuaryId: string }
  | { type: 'DRAFT_REGION'; cardId: string };

export interface FarawayView {
  players: Array<{
    id: string;
    name: string;
    avatar: string;
    color: string;
    handCount: number;
    hand: RegionCard[] | null;
    tableau: RegionCard[];
    sanctuaries: SanctuaryCard[];
    hasSelected: boolean;
    pendingPlayDuration: number | null; // hidden until all play
    sanctuaryChoices: SanctuaryCard[] | null; // only visible to active picker
    needsSanctuaryPick: boolean;
    needsDraftPick: boolean;
    reverseSteps: ReverseScoreStep[] | null;
    sanctuaryPoints: number;
    totalScore: number;
  }>;
  roundNumber: number;
  totalRounds: number;
  phase: FarawayPhase;
  regionDeckCount: number;
  sanctuaryDeckCount: number;
  centerMarket: RegionCard[];
  resolutionOrder: string[];
  activePlayerIds: string[];
}
