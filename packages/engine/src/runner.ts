import { SeededRNG } from './rng.js';
import type {
  ActionLogEntry,
  BotDifficulty,
  GameDefinition,
  GameScore,
  PlayerSeat,
} from './types.js';

export interface UndoSnapshot<TState> {
  state: TState;
  rngState: number;
  version: number;
  logLength: number;
  actorId: string;
}

export interface RunnerSnapshot<TState> {
  state: TState;
  rngState: number;
  version: number;
  undoStack: Array<UndoSnapshot<TState>>;
  log: ActionLogEntry[];
}

export interface DispatchSuccess<TState> {
  ok: true;
  snapshot: RunnerSnapshot<TState>;
  entry: ActionLogEntry;
}

export interface DispatchFailure {
  ok: false;
  error: string;
}

/**
 * Stateless orchestrator around a GameDefinition that enforces active-player
 * turns, action validation, deterministic RNG updates, undo-stack discipline,
 * and action logging.
 */
export class GameRunner<
  TState = unknown,
  TAction = unknown,
  TView = unknown,
  TOptions = Record<string, unknown>,
> {
  constructor(private readonly game: GameDefinition<TState, TAction, TView, TOptions>) {}

  init(
    players: PlayerSeat[],
    options: Partial<TOptions> | undefined,
    seed: number,
  ): RunnerSnapshot<TState> {
    const mergedOptions = {
      ...this.game.defaultOptions,
      ...(options ?? {}),
    } as TOptions;
    const rng = new SeededRNG(seed);
    const state = this.game.setup(players, mergedOptions, rng);
    return {
      state,
      rngState: rng.state,
      version: 1,
      undoStack: [],
      log: [],
    };
  }

  getActivePlayers(snapshot: RunnerSnapshot<TState>): string[] {
    if (this.game.isGameOver(snapshot.state)) {
      return [];
    }
    return this.game.getActivePlayers(snapshot.state);
  }

  isGameOver(snapshot: RunnerSnapshot<TState>): boolean {
    return this.game.isGameOver(snapshot.state);
  }

  getScores(snapshot: RunnerSnapshot<TState>): GameScore[] {
    return this.game.getScores(snapshot.state);
  }

  maskForViewer(snapshot: RunnerSnapshot<TState>, viewerId: string | null): TView {
    return this.game.maskState(snapshot.state, viewerId);
  }

  dispatch(
    snapshot: RunnerSnapshot<TState>,
    playerId: string,
    action: TAction,
    allowUndo: boolean,
    timestamp = Date.now(),
  ): DispatchSuccess<TState> | DispatchFailure {
    if (this.game.isGameOver(snapshot.state)) {
      return { ok: false, error: 'Game is already over' };
    }

    const active = this.game.getActivePlayers(snapshot.state);
    if (!active.includes(playerId)) {
      return { ok: false, error: 'Not your turn' };
    }

    const validation = this.game.validateAction(snapshot.state, playerId, action);
    if (!validation.ok) {
      return { ok: false, error: validation.error };
    }

    const rng = new SeededRNG(snapshot.rngState);
    const prevSnapshot: UndoSnapshot<TState> = {
      state: snapshot.state,
      rngState: snapshot.rngState,
      version: snapshot.version,
      logLength: snapshot.log.length,
      actorId: playerId,
    };

    const result = this.game.applyAction(snapshot.state, playerId, action, rng);

    const entry: ActionLogEntry = {
      seq: snapshot.log.length + 1,
      playerId,
      summary: result.summary,
      timestamp,
    };

    let nextUndoStack: Array<UndoSnapshot<TState>> = [];
    if (allowUndo && this.game.undoPolicy !== 'never') {
      if (this.game.undoPolicy === 'until-hidden-reveal' && result.revealedHiddenInfo) {
        nextUndoStack = [];
      } else {
        nextUndoStack = [...snapshot.undoStack.slice(-19), prevSnapshot];
      }
    }

    return {
      ok: true,
      entry,
      snapshot: {
        state: result.state,
        rngState: rng.state,
        version: snapshot.version + 1,
        undoStack: nextUndoStack,
        log: [...snapshot.log, entry],
      },
    };
  }

  canUndo(snapshot: RunnerSnapshot<TState>, requesterId: string, allowUndo: boolean): boolean {
    if (!allowUndo || this.game.undoPolicy === 'never') {
      return false;
    }
    const last = snapshot.undoStack[snapshot.undoStack.length - 1];
    if (!last) {
      return false;
    }
    return !this.game.isGameOver(snapshot.state) && last.actorId === requesterId;
  }

  undo(
    snapshot: RunnerSnapshot<TState>,
    requesterId: string,
    allowUndo: boolean,
  ): { ok: true; snapshot: RunnerSnapshot<TState> } | { ok: false; error: string } {
    if (!allowUndo || this.game.undoPolicy === 'never') {
      return { ok: false, error: 'Undo is disabled for this table' };
    }
    const last = snapshot.undoStack[snapshot.undoStack.length - 1];
    if (!last) {
      return { ok: false, error: 'Nothing to undo (hidden info may have been revealed)' };
    }
    if (last.actorId !== requesterId) {
      return { ok: false, error: 'Only the player who made the last move can undo it' };
    }
    return {
      ok: true,
      snapshot: {
        state: last.state,
        rngState: last.rngState,
        version: snapshot.version + 1,
        undoStack: snapshot.undoStack.slice(0, -1),
        log: snapshot.log.slice(0, last.logLength),
      },
    };
  }

  suggestBotAction(
    snapshot: RunnerSnapshot<TState>,
    botId: string,
    seedOffset = 0,
    difficulty: BotDifficulty = 'tactical',
  ): TAction | null {
    if (this.game.isGameOver(snapshot.state)) {
      return null;
    }
    const active = this.game.getActivePlayers(snapshot.state);
    if (!active.includes(botId)) {
      return null;
    }
    const difficultyMask = difficulty === 'chill' ? 0x9e3779b9 : 0;
    const botRng = new SeededRNG(
      (snapshot.rngState ^ (seedOffset * 2654435761) ^ difficultyMask) >>> 0,
    );
    return this.game.botAction(snapshot.state, botId, botRng, difficulty);
  }
}
