import { describe, expect, it } from 'vitest';
import {
  drawWithReshuffle,
  findPlayer,
  GameRegistry,
  GameRunner,
  pendingPlayers,
  SeededRNG,
  type GameDefinition,
  type PlayerSeat,
} from './index.js';

interface CounterState {
  players: PlayerSeat[];
  turn: number;
  count: number;
}

type CounterAction = { type: 'INC'; amount: number } | { type: 'PEEK' };

const dummyGame: GameDefinition<CounterState, CounterAction, { count: number; secret?: string }> = {
  meta: {
    id: 'dummy',
    name: 'Dummy',
    tagline: 'Test game',
    minPlayers: 2,
    maxPlayers: 4,
    estimatedMinutes: 5,
    complexity: 'Light',
    categories: ['Test'],
    supportsAsync: true,
    supportsTeams: false,
    accentColor: '#10b981',
    rulesSummary: ['Increment to 5'],
  },
  defaultOptions: {},
  optionFields: [],
  undoPolicy: 'until-hidden-reveal',
  setup(players) {
    return { players, turn: 0, count: 0 };
  },
  getActivePlayers(state) {
    return [state.players[state.turn % state.players.length]!.id];
  },
  validateAction(_state, _playerId, action) {
    if (action.type === 'INC' && (action.amount < 1 || action.amount > 3)) {
      return { ok: false, error: 'Amount must be 1..3' };
    }
    return { ok: true };
  },
  applyAction(state, _playerId, action, rng) {
    if (action.type === 'PEEK') {
      const roll = rng.nextInt(100);
      return {
        state: { ...state, turn: state.turn + 1, count: state.count + (roll >= 0 ? 0 : 0) },
        summary: 'Peeked secret',
        revealedHiddenInfo: true,
      };
    }
    return {
      state: { ...state, turn: state.turn + 1, count: state.count + action.amount },
      summary: `Added ${action.amount}`,
    };
  },
  maskState(state, viewerId) {
    return viewerId === 'p1' ? { count: state.count, secret: 'only-p1' } : { count: state.count };
  },
  isGameOver(state) {
    return state.count >= 5;
  },
  getScores(state) {
    return state.players.map((p, idx) => ({
      playerId: p.id,
      score: idx === 0 ? state.count : 0,
      rank: idx === 0 ? 1 : 2,
    }));
  },
  botAction() {
    return { type: 'INC', amount: 1 };
  },
};

const seats: PlayerSeat[] = [
  { id: 'p1', name: 'Alice', avatar: '🦊', color: '#f97316', isBot: false, connected: true },
  { id: 'p2', name: 'Bob', avatar: '🦉', color: '#3b82f6', isBot: false, connected: true },
];

describe('SeededRNG', () => {
  it('is deterministic across identical seeds and clones', () => {
    const a = new SeededRNG(42);
    const b = new SeededRNG(42);
    const seqA = [a.next(), a.nextInt(10), a.range(3, 8)];
    const seqB = [b.next(), b.nextInt(10), b.range(3, 8)];
    expect(seqA).toEqual(seqB);

    const clone = a.clone();
    expect(a.shuffle([1, 2, 3, 4, 5])).toEqual(clone.shuffle([1, 2, 3, 4, 5]));
  });
});

describe('GameRunner & GameRegistry', () => {
  it('enforces turns, validation, masking, and undo clearing on hidden reveal', () => {
    const reg = new GameRegistry().register(dummyGame);
    expect(reg.has('dummy')).toBe(true);
    expect(reg.listMeta()).toHaveLength(1);

    const runner = new GameRunner(reg.get('dummy'));
    let snap = runner.init(seats, {}, 123);

    // Wrong player rejected
    const badTurn = runner.dispatch(snap, 'p2', { type: 'INC', amount: 1 }, true);
    expect(badTurn.ok).toBe(false);

    // Invalid action rejected
    const badVal = runner.dispatch(snap, 'p1', { type: 'INC', amount: 99 }, true);
    expect(badVal.ok).toBe(false);

    // Valid move + undo works
    const m1 = runner.dispatch(snap, 'p1', { type: 'INC', amount: 2 }, true);
    expect(m1.ok).toBe(true);
    if (!m1.ok) return;
    snap = m1.snapshot;
    expect(runner.maskForViewer(snap, 'p1')).toEqual({ count: 2, secret: 'only-p1' });
    expect(runner.maskForViewer(snap, 'p2')).toEqual({ count: 2 });

    const undone = runner.undo(snap, 'p1', true);
    expect(undone.ok).toBe(true);
    if (!undone.ok) return;
    expect(undone.snapshot.state.count).toBe(0);

    // Hidden reveal clears undo stack
    const m2 = runner.dispatch(snap, 'p2', { type: 'PEEK' }, true);
    expect(m2.ok).toBe(true);
    if (!m2.ok) return;
    expect(m2.snapshot.undoStack).toHaveLength(0);
    const cannotUndo = runner.undo(m2.snapshot, 'p2', true);
    expect(cannotUndo.ok).toBe(false);
  });
});

describe('Engine primitives', () => {
  it('draws with deterministic discard reshuffle', () => {
    const rngA = new SeededRNG(99);
    const rngB = new SeededRNG(99);
    const rA = drawWithReshuffle([1], [2, 3, 4], 3, rngA);
    const rB = drawWithReshuffle([1], [2, 3, 4], 3, rngB);
    expect(rA).toEqual(rB);
    expect(rA.reshuffled).toBe(true);
    expect(rA.drawn[0]).toBe(1);
    expect(rA.drawn).toHaveLength(3);
    expect(rA.deck).toHaveLength(1);
    expect(rA.discard).toHaveLength(0);

    const exhausted = drawWithReshuffle([10], [], 3, rngA);
    expect(exhausted.drawn).toEqual([10]);
    expect(exhausted.reshuffled).toBe(false);
  });

  it('finds players and computes pending simultaneous submissions', () => {
    expect(findPlayer(seats, 'p2')?.name).toBe('Bob');
    expect(findPlayer(seats, 'missing')).toBeUndefined();
    expect(pendingPlayers(seats, ['p1'])).toEqual(['p2']);
    expect(pendingPlayers(seats, new Set(['p1', 'p2']))).toEqual([]);
  });
});
