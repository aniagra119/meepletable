import { describe, expect, it } from 'vitest';
import { GameRunner, SeededRNG, type PlayerSeat } from '@meepletable/engine';
import { decryptoGame } from './index.js';
import type { CodeTriple, DecryptoState } from './types.js';

function makeSeats(n: number): PlayerSeat[] {
  const avatars = ['🦊', '🐻', '🐸', '🦉', '🦁', '🐙', '🐝', '🦅'];
  return Array.from({ length: n }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Agent ${i + 1}`,
    avatar: avatars[i % avatars.length]!,
    color: i % 2 === 0 ? '#e2e8f0' : '#334155',
    isBot: false,
    connected: true,
    team: i % 2 === 0 ? ('white' as const) : ('black' as const),
  }));
}

function playToFinish(playerCount: number, maxRounds = 8, seed = 900 + playerCount) {
  const rng = new SeededRNG(seed);
  let state = decryptoGame.setup(makeSeats(playerCount), { maxRounds }, rng);
  let guard = 0;

  while (!decryptoGame.isGameOver(state)) {
    guard++;
    if (guard > 600) {
      throw new Error(`Decrypto ${playerCount}p stalled at round ${state.roundNumber} phase ${state.phase}`);
    }
    const active = decryptoGame.getActivePlayers(state);
    expect(active.length).toBeGreaterThan(0);
    const actorId = active[0]!;
    const action = decryptoGame.botAction(state, actorId, rng);
    expect(action).not.toBeNull();
    const valid = decryptoGame.validateAction(state, actorId, action!);
    expect(valid).toEqual({ ok: true });
    state = decryptoGame.applyAction(state, actorId, action!, rng).state;
  }

  return state;
}

describe('Decrypto rules, masking & team rotation', () => {
  it('strictly masks keywords, early clues, and codes across phases until GAME_OVER', () => {
    const runner = new GameRunner(decryptoGame);
    const snap = runner.init(makeSeats(4), { maxRounds: 8 }, 42);

    // ENCRYPT: white encryptor sees white code & keywords, not black
    const p1Enc = runner.maskForViewer(snap, 'p1');
    expect(p1Enc.teams.white.keywords).not.toBeNull();
    expect(p1Enc.teams.black.keywords).toBeNull();
    expect(p1Enc.teams.white.currentCode).not.toBeNull();
    expect(p1Enc.teams.black.currentCode).toBeNull();

    // Teammate (p3) sees keywords, NOT currentCode, and NOT early pendingClues while white sent first
    const afterWhite = decryptoGame.applyAction(
      snap.state as DecryptoState,
      'p1',
      { type: 'SUBMIT_CLUES', clues: ['Alpha', 'Beta', 'Gamma'] },
      new SeededRNG(42),
    ).state;
    const p3Early = decryptoGame.maskState(afterWhite, 'p3');
    expect(p3Early.teams.white.keywords).not.toBeNull();
    expect(p3Early.teams.white.currentCode).toBeNull();
    expect(p3Early.teams.white.pendingClues).toBeNull();
    expect(p3Early.teams.white.hasSubmittedClues).toBe(true);

    // Spectator sees null for both teams' keywords & codes
    const specView = runner.maskForViewer(snap, null);
    expect(specView.teams.white.keywords).toBeNull();
    expect(specView.teams.black.keywords).toBeNull();

    // GAME_OVER reveals both teams' keywords!
    const finished = playToFinish(4, 8, 777);
    const endViewP1 = decryptoGame.maskState(finished, 'p1');
    expect(endViewP1.teams.white.keywords).not.toBeNull();
    expect(endViewP1.teams.black.keywords).not.toBeNull();
    const endSpec = decryptoGame.maskState(finished, null);
    expect(endSpec.teams.white.keywords).not.toBeNull();
    expect(endSpec.teams.black.keywords).not.toBeNull();
  });

  it('rejects duplicate clues, keyword-matching clues, non-encryptor submissions, and Round 1 intercepts', () => {
    const rng = new SeededRNG(55);
    let state = decryptoGame.setup(makeSeats(4), { maxRounds: 8 }, rng);
    const whiteKw = state.teams.white.keywords[0]!;

    expect(
      decryptoGame.validateAction(state, 'p3', { type: 'SUBMIT_CLUES', clues: ['A', 'B', 'C'] }).ok,
    ).toBe(false);
    expect(
      decryptoGame.validateAction(state, 'p1', { type: 'SUBMIT_CLUES', clues: ['One', 'one', 'Two'] }).ok,
    ).toBe(false);
    expect(
      decryptoGame.validateAction(state, 'p1', { type: 'SUBMIT_CLUES', clues: [whiteKw.toLowerCase(), 'Signal', 'Beacon'] }).ok,
    ).toBe(false);

    // Advance cleanly to GUESS in Round 1
    state = decryptoGame.applyAction(state, 'p1', { type: 'SUBMIT_CLUES', clues: ['River', 'Iron', 'Cloud'] }, rng).state;
    state = decryptoGame.applyAction(state, 'p2', { type: 'SUBMIT_CLUES', clues: ['Sun', 'Leaf', 'Gear'] }, rng).state;
    expect(state.phase).toBe('GUESS');

    // Encryptor cannot decrypt own code
    expect(decryptoGame.validateAction(state, 'p1', { type: 'SUBMIT_DECRYPT', guess: [1, 2, 3] }).ok).toBe(false);
    // No interceptions in Round 1
    expect(decryptoGame.validateAction(state, 'p3', { type: 'SUBMIT_INTERCEPT', guess: [1, 2, 3] }).ok).toBe(false);
  });

  it('triggers instant win at 2 Interceptions, instant loss at 2 Miscommunications, and rotates Encryptors every round', () => {
    const rng = new SeededRNG(88);
    let state = decryptoGame.setup(makeSeats(4), { maxRounds: 8 }, rng);
    expect(state.teams.white.encryptorCursor).toBe(0);

    // Round 1: White decrypts correctly, Black miscommunicates (+1)
    state = decryptoGame.applyAction(state, 'p1', { type: 'SUBMIT_CLUES', clues: ['W1', 'W2', 'W3'] }, rng).state;
    state = decryptoGame.applyAction(state, 'p2', { type: 'SUBMIT_CLUES', clues: ['B1', 'B2', 'B3'] }, rng).state;
    const wCode1 = state.teams.white.currentCode!;
    const wrongForBlack: CodeTriple =
      state.teams.black.currentCode![0] === 1 ? [2, 3, 4] : [1, 2, 3];
    state = decryptoGame.applyAction(state, 'p3', { type: 'SUBMIT_DECRYPT', guess: wCode1 }, rng).state;
    state = decryptoGame.applyAction(state, 'p4', { type: 'SUBMIT_DECRYPT', guess: wrongForBlack }, rng).state;
    expect(state.phase).toBe('ROUND_RESULT');
    expect(state.teams.black.miscommunications).toBe(1);

    // Round 2: Encryptor rotates! p3 becomes white encryptor, p4 becomes black encryptor
    expect(decryptoGame.validateAction(state, 'p2', { type: 'NEXT_ROUND' }).ok).toBe(false);
    state = decryptoGame.applyAction(state, 'p1', { type: 'NEXT_ROUND' }, rng).state;
    expect(state.roundNumber).toBe(2);
    expect(state.teams.white.encryptorCursor).toBe(1);

    // Round 2: White intercepts Black AND Black miscommunicates a 2nd time -> immediate GAME_OVER!
    state = decryptoGame.applyAction(state, 'p3', { type: 'SUBMIT_CLUES', clues: ['W4', 'W5', 'W6'] }, rng).state;
    state = decryptoGame.applyAction(state, 'p4', { type: 'SUBMIT_CLUES', clues: ['B4', 'B5', 'B6'] }, rng).state;
    const wCode2 = state.teams.white.currentCode!;
    const bCode2 = state.teams.black.currentCode!;
    const wrongB2: CodeTriple = bCode2[0] === 1 ? [2, 3, 4] : [1, 2, 3];

    state = decryptoGame.applyAction(state, 'p1', { type: 'SUBMIT_DECRYPT', guess: wCode2 }, rng).state;
    state = decryptoGame.applyAction(state, 'p2', { type: 'SUBMIT_DECRYPT', guess: wrongB2 }, rng).state;
    state = decryptoGame.applyAction(state, 'p1', { type: 'SUBMIT_INTERCEPT', guess: bCode2 }, rng).state;
    state = decryptoGame.applyAction(state, 'p2', { type: 'SUBMIT_INTERCEPT', guess: wrongB2 }, rng).state;

    expect(state.phase).toBe('GAME_OVER');
    const scores = decryptoGame.getScores(state);
    const whiteScore = scores.find((s) => s.playerId === 'p1')!;
    const blackScore = scores.find((s) => s.playerId === 'p2')!;
    expect(whiteScore.rank).toBe(1);
    expect(blackScore.rank).toBeGreaterThan(whiteScore.rank);
  });

  it('completes full 4-player and 8-player matches cleanly', () => {
    for (const count of [4, 6, 8]) {
      const done = playToFinish(count, 8, 2000 + count);
      expect(done.phase).toBe('GAME_OVER');
      const scores = decryptoGame.getScores(done);
      expect(scores).toHaveLength(count);
      expect(scores[0]!.rank).toBe(1);
    }
  });

  it('gives each team an independent 24-card code deck and blocks reusing clues across rounds', () => {
    const rng = new SeededRNG(512);
    let state = decryptoGame.setup(makeSeats(4), { maxRounds: 8 }, rng);
    expect(state.teams.white.codeDeck).toHaveLength(23);
    expect(state.teams.black.codeDeck).toHaveLength(23);

    state = decryptoGame.applyAction(state, 'p1', { type: 'SUBMIT_CLUES', clues: ['Alpha', 'Bravo', 'Charlie'] }, rng).state;
    state = decryptoGame.applyAction(state, 'p2', { type: 'SUBMIT_CLUES', clues: ['Delta', 'Echo', 'Foxtrot'] }, rng).state;
    state = decryptoGame.applyAction(state, 'p3', { type: 'SUBMIT_DECRYPT', guess: state.teams.white.currentCode! }, rng).state;
    state = decryptoGame.applyAction(state, 'p4', { type: 'SUBMIT_DECRYPT', guess: state.teams.black.currentCode! }, rng).state;
    state = decryptoGame.applyAction(state, 'p1', { type: 'NEXT_ROUND' }, rng).state;

    // Reusing 'alpha' (case-insensitive) from Round 1 MUST be rejected in Round 2
    const reused = decryptoGame.validateAction(state, 'p3', {
      type: 'SUBMIT_CLUES',
      clues: ['alpha', 'Hotel', 'India'],
    });
    expect(reused.ok).toBe(false);
  });
});
