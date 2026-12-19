import { GameRegistry, GameRunner, type RunnerSnapshot } from '@meepletable/engine';
import type { Repository, RoomRecord } from '../db/repository.js';

export interface BotSchedulerDeps {
  repo: Repository;
  registry: GameRegistry;
  botDelayMs: number;
  withLock: <T>(code: string, fn: () => Promise<T> | T) => Promise<T>;
  buildSnapshot: (room: RoomRecord) => RunnerSnapshot<unknown>;
  onRoomChanged?: (roomCode: string) => void;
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

    const timer = setTimeout(() => {
      this.timers.delete(key);
      void this.deps.withLock(key, () => {
        this.stepOneBotTurn(key);
      });
    }, this.deps.botDelayMs);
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
    const action = runner.suggestBotAction(snap, botSeat.id, room.version);
    if (!action) return false;

    const res = runner.dispatch(snap, botSeat.id, action, false);
    if (!res.ok) return false;

    const prevVersion = room.version;
    const nextActive = runner.getActivePlayers(res.snapshot);
    room.state = res.snapshot.state;
    room.rngState = res.snapshot.rngState;
    room.version = res.snapshot.version;
    room.undoStack = [];
    room.activePlayerIds = nextActive;
    room.status = runner.isGameOver(res.snapshot) ? 'finished' : 'playing';
    room.updatedAt = Date.now();

    this.deps.repo.saveRoom(room, { expectedVersion: prevVersion, appendLog: res.entry });
    this.deps.onRoomChanged?.(room.code);
    if (reschedule) {
      this.scheduleOrRunSync(code);
    }
    return true;
  }
}
