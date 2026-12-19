import { randomBytes, randomInt } from 'node:crypto';
import {
  BOT_AVATARS,
  GameRegistry,
  GameRunner,
  PLAYER_AVATARS,
  PLAYER_COLORS,
  type ActiveTableItem,
  type ChatMessage,
  type GuestProfile,
  type PlayerSeat,
  type RoomDetail,
  type RoomMode,
  type RoomSummary,
  type RunnerSnapshot,
} from '@meepletable/engine';
import type { Repository, RoomRecord } from '../db/repository.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../errors.js';
import { BotScheduler } from './botScheduler.js';
import { WebhookNotifier } from './webhookNotifier.js';

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export interface RoomManagerOptions {
  botDelayMs?: number;
  publicBaseUrl?: string;
}

export class RoomManager {
  private readonly locks = new Map<string, Promise<unknown>>();
  private readonly presenceChecker?: (roomCode: string, playerId: string) => boolean;
  private readonly onRoomChanged?: (roomCode: string) => void;
  private readonly bots: BotScheduler;
  private readonly webhooks: WebhookNotifier;

  constructor(
    private readonly repo: Repository,
    private readonly registry: GameRegistry,
    opts: RoomManagerOptions & {
      isPlayerConnected?: (roomCode: string, playerId: string) => boolean;
      onRoomChanged?: (roomCode: string) => void;
    } = {},
  ) {
    this.presenceChecker = opts.isPlayerConnected;
    this.onRoomChanged = opts.onRoomChanged;
    this.webhooks = new WebhookNotifier(registry, opts.publicBaseUrl ?? '');
    this.bots = new BotScheduler({
      repo,
      registry,
      botDelayMs: opts.botDelayMs ?? 260,
      withLock: (code, fn) => this.withLock(code, fn),
      buildSnapshot: (room) => this.buildSnapshot(room),
      onRoomChanged: opts.onRoomChanged,
    });
  }

  dispose(): void {
    this.bots.clearAll();
  }

  private withLock<T>(code: string, fn: () => Promise<T> | T): Promise<T> {
    const key = code.toUpperCase();
    const prev = this.locks.get(key) ?? Promise.resolve();
    const next = prev.then(() => fn());
    const tail = next
      .catch(() => undefined)
      .finally(() => {
        if (this.locks.get(key) === tail) {
          this.locks.delete(key);
        }
      });
    this.locks.set(key, tail);
    return next;
  }

  getActiveLockCount(): number {
    return this.locks.size;
  }

