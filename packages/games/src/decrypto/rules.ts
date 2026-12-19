import {
  drawFromDeck,
  rankScores,
  type BotDifficulty,
  type GameDefinition,
  type GameScore,
  type PlayerSeat,
  type SeededRNG,
} from '@meepletable/engine';
import { DECRYPTO_WORDS, generateAll24Codes } from './data.js';
import { getCluesForWord, scoreClueAgainstHistory, scoreClueForKeyword } from './clues.js';
import type {
  CodeTriple,
  DecryptoAction,
  DecryptoOptions,
  DecryptoPlayerState,
  DecryptoState,
  DecryptoTeamState,
  DecryptoTeamView,
  DecryptoView,
  TeamId,
} from './types.js';

function otherTeam(t: TeamId): TeamId {
  return t === 'white' ? 'black' : 'white';
}

function codesEqual(a: CodeTriple | null, b: CodeTriple | null): boolean {
  if (!a || !b) return false;
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
}

function isValidCode(guess: CodeTriple): boolean {
  if (!Array.isArray(guess) || guess.length !== 3) return false;
  const set = new Set(guess);
  if (set.size !== 3) return false;
  return guess.every((n) => Number.isInteger(n) && n >= 1 && n <= 4);
}

function currentEncryptor(team: DecryptoTeamState): string {
  return team.playerIds[team.encryptorCursor % team.playerIds.length]!;
}

function drawCodeForTeam(
  deck: CodeTriple[] | undefined,
  rng: SeededRNG,
): { code: CodeTriple; rest: CodeTriple[] } {
  let pool = deck && deck.length > 0 ? deck : rng.shuffle(generateAll24Codes());
  const { drawn, rest } = drawFromDeck(pool, 1);
  return { code: drawn[0]!, rest };
}

function evaluateRound(state: DecryptoState): DecryptoState {
  const w = state.teams.white;
  const b = state.teams.black;

  const wDecryptOk = codesEqual(w.pendingDecrypt, w.currentCode);
  const bDecryptOk = codesEqual(b.pendingDecrypt, b.currentCode);

  const canIntercept = state.roundNumber >= 2;
  const wInterceptedBlack = canIntercept ? codesEqual(w.pendingIntercept, b.currentCode) : false;
  const bInterceptedWhite = canIntercept ? codesEqual(b.pendingIntercept, w.currentCode) : false;

  const nextW: DecryptoTeamState = {
    ...w,
    miscommunications: w.miscommunications + (wDecryptOk ? 0 : 1),
    interceptions: w.interceptions + (wInterceptedBlack ? 1 : 0),
    history: [
      ...w.history,
      {
        round: state.roundNumber,
        encryptorId: currentEncryptor(w),
        clues: w.pendingClues!,
        code: w.currentCode!,
        decryptGuess: w.pendingDecrypt,
        decryptCorrect: wDecryptOk,
        interceptGuess: canIntercept ? b.pendingIntercept : null,
        interceptCorrect: canIntercept ? bInterceptedWhite : null,
      },
    ],
  };

  const nextB: DecryptoTeamState = {
    ...b,
    miscommunications: b.miscommunications + (bDecryptOk ? 0 : 1),
    interceptions: b.interceptions + (bInterceptedWhite ? 1 : 0),
    history: [
      ...b.history,
      {
        round: state.roundNumber,
        encryptorId: currentEncryptor(b),
        clues: b.pendingClues!,
        code: b.currentCode!,
        decryptGuess: b.pendingDecrypt,
        decryptCorrect: bDecryptOk,
        interceptGuess: canIntercept ? w.pendingIntercept : null,
        interceptCorrect: canIntercept ? wInterceptedBlack : null,
      },
    ],
  };

  const endTriggered =
    nextW.interceptions >= 2 ||
    nextB.interceptions >= 2 ||
    nextW.miscommunications >= 2 ||
    nextB.miscommunications >= 2 ||
    state.roundNumber >= state.maxRounds;

  const summaryParts: string[] = [];
  if (!wDecryptOk) summaryParts.push('White Miscommunication!');
  if (!bDecryptOk) summaryParts.push('Black Miscommunication!');
  if (wInterceptedBlack) summaryParts.push('White Intercepted Black!');
  if (bInterceptedWhite) summaryParts.push('Black Intercepted White!');
  if (summaryParts.length === 0) summaryParts.push('Both teams decrypted cleanly');

  return {
    ...state,
    teams: { white: nextW, black: nextB },
    phase: endTriggered ? 'GAME_OVER' : 'ROUND_RESULT',
    roundSummaryText: summaryParts.join(' • '),
  };
}

