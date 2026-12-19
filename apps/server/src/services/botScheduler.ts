import {
  GameRegistry,
  GameRunner,
  type GameScore,
  type RunnerSnapshot,
  type SessionStanding,
} from '@meepletable/engine';
import type { Repository, RoomRecord } from '../db/repository.js';

export function mergeSessionStandings(
  existing: SessionStanding[] | undefined,
  players: RoomRecord['players'],
  scores: GameScore[],
): SessionStanding[] {
  const byId = new Map<string, SessionStanding>();
  for (const s of existing ?? []) {
    byId.set(s.playerId, { ...s });
  }
  for (const score of scores) {
    const seat = players.find((p) => p.id === score.playerId);
    const displayName = seat?.originalName ?? seat?.name ?? score.playerId;
    const cur = byId.get(score.playerId) ?? {
      playerId: score.playerId,
      name: displayName,
      avatar: seat?.avatar ?? '🎲',
      color: seat?.color ?? '#f59e0b',
      wins: 0,
      gamesPlayed: 0,
      totalScore: 0,
    };
    cur.name = displayName;
    cur.avatar = seat?.avatar ?? cur.avatar;
    cur.color = seat?.color ?? cur.color;
    cur.gamesPlayed += 1;
    if (score.rank === 1) cur.wins += 1;
    cur.totalScore += score.score;
    byId.set(score.playerId, cur);
  }
  return Array.from(byId.values()).sort(
    (a, b) => b.wins - a.wins || b.totalScore - a.totalScore,
  );
}

export interface BotSchedulerDeps {
  repo: Repository;
  registry: GameRegistry;
  botDelayMs: number;
  withLock: <T>(code: string, fn: () => Promise<T> | T) => Promise<T>;
  buildSnapshot: (room: RoomRecord) => RunnerSnapshot<unknown>;
  onRoomChanged?: (roomCode: string) => void;
  onGameFinished?: (room: RoomRecord, gameName: string, scores: GameScore[]) => void;
}

export class BotScheduler {
  private readonly timers = new Map<string, NodeJS.Timeout>();

  constructor(private readonly deps: BotSchedulerDeps) {}

  cancel(code: string): void {
    const key = code.toUpperCase();
    const existing = this.timers.get(key);
    if (existing) {
      clearTimeout(existing);
      this.timers.delete(key);
    }
  }

  clearAll(): void {
    for (const timer of this.timers.values()) {
      clearTimeout(timer);
    }
    this.timers.clear();
  }

  ensureScheduled(code: string): void {
    const normalized = code.toUpperCase();
    if (this.timers.has(normalized)) return;
    const room = this.deps.repo.getRoom(normalized);
    if (!room || room.status !== 'playing') return;
    const hasActiveBot = room.activePlayerIds.some(
      (id) => room.players.find((p) => p.id === id)?.isBot,
    );
    if (hasActiveBot) {
      this.scheduleOrRunSync(room.code);
    }
  }

  scheduleOrRunSync(code: string): void {
    const key = code.toUpperCase();
    this.cancel(key);

    if (this.deps.botDelayMs <= 0) {
      this.stepSync(key, 30);
      return;
    }

    const room = this.deps.repo.getRoom(key);
    if (!room || room.status !== 'playing') return;
    const hasActiveBot = room.activePlayerIds.some(
      (id) => room.players.find((p) => p.id === id)?.isBot,
    );
    if (!hasActiveBot) return;

    const delayMs =
      room.botDifficulty === 'chill'
        ? Math.max(this.deps.botDelayMs, 1100)
        : this.deps.botDelayMs;

    const timer = setTimeout(() => {
      this.timers.delete(key);
      void this.deps.withLock(key, () => {
        this.stepOneBotTurn(key);
      });
    }, delayMs);
    this.timers.set(key, timer);
  }

  private stepSync(code: string, maxSteps: number): void {
    for (let i = 0; i < maxSteps; i++) {
      const moved = this.stepOneBotTurn(code, false);
      if (!moved) break;
    }
  }

  private stepOneBotTurn(code: string, reschedule = true): boolean {
    const room = this.deps.repo.getRoom(code);
    if (!room || room.status !== 'playing' || room.state === null) return false;

    const botSeat = room.players.find(
      (p) => p.isBot && room.activePlayerIds.includes(p.id),
    );
    if (!botSeat) return false;

    const game = this.deps.registry.get(room.gameId);
    const runner = new GameRunner(game);
    const snap = this.deps.buildSnapshot(room);
    const action = runner.suggestBotAction(
      snap,
      botSeat.id,
      room.version,
      room.botDifficulty ?? 'tactical',
    );
    if (!action) return false;

    const res = runner.dispatch(snap, botSeat.id, action, false);
    if (!res.ok) return false;

    const prevVersion = room.version;
    const wasPlaying = room.status === 'playing';
    const nextActive = runner.getActivePlayers(res.snapshot);
    const finished = runner.isGameOver(res.snapshot);
    room.state = res.snapshot.state;
    room.rngState = res.snapshot.rngState;
    room.version = res.snapshot.version;
    room.undoStack = [];
    room.activePlayerIds = nextActive;
    room.status = finished ? 'finished' : 'playing';
    const scores = finished && wasPlaying ? runner.getScores(res.snapshot) : null;
    if (scores) {
      room.sessionStandings = mergeSessionStandings(room.sessionStandings, room.players, scores);
    }
    room.updatedAt = Date.now();

    this.deps.repo.saveRoom(room, { expectedVersion: prevVersion, appendLog: res.entry });
    if (scores) {
      this.deps.onGameFinished?.(room, game.meta.name, scores);
    }
    this.deps.onRoomChanged?.(room.code);
    if (reschedule) {
      this.scheduleOrRunSync(code);
    }
    return true;
  }
}