  private generateRoomCode(): string {
    for (let attempt = 0; attempt < 20; attempt++) {
      const bytes = randomBytes(6);
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += ROOM_CODE_CHARS[bytes[i]! % ROOM_CODE_CHARS.length];
      }
      if (!this.repo.getRoom(code)) return code;
    }
    throw new Error('Failed to generate unique room code');
  }

  private buildSnapshot(room: RoomRecord): RunnerSnapshot<unknown> {
    return {
      state: room.state,
      rngState: room.rngState ?? 1,
      version: room.version,
      undoStack: room.undoStack,
      log: this.repo.getLog(room.code, 200),
    };
  }

  private decoratePresence(room: RoomRecord): PlayerSeat[] {
    return room.players.map((p) => ({
      ...p,
      connected: p.isBot || (this.presenceChecker ? this.presenceChecker(room.code, p.id) : false),
    }));
  }

  private dedupeSeats(players: PlayerSeat[]): PlayerSeat[] {
    const deduped: PlayerSeat[] = [];
    for (const p of players) {
      const appearance = this.pickUniqueSeatAppearance(deduped, p.avatar, p.color, p.isBot);
      deduped.push({ ...p, avatar: appearance.avatar, color: appearance.color });
    }
    return deduped;
  }

  private pickUniqueSeatAppearance(
    players: PlayerSeat[],
    preferredAvatar: string,
    preferredColor: string,
    isBot: boolean,
    excludePlayerId?: string,
  ): { avatar: string; color: string } {
    const others = excludePlayerId ? players.filter((p) => p.id !== excludePlayerId) : players;
    const usedAvatars = new Set(others.map((p) => p.avatar));
    const usedColors = new Set(others.map((p) => p.color.toLowerCase()));

    const avatarPool: readonly string[] = isBot
      ? [...BOT_AVATARS, ...PLAYER_AVATARS]
      : [...PLAYER_AVATARS, ...BOT_AVATARS];

    const cleanAvatar = preferredAvatar.trim();
    let avatar = cleanAvatar && !usedAvatars.has(cleanAvatar) ? cleanAvatar : '';
    if (!avatar) {
      avatar = avatarPool.find((em) => !usedAvatars.has(em)) ?? '';
    }
    if (!avatar) {
      for (let i = 1; i < 1000; i++) {
        const candidate = `P${i}`;
        if (!usedAvatars.has(candidate)) {
          avatar = candidate;
          break;
        }
      }
    }

    const cleanColor = preferredColor.trim();
    let color =
      cleanColor && !usedColors.has(cleanColor.toLowerCase()) ? cleanColor : '';
    if (!color) {
      color =
        PLAYER_COLORS.find((c) => !usedColors.has(c.toLowerCase())) ?? PLAYER_COLORS[0]!;
    }

    return { avatar, color };
  }

  getAllowedChatChannels(room: RoomRecord, viewerId: string | null): string[] {
    const channels = ['public'];
    if (viewerId) {
      const seat = room.players.find((p) => p.id === viewerId);
      if (seat?.team) channels.push(`team:${seat.team}`);
    }
    return channels;
  }

  createBroadcastProjector(code: string): ((viewerId: string | null) => RoomDetail) | null {
    const room = this.repo.getRoom(code);
    if (!room) return null;
    const game = this.registry.get(room.gameId);
    const runner = new GameRunner(game);
    const seats = this.decoratePresence(room);

    const snap = room.state !== null ? this.buildSnapshot(room) : null;
    const scores = snap && runner.isGameOver(snap) ? runner.getScores(snap) : null;
    const log = snap ? snap.log.slice(-60) : [];
    const chatCache = new Map<string, ChatMessage[]>();

    return (viewerId: string | null): RoomDetail => {
      const channels = this.getAllowedChatChannels(room, viewerId);
      const cacheKey = channels.join(',');
      let chat = chatCache.get(cacheKey);
      if (!chat) {
        chat = this.repo.getChat(room.code, channels, 100);
        chatCache.set(cacheKey, chat);
      }

      const view = snap ? runner.maskForViewer(snap, viewerId) : null;
      const canUndo =
        snap && viewerId ? runner.canUndo(snap, viewerId, room.allowUndo) : false;

      return {
        code: room.code,
        game: game.meta,
        optionFields: game.optionFields,
        hostId: room.hostId,
        mode: room.mode,
        status: room.status,
        options: room.options,
        allowUndo: room.allowUndo,
        turnTimeoutHours: room.turnTimeoutHours,
        turnDeadlineAt: room.turnDeadlineAt,
        hasWebhook: Boolean(room.webhookUrl),
        players: seats,
        version: room.version,
        activePlayerIds: room.activePlayerIds,
        canUndo,
        view,
        scores,
        log,
        chat,
        updatedAt: room.updatedAt,
      };
    };
  }

  getRoomDetail(code: string, viewerId: string | null): RoomDetail | null {
    return this.createBroadcastProjector(code)?.(viewerId) ?? null;
  }

  getRoomPlayers(code: string): PlayerSeat[] | null {
    return this.repo.getRoom(code)?.players ?? null;
  }

  listPlayerTables(playerId: string): ActiveTableItem[] {
    const rooms = this.repo.listRoomsForPlayer(playerId);
    const items: ActiveTableItem[] = rooms.map((r) => {
      const game = this.registry.get(r.gameId);
      const isYourTurn =
        r.status === 'playing' && r.activePlayerIds.includes(playerId);
      const connected = this.presenceChecker
        ? this.presenceChecker(r.code, playerId)
        : false;
      return {
        code: r.code,
        gameId: r.gameId,
        gameName: game.meta.name,
        hostId: r.hostId,
        mode: r.mode,
        status: r.status,
        playerCount: r.players.length,
        maxPlayers: game.meta.maxPlayers,
        allowUndo: r.allowUndo,
        turnTimeoutHours: r.turnTimeoutHours,
        turnDeadlineAt: r.turnDeadlineAt,
        activePlayerIds: r.activePlayerIds,
        updatedAt: r.updatedAt,
        isYourTurn,
        yourSeatConnected: connected,
      };
    });

    items.sort((a, b) => {
      if (a.isYourTurn !== b.isYourTurn) return a.isYourTurn ? -1 : 1;
      if (a.status === 'playing' && b.status !== 'playing') return -1;
      if (b.status === 'playing' && a.status !== 'playing') return 1;
      return b.updatedAt - a.updatedAt;
    });

    return items;
  }

  listSummaries(): RoomSummary[] {
    return [];
  }

  createRoom(
    guest: GuestProfile,
    input: {
      gameId: string;
      mode?: RoomMode;
      allowUndo?: boolean;
      turnTimeoutHours?: number | null;
      webhookUrl?: string | null;
      options?: Record<string, unknown>;
    },
  ): RoomDetail {
    if (!this.registry.has(input.gameId)) {
      throw new ValidationError(`Unknown game: ${input.gameId}`);
    }
    const game = this.registry.get(input.gameId);
    const code = this.generateRoomCode();
    const now = Date.now();
    const mode: RoomMode = input.mode === 'async' ? 'async' : 'live';
    const seat: PlayerSeat = {
      id: guest.id,
      name: guest.name,
      avatar: guest.avatar,
      color: guest.color,
      isBot: false,
      connected: false,
      team: game.meta.supportsTeams ? 'white' : undefined,
    };

    const record: RoomRecord = {
      code,
      gameId: game.meta.id,
      hostId: guest.id,
      mode,
      status: 'lobby',
      options: { ...game.defaultOptions, ...(input.options ?? {}) },
      allowUndo: input.allowUndo ?? true,
      turnTimeoutHours: mode === 'async' ? (input.turnTimeoutHours ?? 24) : null,
      webhookUrl: this.webhooks.validateUrl(input.webhookUrl),
      state: null,
      rngState: null,
      version: 1,
      undoStack: [],
      activePlayerIds: [],
      turnDeadlineAt: null,
      createdAt: now,
      updatedAt: now,
      players: [seat],
    };

    this.repo.saveRoom(record);
    return this.getRoomDetail(code, guest.id)!;
  }

  async joinRoom(code: string, guest: GuestProfile): Promise<RoomDetail> {
    return this.withLock(code, () => {
      const room = this.repo.getRoom(code);
      if (!room) throw new NotFoundError('Room not found');
      const existing = room.players.find((p) => p.id === guest.id);
      if (existing) {
        return this.getRoomDetail(room.code, guest.id)!;
      }
      if (room.status !== 'lobby') {
        throw new ConflictError('Game already started — joining as spectator only');
      }
      const game = this.registry.get(room.gameId);
      if (room.players.length >= game.meta.maxPlayers) {
        throw new ConflictError(`Table is full (max ${game.meta.maxPlayers} players)`);
      }

      const whiteCount = room.players.filter((p) => p.team === 'white').length;
      const blackCount = room.players.filter((p) => p.team === 'black').length;
      const appearance = this.pickUniqueSeatAppearance(
        room.players,
        guest.avatar,
        guest.color,
        false,
      );
      const seat: PlayerSeat = {
        id: guest.id,
        name: guest.name,
        avatar: appearance.avatar,
        color: appearance.color,
        isBot: false,
        connected: false,
        team: game.meta.supportsTeams
          ? whiteCount <= blackCount
            ? 'white'
            : 'black'
          : undefined,
      };
      room.players.push(seat);
      room.updatedAt = Date.now();
      this.repo.saveRoom(room, { expectedVersion: room.version });
      this.onRoomChanged?.(room.code);
      return this.getRoomDetail(room.code, guest.id)!;
    });
  }

  async switchTeam(code: string, playerId: string, team: 'white' | 'black'): Promise<RoomDetail> {
    return this.withLock(code, () => {
      const room = this.repo.getRoom(code);
      if (!room) throw new NotFoundError('Room not found');
      if (room.status !== 'lobby') {
        throw new ConflictError('Cannot change teams after start');
      }
      const seat = room.players.find((p) => p.id === playerId);
      if (!seat) throw new NotFoundError('Player not at table');
      seat.team = team;
      room.updatedAt = Date.now();
      this.repo.saveRoom(room, { expectedVersion: room.version });
      this.onRoomChanged?.(room.code);
      return this.getRoomDetail(room.code, playerId)!;
    });
  }

  async updateSeat(
    code: string,
    playerId: string,
    patch: { avatar?: string; color?: string },
  ): Promise<RoomDetail> {
    return this.withLock(code, () => {
      const room = this.repo.getRoom(code);
      if (!room) throw new NotFoundError('Room not found');
      if (room.status !== 'lobby') {
        throw new ConflictError('Cannot change symbol after game starts');
      }
      const seat = room.players.find((p) => p.id === playerId);
      if (!seat) throw new NotFoundError('Player not at table');

      if (patch.avatar !== undefined) {
        const avatar = patch.avatar.trim();
        if (!avatar || avatar.length > 16) {
          throw new ValidationError('Invalid symbol');
        }
        const conflict = room.players.find((p) => p.id !== playerId && p.avatar === avatar);
        if (conflict) {
          throw new ConflictError(`Symbol ${avatar} is already taken by ${conflict.name} in this room`);
        }
        seat.avatar = avatar;
      }

      if (patch.color !== undefined) {
        const color = patch.color.trim();
        if (!/^#[0-9a-fA-F]{6}$/.test(color)) {
          throw new ValidationError('Invalid color');
        }
        const conflict = room.players.find(
          (p) => p.id !== playerId && p.color.toLowerCase() === color.toLowerCase(),
        );
        if (conflict) {
          throw new ConflictError(`That color is already taken by ${conflict.name} in this room`);
        }
        seat.color = color;
      }

      room.updatedAt = Date.now();
      this.repo.saveRoom(room, { expectedVersion: room.version });
      this.onRoomChanged?.(room.code);
      return this.getRoomDetail(room.code, playerId)!;
    });
  }

  async syncGuestProfile(guest: GuestProfile): Promise<void> {
    const rooms = this.repo.listRoomsForPlayer(guest.id);
    for (const candidate of rooms) {
      if (candidate.status !== 'lobby') continue;
      await this.withLock(candidate.code, () => {
        const room = this.repo.getRoom(candidate.code);
        if (!room || room.status !== 'lobby') return;
        const seat = room.players.find((p) => p.id === guest.id);
        if (!seat) return;

        let changed = false;
        if (seat.name !== guest.name) {
          seat.name = guest.name;
          changed = true;
        }
        const avatarTaken = room.players.some(
          (p) => p.id !== guest.id && p.avatar === guest.avatar,
        );
        if (!avatarTaken && seat.avatar !== guest.avatar) {
          seat.avatar = guest.avatar;
          changed = true;
        }
        const colorTaken = room.players.some(
          (p) => p.id !== guest.id && p.color.toLowerCase() === guest.color.toLowerCase(),
        );
        if (!colorTaken && seat.color.toLowerCase() !== guest.color.toLowerCase()) {
          seat.color = guest.color;
          changed = true;
        }

        if (changed) {
          room.updatedAt = Date.now();
          this.repo.saveRoom(room, { expectedVersion: room.version });
          this.onRoomChanged?.(room.code);
        }
      });
    }
  }

  async addBot(code: string, requesterId: string, team?: 'white' | 'black'): Promise<RoomDetail> {
    return this.withLock(code, () => {
      const room = this.repo.getRoom(code);
      if (!room) throw new NotFoundError('Room not found');
      if (room.hostId !== requesterId) {
        throw new ForbiddenError('Only host can add bots');
      }
      if (room.status !== 'lobby') {
        throw new ConflictError('Can only add bots in lobby');
      }
      const game = this.registry.get(room.gameId);
      if (room.players.length >= game.meta.maxPlayers) {
        throw new ConflictError(`Table is full (max ${game.meta.maxPlayers} players)`);
      }

      const botIndex = room.players.filter((p) => p.isBot).length + 1;
      const whiteCount = room.players.filter((p) => p.team === 'white').length;
      const blackCount = room.players.filter((p) => p.team === 'black').length;
      const appearance = this.pickUniqueSeatAppearance(
        room.players,
        BOT_AVATARS[(botIndex - 1) % BOT_AVATARS.length]!,
        PLAYER_COLORS[room.players.length % PLAYER_COLORS.length]!,
        true,
      );
      const botSeat: PlayerSeat = {
        id: `bot_${randomBytes(4).toString('hex')}`,
        name: `Bot ${botIndex}`,
        avatar: appearance.avatar,
        color: appearance.color,
        isBot: true,
        connected: true,
        team: game.meta.supportsTeams
          ? team ?? (whiteCount <= blackCount ? 'white' : 'black')
          : undefined,
      };
      room.players.push(botSeat);
      room.updatedAt = Date.now();
      this.repo.saveRoom(room, { expectedVersion: room.version });
      this.onRoomChanged?.(room.code);
      return this.getRoomDetail(room.code, requesterId)!;
    });
  }

  async removePlayer(code: string, requesterId: string, targetPlayerId: string): Promise<RoomDetail> {
    return this.withLock(code, () => {
      const room = this.repo.getRoom(code);
      if (!room) throw new NotFoundError('Room not found');
      if (room.status !== 'lobby') {
        throw new ConflictError('Cannot remove players once started');
      }
      if (requesterId !== room.hostId && requesterId !== targetPlayerId) {
        throw new ForbiddenError('Only host can remove other players');
      }
      if (targetPlayerId === room.hostId) {
        throw new ValidationError('Host cannot leave without closing lobby');
      }
      room.players = room.players.filter((p) => p.id !== targetPlayerId);
      room.updatedAt = Date.now();
      this.repo.saveRoom(room, { expectedVersion: room.version });
      this.onRoomChanged?.(room.code);
      return this.getRoomDetail(room.code, requesterId)!;
    });
  }

  async updateSettings(
    code: string,
    requesterId: string,
    patch: {
      mode?: RoomMode;
      allowUndo?: boolean;
      turnTimeoutHours?: number | null;
      webhookUrl?: string | null;
      options?: Record<string, unknown>;
    },
  ): Promise<RoomDetail> {
    return this.withLock(code, () => {
      const room = this.repo.getRoom(code);
      if (!room) throw new NotFoundError('Room not found');
      if (room.hostId !== requesterId) {
        throw new ForbiddenError('Only host can update settings');
      }
      if (room.status !== 'lobby') {
        throw new ConflictError('Cannot change options after start');
      }

      if (patch.mode) room.mode = patch.mode;
      if (patch.allowUndo !== undefined) room.allowUndo = patch.allowUndo;
      if (patch.turnTimeoutHours !== undefined) room.turnTimeoutHours = patch.turnTimeoutHours;
      if (patch.webhookUrl !== undefined) {
        room.webhookUrl = this.webhooks.validateUrl(patch.webhookUrl);
      }
      if (patch.options) room.options = { ...room.options, ...patch.options };
      room.updatedAt = Date.now();
      this.repo.saveRoom(room, { expectedVersion: room.version });
      this.onRoomChanged?.(room.code);
      return this.getRoomDetail(room.code, requesterId)!;
    });
  }

  async startGame(code: string, requesterId: string, seed?: number): Promise<RoomDetail> {
    return this.withLock(code, () => {
      const room = this.repo.getRoom(code);
      if (!room) throw new NotFoundError('Room not found');
      if (room.hostId !== requesterId) {
        throw new ForbiddenError('Only host can start the game');
      }
      if (room.status !== 'lobby') {
        throw new ConflictError('Game already started');
      }

      const game = this.registry.get(room.gameId);
      if (room.players.length < game.meta.minPlayers) {
        throw new ValidationError(
          `${game.meta.name} requires at least ${game.meta.minPlayers} players (add friends or bots)`,
        );
      }

      if (new Set(room.players.map((p) => p.avatar)).size !== room.players.length) {
        throw new ConflictError('Each player must have a unique symbol before starting the game');
      }

      const runner = new GameRunner(game);
      const actualSeed = seed ?? randomInt(1, 2_147_483_647);
      const snap = runner.init(room.players, room.options, actualSeed);
      const active = runner.getActivePlayers(snap);

      const prevVersion = room.version;
      room.state = snap.state;
      room.rngState = snap.rngState;
      room.version = room.version + 1;
      room.undoStack = [];
      room.status = runner.isGameOver(snap) ? 'finished' : 'playing';
      room.activePlayerIds = active;
      room.turnDeadlineAt =
        room.mode === 'async' && room.turnTimeoutHours
          ? Date.now() + room.turnTimeoutHours * 3_600_000
          : null;
      room.updatedAt = Date.now();

      this.repo.saveRoom(room, { expectedVersion: prevVersion, replaceLog: [] });
      this.bots.scheduleOrRunSync(room.code);
      this.onRoomChanged?.(room.code);
      this.webhooks.notifyAsync(room, [], active);
      return this.getRoomDetail(room.code, requesterId)!;
    });
  }

  async dispatchAction(
    code: string,
    playerId: string,
    action: unknown,
    expectedVersion?: number,
  ): Promise<RoomDetail> {
    return this.withLock(code, () => {
      const room = this.repo.getRoom(code);
      if (!room) throw new NotFoundError('Room not found');
      if (room.status !== 'playing' || room.state === null) {
        throw new ConflictError('Game is not active');
      }
      const snap = this.buildSnapshot(room);
      if (expectedVersion !== undefined && expectedVersion !== room.version) {
        const versionDiff = room.version - expectedVersion;
        const allowConcurrentSimultaneous =
          versionDiff > 0 &&
          versionDiff <= snap.log.length &&
          room.activePlayerIds.includes(playerId) &&
          !snap.log.slice(-versionDiff).some((entry) => entry.playerId === playerId);
        if (!allowConcurrentSimultaneous) {
          throw new ConflictError('State version mismatch — please sync');
        }
      }

      const game = this.registry.get(room.gameId);
      room.players = this.dedupeSeats(room.players);

      const runner = new GameRunner(game);
      const prevActive = room.activePlayerIds;

      const res = runner.dispatch(snap, playerId, action, room.allowUndo);
      if (!res.ok) throw new ValidationError(res.error);

      const prevVersion = room.version;
      const nextActive = runner.getActivePlayers(res.snapshot);
      room.state = res.snapshot.state;
      room.rngState = res.snapshot.rngState;
      room.version = res.snapshot.version;
      room.undoStack = res.snapshot.undoStack;
      room.activePlayerIds = nextActive;
      room.status = runner.isGameOver(res.snapshot) ? 'finished' : 'playing';
      room.turnDeadlineAt =
        room.status === 'playing' && room.mode === 'async' && room.turnTimeoutHours
          ? Date.now() + room.turnTimeoutHours * 3_600_000
          : null;
      room.updatedAt = Date.now();

      this.repo.saveRoom(room, { expectedVersion: prevVersion, appendLog: res.entry });
      this.bots.scheduleOrRunSync(room.code);
      this.onRoomChanged?.(room.code);
      this.webhooks.notifyAsync(room, prevActive, nextActive);
      return this.getRoomDetail(room.code, playerId)!;
    });
  }

  async undoAction(code: string, playerId: string): Promise<RoomDetail> {
    return this.withLock(code, () => {
      const room = this.repo.getRoom(code);
      if (!room) throw new NotFoundError('Room not found');
      if (room.status !== 'playing' || room.state === null) {
        throw new ConflictError('Game is not active');
      }

      const game = this.registry.get(room.gameId);
      room.players = this.dedupeSeats(room.players);

      const runner = new GameRunner(game);
      const snap = this.buildSnapshot(room);
      const res = runner.undo(snap, playerId, room.allowUndo);
      if (!res.ok) throw new ValidationError(res.error);

      this.bots.cancel(room.code);

      const prevVersion = room.version;
      room.state = res.snapshot.state;
      room.rngState = res.snapshot.rngState;
      room.version = res.snapshot.version;
      room.undoStack = res.snapshot.undoStack;
      room.activePlayerIds = runner.getActivePlayers(res.snapshot);
      room.updatedAt = Date.now();

      this.repo.saveRoom(room, { expectedVersion: prevVersion, replaceLog: res.snapshot.log });
      this.bots.scheduleOrRunSync(room.code);
      this.onRoomChanged?.(room.code);
      return this.getRoomDetail(room.code, playerId)!;
    });
  }

  async rematch(code: string, requesterId: string): Promise<RoomDetail> {
    return this.withLock(code, () => {
      const room = this.repo.getRoom(code);
      if (!room) throw new NotFoundError('Room not found');
      if (room.hostId !== requesterId) {
        throw new ForbiddenError('Only host can start rematch');
      }
      this.bots.cancel(room.code);

      const game = this.registry.get(room.gameId);
      room.players = this.dedupeSeats(room.players);

      const runner = new GameRunner(game);
      const seed = randomInt(1, 2_147_483_647);
      const snap = runner.init(room.players, room.options, seed);

      const prevVersion = room.version;
      room.state = snap.state;
      room.rngState = snap.rngState;
      room.version = room.version + 1;
      room.undoStack = [];
      room.status = 'playing';
      room.activePlayerIds = runner.getActivePlayers(snap);
      room.updatedAt = Date.now();

      this.repo.saveRoom(room, { expectedVersion: prevVersion, replaceLog: [] });
      this.bots.scheduleOrRunSync(room.code);
      this.onRoomChanged?.(room.code);
      return this.getRoomDetail(room.code, requesterId)!;
    });
  }

  addChat(
    code: string,
    playerId: string,
    playerName: string,
    text: string,
    requestedChannel = 'public',
  ): ChatMessage {
    const room = this.repo.getRoom(code);
    if (!room) throw new NotFoundError('Room not found');
    const seat = room.players.find((p) => p.id === playerId);
    const channel =
      requestedChannel.startsWith('team:') && seat?.team === requestedChannel.slice(5)
        ? requestedChannel
        : 'public';
    const clean = text.trim().slice(0, 400);
    if (!clean) throw new ValidationError('Empty chat message');
    return this.repo.appendChat(room.code, channel, playerId, playerName, clean, Date.now());
  }

  ensureBotsScheduled(code: string): void {
    this.bots.ensureScheduled(code);
  }
}
