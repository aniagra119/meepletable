export type TeamId = 'white' | 'black';
export type CodeTriple = [number, number, number]; // each 1..4, all distinct

export interface DecryptoRoundRecord {
  round: number;
  encryptorId: string;
  clues: [string, string, string];
  code: CodeTriple;
  decryptGuess: CodeTriple | null;
  decryptCorrect: boolean | null;
  interceptGuess: CodeTriple | null;
  interceptCorrect: boolean | null;
}

export interface DecryptoTeamState {
  id: TeamId;
  name: string;
  keywords: [string, string, string, string];
  encryptorCursor: number;
  playerIds: string[];
  interceptions: number;
  miscommunications: number;
  codeDeck?: CodeTriple[];
  currentCode: CodeTriple | null;
  pendingClues: [string, string, string] | null;
  pendingDecrypt: CodeTriple | null;
  pendingIntercept: CodeTriple | null; // guess AGAINST the other team
  history: DecryptoRoundRecord[];
}

export interface DecryptoPlayerState {
  id: string;
  name: string;
  avatar: string;
  color: string;
  team: TeamId;
}

export interface DecryptoOptions {
  maxRounds: number; // default 8
}

export type DecryptoPhase = 'ENCRYPT' | 'GUESS' | 'ROUND_RESULT' | 'GAME_OVER';

export interface DecryptoState {
  players: DecryptoPlayerState[];
  teams: Record<TeamId, DecryptoTeamState>;
  codeDeck?: CodeTriple[];
  roundNumber: number;
  maxRounds: number;
  phase: DecryptoPhase;
  roundSummaryText: string | null;
}

export type DecryptoAction =
  | { type: 'SUBMIT_CLUES'; clues: [string, string, string] }
  | { type: 'SUBMIT_DECRYPT'; guess: CodeTriple }
  | { type: 'SUBMIT_INTERCEPT'; guess: CodeTriple }
  | { type: 'NEXT_ROUND' };

export interface DecryptoTeamView {
  id: TeamId;
  name: string;
  keywords: [string, string, string, string] | null; // STRICTLY MASKED for opponent & spectators
  playerIds: string[];
  currentEncryptorId: string;
  interceptions: number;
  miscommunications: number;
  currentCode: CodeTriple | null; // ONLY visible to this team's current Encryptor during ENCRYPT/GUESS
  hasSubmittedClues: boolean;
  pendingClues: [string, string, string] | null; // visible in GUESS/ROUND_RESULT
  hasSubmittedDecrypt: boolean;
  pendingDecrypt: CodeTriple | null; // visible only to own team during GUESS
  hasSubmittedIntercept: boolean;
  pendingIntercept: CodeTriple | null; // visible only to own team during GUESS
  history: DecryptoRoundRecord[];
  /** 4 columns accumulating clues per keyword index 1..4 across revealed rounds */
  clueColumns: [string[], string[], string[], string[]];
}

export interface DecryptoView {
  players: DecryptoPlayerState[];
  viewerTeam: TeamId | null;
  teams: Record<TeamId, DecryptoTeamView>;
  roundNumber: number;
  maxRounds: number;
  phase: DecryptoPhase;
  activePlayerIds: string[];
  roundSummaryText: string | null;
}