function buildClueColumns(team: DecryptoTeamState): [string[], string[], string[], string[]] {
  const cols: [string[], string[], string[], string[]] = [[], [], [], []];
  for (const rec of team.history) {
    for (let i = 0; i < 3; i++) {
      const digit = rec.code[i]!;
      cols[digit - 1]!.push(rec.clues[i]!);
    }
  }
  return cols;
}

export const decryptoGame: GameDefinition<
  DecryptoState,
  DecryptoAction,
  DecryptoView,
  DecryptoOptions
> = {
  meta: {
    id: 'decrypto',
    name: 'Decrypto',
    tagline: 'Transmit secret 3-digit codes to teammates without letting rivals crack your keywords',
    minPlayers: 4,
    maxPlayers: 8,
    estimatedMinutes: 30,
    complexity: 'Medium',
    categories: ['Word', 'Deduction', 'Team'],
    supportsAsync: true,
    supportsTeams: true,
    accentColor: '#8b5cf6',
    rulesSummary: [
      'Each team shares 4 secret Keywords (#1–#4). Only your teammates can see your 4 words.',
      'Each round, your Encryptor draws a secret 3-digit code and writes 3 clues pointing to those keywords in order.',
      'Your teammates must Decrypt the code. Starting Round 2, the opposing team also tries to Intercept it using your clue history!',
      '2 Interceptions wins immediately. 2 Miscommunications (failing your own code) loses immediately.',
    ],
  },
  defaultOptions: {
    maxRounds: 8,
  },
  optionFields: [
    {
      key: 'maxRounds',
      label: 'Max Rounds',
      type: 'select',
      options: [
        { value: 8, label: '8 Rounds (Standard)' },
        { value: 6, label: '6 Rounds (Quick)' },
      ],
    },
  ],
  undoPolicy: 'until-hidden-reveal',

  setup(players: PlayerSeat[], options: DecryptoOptions, rng: SeededRNG): DecryptoState {
    const whiteCount = players.filter((p) => p.team === 'white').length;
    const blackCount = players.filter((p) => p.team === 'black').length;
    const useExistingTeams = whiteCount >= 2 && blackCount >= 2;

    const assigned: DecryptoPlayerState[] = players.map((p, idx) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      team: useExistingTeams ? p.team! : idx % 2 === 0 ? 'white' : 'black',
    }));

    const words = rng.shuffle(DECRYPTO_WORDS);
    const whiteWords: [string, string, string, string] = [
      words[0]!,
      words[1]!,
      words[2]!,
      words[3]!,
    ];
    const blackWords: [string, string, string, string] = [
      words[4]!,
      words[5]!,
      words[6]!,
      words[7]!,
    ];

    const whiteDeckInit = drawCodeForTeam(rng.shuffle(generateAll24Codes()), rng);
    const blackDeckInit = drawCodeForTeam(rng.shuffle(generateAll24Codes()), rng);

    const whiteIds = assigned.filter((p) => p.team === 'white').map((p) => p.id);
    const blackIds = assigned.filter((p) => p.team === 'black').map((p) => p.id);

    return {
      players: assigned,
      teams: {
        white: {
          id: 'white',
          name: 'White Team',
          keywords: whiteWords,
          encryptorCursor: 0,
          playerIds: whiteIds,
          interceptions: 0,
          miscommunications: 0,
          codeDeck: whiteDeckInit.rest,
          currentCode: whiteDeckInit.code,
          pendingClues: null,
          pendingDecrypt: null,
          pendingIntercept: null,
          history: [],
        },
        black: {
          id: 'black',
          name: 'Black Team',
          keywords: blackWords,
          encryptorCursor: 0,
          playerIds: blackIds,
          interceptions: 0,
          miscommunications: 0,
          codeDeck: blackDeckInit.rest,
          currentCode: blackDeckInit.code,
          pendingClues: null,
          pendingDecrypt: null,
          pendingIntercept: null,
          history: [],
        },
      },
      roundNumber: 1,
      maxRounds: options.maxRounds || 8,
      phase: 'ENCRYPT',
      roundSummaryText: null,
    };
  },

  getActivePlayers(state: DecryptoState): string[] {
    if (state.phase === 'GAME_OVER') return [];
    if (state.phase === 'ROUND_RESULT') {
      return [state.players[0]!.id];
    }
    if (state.phase === 'ENCRYPT') {
      const active: string[] = [];
      for (const tid of ['white', 'black'] as const) {
        const team = state.teams[tid];
        if (team.pendingClues === null) {
          active.push(currentEncryptor(team));
        }
      }
      return active;
    }

    // GUESS phase
    const active = new Set<string>();
    for (const tid of ['white', 'black'] as const) {
      const team = state.teams[tid];
      const encId = currentEncryptor(team);
      if (team.pendingDecrypt === null) {
        for (const pid of team.playerIds) {
          if (pid !== encId) active.add(pid);
        }
      }
      if (state.roundNumber >= 2 && team.pendingIntercept === null) {
        for (const pid of team.playerIds) {
          active.add(pid);
        }
      }
    }
    return Array.from(active);
  },

  validateAction(state: DecryptoState, playerId: string, action: DecryptoAction) {
    const player = state.players.find((p) => p.id === playerId);
    if (!player) return { ok: false, error: 'Player not in game' };

    if (state.phase === 'ROUND_RESULT') {
      if (playerId !== state.players[0]!.id) {
        return { ok: false, error: 'Only the Round Master advances to the next round' };
      }
      return action.type === 'NEXT_ROUND'
        ? { ok: true }
        : { ok: false, error: 'Advance to next round' };
    }

    const team = state.teams[player.team];
    const encId = currentEncryptor(team);

    if (state.phase === 'ENCRYPT') {
      if (action.type !== 'SUBMIT_CLUES') return { ok: false, error: 'Encryptors must submit clues' };
      if (encId !== playerId) return { ok: false, error: 'Only your team Encryptor submits clues' };
      if (team.pendingClues !== null) return { ok: false, error: 'Clues already submitted' };
      if (
        !Array.isArray(action.clues) ||
        action.clues.length !== 3 ||
        action.clues.some((c) => typeof c !== 'string' || c.trim().length === 0 || c.trim().length > 40)
      ) {
        return { ok: false, error: 'Provide 3 non-empty clues (max 40 chars each)' };
      }
      const normClues = action.clues.map((c) => c.trim().toUpperCase());
      if (new Set(normClues).size !== 3) {
        return { ok: false, error: 'All 3 clues in a round must be distinct' };
      }
      const kwSet = new Set(team.keywords.map((k) => k.toUpperCase()));
      if (normClues.some((c) => kwSet.has(c))) {
        return { ok: false, error: 'Clues cannot match one of your team\'s secret keywords' };
      }
      const priorClues = new Set(
        team.history.flatMap((rec) => rec.clues.map((c) => c.trim().toUpperCase())),
      );
      if (normClues.some((c) => priorClues.has(c))) {
        return { ok: false, error: 'Clues cannot be reused from previous rounds' };
      }
      return { ok: true };
    }

    if (state.phase === 'GUESS') {
      if (action.type === 'SUBMIT_DECRYPT') {
        if (playerId === encId) return { ok: false, error: 'Encryptor cannot guess own code' };
        if (team.pendingDecrypt !== null) return { ok: false, error: 'Decrypt guess already locked' };
        if (!isValidCode(action.guess)) return { ok: false, error: 'Guess must be 3 distinct digits 1..4' };
        return { ok: true };
      }
      if (action.type === 'SUBMIT_INTERCEPT') {
        if (state.roundNumber < 2) {
          return { ok: false, error: 'Interceptions begin in Round 2' };
        }
        if (team.pendingIntercept !== null) return { ok: false, error: 'Intercept guess already locked' };
        if (!isValidCode(action.guess)) return { ok: false, error: 'Guess must be 3 distinct digits 1..4' };
        return { ok: true };
      }
    }

    return { ok: false, error: 'Invalid action for current phase' };
  },

  applyAction(state: DecryptoState, playerId: string, action: DecryptoAction, rng: SeededRNG) {
    if (action.type === 'NEXT_ROUND') {
      const nextWhite = drawCodeForTeam(state.teams.white.codeDeck, rng);
      const nextBlack = drawCodeForTeam(state.teams.black.codeDeck, rng);
      return {
        state: {
          ...state,
          roundNumber: state.roundNumber + 1,
          phase: 'ENCRYPT',
          roundSummaryText: null,
          teams: {
            white: {
              ...state.teams.white,
              encryptorCursor: state.teams.white.encryptorCursor + 1,
              codeDeck: nextWhite.rest,
              currentCode: nextWhite.code,
              pendingClues: null,
              pendingDecrypt: null,
              pendingIntercept: null,
            },
            black: {
              ...state.teams.black,
              encryptorCursor: state.teams.black.encryptorCursor + 1,
              codeDeck: nextBlack.rest,
              currentCode: nextBlack.code,
              pendingClues: null,
              pendingDecrypt: null,
              pendingIntercept: null,
            },
          },
        },
        summary: `Started Round ${state.roundNumber + 1}`,
        revealedHiddenInfo: true,
      };
    }

    const player = state.players.find((p) => p.id === playerId)!;
    const tid = player.team;

    if (action.type === 'SUBMIT_CLUES') {
      const cleaned: [string, string, string] = [
        action.clues[0].trim(),
        action.clues[1].trim(),
        action.clues[2].trim(),
      ];
      const nextTeams = {
        ...state.teams,
        [tid]: { ...state.teams[tid], pendingClues: cleaned },
      };
      const bothEncrypted =
        nextTeams.white.pendingClues !== null && nextTeams.black.pendingClues !== null;
      return {
        state: {
          ...state,
          teams: nextTeams,
          phase: bothEncrypted ? 'GUESS' : 'ENCRYPT',
        },
        summary: bothEncrypted
          ? `${player.name} submitted final clues — both clue sets revealed!`
          : `${player.name} locked ${tid} team clues`,
        revealedHiddenInfo: bothEncrypted,
      };
    }

    let nextTeams = { ...state.teams };
    if (action.type === 'SUBMIT_DECRYPT') {
      nextTeams[tid] = { ...nextTeams[tid], pendingDecrypt: action.guess };
    } else if (action.type === 'SUBMIT_INTERCEPT') {
      nextTeams[tid] = { ...nextTeams[tid], pendingIntercept: action.guess };
    }

    const needIntercept = state.roundNumber >= 2;
    const ready =
      nextTeams.white.pendingDecrypt !== null &&
      nextTeams.black.pendingDecrypt !== null &&
      (!needIntercept ||
        (nextTeams.white.pendingIntercept !== null && nextTeams.black.pendingIntercept !== null));

    const updated: DecryptoState = { ...state, teams: nextTeams };
    if (ready) {
      return {
        state: evaluateRound(updated),
        summary: `${player.name} locked final guess — Round ${state.roundNumber} revealed!`,
        revealedHiddenInfo: true,
      };
    }

    return {
      state: updated,
      summary: `${player.name} submitted ${
        action.type === 'SUBMIT_DECRYPT' ? 'decrypt' : 'intercept'
      } guess`,
    };
  },

  maskState(state: DecryptoState, viewerId: string | null): DecryptoView {
    const viewer = viewerId ? state.players.find((p) => p.id === viewerId) : null;
    const viewerTeam = viewer ? viewer.team : null;
    const cluesVisible = state.phase !== 'ENCRYPT';

    const maskTeam = (tid: TeamId): DecryptoTeamView => {
      const t = state.teams[tid];
      const sameTeam = viewerTeam === tid;
      const encId = currentEncryptor(t);
      const isEncryptor = viewerId === encId;

      return {
        id: tid,
        name: t.name,
        keywords: sameTeam || state.phase === 'GAME_OVER' ? t.keywords : null,
        playerIds: t.playerIds,
        currentEncryptorId: encId,
        interceptions: t.interceptions,
        miscommunications: t.miscommunications,
        currentCode: isEncryptor && (state.phase === 'ENCRYPT' || state.phase === 'GUESS') ? t.currentCode : null,
        hasSubmittedClues: t.pendingClues !== null,
        pendingClues: cluesVisible ? t.pendingClues : isEncryptor ? t.pendingClues : null,
        hasSubmittedDecrypt: t.pendingDecrypt !== null,
        pendingDecrypt: sameTeam ? t.pendingDecrypt : null,
        hasSubmittedIntercept: t.pendingIntercept !== null,
        pendingIntercept: sameTeam ? t.pendingIntercept : null,
        history: t.history,
        clueColumns: buildClueColumns(t),
      };
    };

    return {
      players: state.players,
      viewerTeam,
      teams: {
        white: maskTeam('white'),
        black: maskTeam('black'),
      },
      roundNumber: state.roundNumber,
      maxRounds: state.maxRounds,
      phase: state.phase,
      activePlayerIds: decryptoGame.getActivePlayers(state),
      roundSummaryText: state.roundSummaryText,
    };
  },

  isGameOver(state: DecryptoState): boolean {
    return state.phase === 'GAME_OVER';
  },

  getScores(state: DecryptoState): GameScore[] {
    const scoreForTeam = (tid: TeamId) => {
      const own = state.teams[tid];
      const opp = state.teams[otherTeam(tid)];
      let pts = own.interceptions - own.miscommunications;
      if (own.interceptions >= 2 && opp.interceptions < 2) pts += 10;
      if (opp.miscommunications >= 2 && own.miscommunications < 2) pts += 10;
      return pts;
    };

    return rankScores(
      state.players.map((p) => {
        const t = state.teams[p.team];
        return {
          playerId: p.id,
          score: scoreForTeam(p.team),
          breakdown: {
            Interceptions: t.interceptions,
            Miscommunications: -t.miscommunications,
          },
        };
      }),
    );
  },

  botAction(
    state: DecryptoState,
    playerId: string,
    rng: SeededRNG,
    difficulty: BotDifficulty = 'tactical',
  ): DecryptoAction | null {
    const player = state.players.find((p) => p.id === playerId);
    if (!player) return null;
    if (state.phase === 'ROUND_RESULT') return { type: 'NEXT_ROUND' };

    const team = state.teams[player.team];
    const oppTeam = state.teams[player.team === 'white' ? 'black' : 'white'];
    const encId = currentEncryptor(team);

    const buildColumns = (t: typeof team): [string[], string[], string[], string[]] => {
      const cols: [string[], string[], string[], string[]] = [[], [], [], []];
      for (const rec of t.history) {
        rec.code.forEach((digit, pos) => {
          cols[digit - 1]!.push(rec.clues[pos]!);
        });
      }
      return cols;
    };

    if (state.phase === 'ENCRYPT' && encId === playerId && team.pendingClues === null) {
      const code = team.currentCode!;
      const usedSet = new Set(
        team.history.flatMap((h) => h.clues.map((c) => c.toLowerCase())),
      );
      const pickedClues: string[] = [];
      for (let pos = 0; pos < 3; pos++) {
        const kw = team.keywords[code[pos]! - 1]!;
        const bank = getCluesForWord(kw);
        const fresh = bank.filter(
          (c) => !usedSet.has(c.toLowerCase()) && !pickedClues.some((p) => p.toLowerCase() === c.toLowerCase()),
        );
        const pool = fresh.length > 0 ? fresh : bank;
        const clue = rng.pick(pool);
        usedSet.add(clue.toLowerCase());
        pickedClues.push(clue);
      }
      return { type: 'SUBMIT_CLUES', clues: pickedClues as [string, string, string] };
    }

    if (state.phase === 'GUESS') {
      const allCodes = generateAll24Codes();

      if (playerId !== encId && team.pendingDecrypt === null && team.pendingClues) {
        const ownCols = buildColumns(team);
        const scored = allCodes.map((guess) => {
          let score = 0;
          for (let pos = 0; pos < 3; pos++) {
            const digit = guess[pos]!;
            score += scoreClueForKeyword(
              team.pendingClues![pos]!,
              team.keywords[digit - 1]!,
              ownCols[digit - 1]!,
            );
          }
          return { guess, score: score + rng.next() * 0.25 };
        });
        scored.sort((a, b) => b.score - a.score);
        const pick =
          difficulty === 'chill' && scored.length >= 2 && rng.next() < 0.3
            ? rng.pick(scored.slice(0, 3)).guess
            : scored[0]!.guess;
        return { type: 'SUBMIT_DECRYPT', guess: pick };
      }

      if (state.roundNumber >= 2 && team.pendingIntercept === null && oppTeam.pendingClues) {
        // Strictly zero-cheat: uses ONLY opponent's revealed clue history, NEVER oppTeam.keywords!
        const oppCols = buildColumns(oppTeam);
        const scored = allCodes.map((guess) => {
          let score = 0;
          for (let pos = 0; pos < 3; pos++) {
            const digit = guess[pos]!;
            score += scoreClueAgainstHistory(oppTeam.pendingClues![pos]!, oppCols[digit - 1]!);
          }
          return { guess, score: score + rng.next() * 0.25 };
        });
        scored.sort((a, b) => b.score - a.score);
        const pick =
          difficulty === 'chill' && scored.length >= 2 && rng.next() < 0.35
            ? rng.pick(scored.slice(0, 4)).guess
            : scored[0]!.guess;
        return { type: 'SUBMIT_INTERCEPT', guess: pick };
      }
    }
    return null;
  },
};
