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

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export interface RoomManagerOptions {
  botDelayMs?: number;
  publicBaseUrl?: string;
}

export class RoomManager {
  private readonly locks = new Map<string, Promise<unknown>>();
  private readonly botTimers = new Map<string, NodeJS.Timeout>();
  private readonly presenceChecker?: (roomCode: string, playerId: string) => boolean;
  private readonly onRoomChanged?: (roomCode: string) => void;
  private readonly botDelayMs: number;
  private readonly publicBaseUrl: string;

  constructor(
    private readonly repo: Repository,
    private readonly registry: GameRegistry,
    opts: RoomManagerOptions & {
      isPlayerConnected?: (roomCode: string, playerId: string) => boolean;
      onRoomChanged?: (roomCode: string) => void;
    } = {},
  ) {
    this.botDelayMs = opts.botDelayMs ?? 260;
    this.publicBaseUrl = opts.publicBaseUrl ?? '';
    this.presenceChecker = opts.isPlayerConnected;
    this.onRoomChanged = opts.onRoomChanged;
  }

  private withLock<T>(code: string, fn: () => Promise<T> | T): Promise<T> {
    const key = code.toUpperCase();
    const prev = this.locks.get(key) ?? Promise.resolve();
    const next = prev.then(() => fn());
    this.locks.set(
      key,
      next.catch(() => undefined),
    );
    return next;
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

  getRoomDetail(code: string, viewerId: string | null): RoomDetail | null {
    const room = this.repo.getRoom(code);
    if (!room) return null;
    const game = this.registry.get(room.gameId);
    const runner = new GameRunner(game);
    const seats = this.decoratePresence(room);

    let view: unknown = null;
    let scores = null;
    let canUndo = false;
    let log: import('@meepletable/engine').ActionLogEntry[] = [];

    if (room.state !== null) {
      const snap = this.buildSnapshot(room);
      view = runner.maskForViewer(snap, viewerId);
      scores = runner.isGameOver(snap) ? runner.getScores(snap) : null;
      canUndo = viewerId ? runner.canUndo(snap, viewerId, room.allowUndo) : false;
      log = snap.log.slice(-60);
    }

    const chat = this.repo.getChat(room.code, this.getAllowedChatChannels(room, viewerId), 100);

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
      throw new Error(`Unknown game: ${input.gameId}`);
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
      webhookUrl: this.validateWebhookUrl(input.webhookUrl),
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
      if (!room) throw new Error('Room not found');
      const existing = room.players.find((p) => p.id === guest.id);
      if (existing) {
        return this.getRoomDetail(room.code, guest.id)!;
      }
      if (room.status !== 'lobby') {
        throw new Error('Game already started — joining as spectator only');
      }
      const game = this.registry.get(room.gameId);
      if (room.players.length >= game.meta.maxPlayers) {
        throw new Error(`Table is full (max ${game.meta.maxPlayers} players)`);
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
      this.repo.saveRoom(room);
      this.onRoomChanged?.(room.code);
      return this.getRoomDetail(room.code, guest.id)!;
    });
  }

  async switchTeam(code: string, playerId: string, team: 'white' | 'black'): Promise<RoomDetail> {
    return this.withLock(code, () => {
      const room = this.repo.getRoom(code);
      if (!room) throw new Error('Room not found');
      if (room.status !== 'lobby') throw new Error('Cannot change teams after start');
      const seat = room.players.find((p) => p.id === playerId);
      if (!seat) throw new Error('Player not at table');
      seat.team = team;
      room.updatedAt = Date.now();
      this.repo.saveRoom(room);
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
      if (!room) throw new Error('Room not found');
      if (room.status !== 'lobby') {
        throw new Error('Cannot change symbol after game starts');
      }
      const seat = room.players.find((p) => p.id === playerId);
      if (!seat) throw new Error('Player not at table');

      if (patch.avatar !== undefined) {
        const avatar = patch.avatar.trim();
        if (!avatar || avatar.length > 16) {
          throw new Error('Invalid symbol');
        }
        const conflict = room.players.find((p) => p.id !== playerId && p.avatar === avatar);
        if (conflict) {
          throw new Error(`Symbol ${avatar} is already taken by ${conflict.name} in this room`);
        }
        seat.avatar = avatar;
      }

      if (patch.color !== undefined) {
        const color = patch.color.trim();
        if (!/^#[0-9a-fA-F]{6}$/.test(color)) {
          throw new Error('Invalid color');
        }
        const conflict = room.players.find(
          (p) => p.id !== playerId && p.color.toLowerCase() === color.toLowerCase(),
        );
        if (conflict) {
          throw new Error(`That color is already taken by ${conflict.name} in this room`);
        }
        seat.color = color;
      }

      room.updatedAt = Date.now();
      this.repo.saveRoom(room);
      this.onRoomChanged?.(room.code);
      return this.getRoomDetail(room.code, playerId)!;
    });
  }

  async addBot(code: string, requesterId: string, team?: 'white' | 'black'): Promise<RoomDetail> {
    return this.withLock(code, () => {
      const room = this.repo.getRoom(code);
      if (!room) throw new Error('Room not found');
      if (room.hostId !== requesterId) throw new Error('Only host can add bots');
      if (room.status !== 'lobby') throw new Error('Can only add bots in lobby');
      const game = this.registry.get(room.gameId);
      if (room.players.length >= game.meta.maxPlayers) {
        throw new Error(`Table is full (max ${game.meta.maxPlayers} players)`);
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
      this.repo.saveRoom(room);
      this.onRoomChanged?.(room.code);
      return this.getRoomDetail(room.code, requesterId)!;
    });
  }

  async removePlayer(code: string, requesterId: string, targetPlayerId: string): Promise<RoomDetail> {
    return this.withLock(code, () => {
      const room = this.repo.getRoom(code);
      if (!room) throw new Error('Room not found');
      if (room.status !== 'lobby') throw new Error('Cannot remove players once started');
      if (requesterId !== room.hostId && requesterId !== targetPlayerId) {
        throw new Error('Only host can remove other players');
      }
      if (targetPlayerId === room.hostId) {
        throw new Error('Host cannot leave without closing lobby');
      }
      room.players = room.players.filter((p) => p.id !== targetPlayerId);
      room.updatedAt = Date.now();
      this.repo.saveRoom(room);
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
      if (!room) throw new Error('Room not found');
      if (room.hostId !== requesterId) throw new Error('Only host can update settings');
      if (room.status !== 'lobby') throw new Error('Cannot change options after start');

      if (patch.mode) room.mode = patch.mode;
      if (patch.allowUndo !== undefined) room.allowUndo = patch.allowUndo;
      if (patch.turnTimeoutHours !== undefined) room.turnTimeoutHours = patch.turnTimeoutHours;
      if (patch.webhookUrl !== undefined) {
        room.webhookUrl = this.validateWebhookUrl(patch.webhookUrl);
      }
      if (patch.options) room.options = { ...room.options, ...patch.options };
      room.updatedAt = Date.now();
      this.repo.saveRoom(room);
      this.onRoomChanged?.(room.code);
      return this.getRoomDetail(room.code, requesterId)!;
    });
  }

  async startGame(code: string, requesterId: string, seed?: number): Promise<RoomDetail> {
    return this.withLock(code, () => {
      const room = this.repo.getRoom(code);
      if (!room) throw new Error('Room not found');
      if (room.hostId !== requesterId) throw new Error('Only host can start the game');
      if (room.status !== 'lobby') throw new Error('Game already started');

      const game = this.registry.get(room.gameId);
      if (room.players.length < game.meta.minPlayers) {
        throw new Error(
          `${game.meta.name} requires at least ${game.meta.minPlayers} players (add friends or bots)`,
        );
      }

      if (new Set(room.players.map((p) => p.avatar)).size !== room.players.length) {
        throw new Error('Each player must have a unique symbol before starting the game');
      }

      const runner = new GameRunner(game);
      const actualSeed = seed ?? randomInt(1, 2_147_483_647);
      const snap = runner.init(room.players, room.options, actualSeed);
      const active = runner.getActivePlayers(snap);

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

      this.repo.replaceLog(room.code, []);
      this.repo.saveRoom(room);
      this.scheduleBotsOrRunSync(room.code);
      this.onRoomChanged?.(room.code);
      this.notifyAsyncWebhook(room, [], active);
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
      if (!room) throw new Error('Room not found');
      if (room.status !== 'playing' || room.state === null) {
        throw new Error('Game is not active');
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
          throw new Error('State version mismatch — please sync');
        }
      }

      const game = this.registry.get(room.gameId);
      const deduped: PlayerSeat[] = [];
      for (const p of room.players) {
        const appearance = this.pickUniqueSeatAppearance(deduped, p.avatar, p.color, p.isBot);
        deduped.push({ ...p, avatar: appearance.avatar, color: appearance.color });
      }
      room.players = deduped;

      const runner = new GameRunner(game);
      const prevActive = room.activePlayerIds;

      const res = runner.dispatch(snap, playerId, action, room.allowUndo);
      if (!res.ok) throw new Error(res.error);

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

      this.repo.appendLog(room.code, res.entry);
      this.repo.saveRoom(room);
      this.scheduleBotsOrRunSync(room.code);
      this.onRoomChanged?.(room.code);
      this.notifyAsyncWebhook(room, prevActive, nextActive);
      return this.getRoomDetail(room.code, playerId)!;
    });
  }

  async undoAction(code: string, playerId: string): Promise<RoomDetail> {
    return this.withLock(code, () => {
      const room = this.repo.getRoom(code);
      if (!room) throw new Error('Room not found');
      if (room.status !== 'playing' || room.state === null) {
        throw new Error('Game is not active');
      }

      const game = this.registry.get(room.gameId);
      const deduped: PlayerSeat[] = [];
      for (const p of room.players) {
        const appearance = this.pickUniqueSeatAppearance(deduped, p.avatar, p.color, p.isBot);
        deduped.push({ ...p, avatar: appearance.avatar, color: appearance.color });
      }
      room.players = deduped;

      const runner = new GameRunner(game);
      const snap = this.buildSnapshot(room);
      const res = runner.undo(snap, playerId, room.allowUndo);
      if (!res.ok) throw new Error(res.error);

      const pendingTimer = this.botTimers.get(room.code);
      if (pendingTimer) {
        clearTimeout(pendingTimer);
        this.botTimers.delete(room.code);
      }

      room.state = res.snapshot.state;
      room.rngState = res.snapshot.rngState;
      room.version = res.snapshot.version;
      room.undoStack = res.snapshot.undoStack;
      room.activePlayerIds = runner.getActivePlayers(res.snapshot);
      room.updatedAt = Date.now();

      this.repo.replaceLog(room.code, res.snapshot.log);
      this.repo.saveRoom(room);
      this.scheduleBotsOrRunSync(room.code);
      this.onRoomChanged?.(room.code);
      return this.getRoomDetail(room.code, playerId)!;
    });
  }

  async rematch(code: string, requesterId: string): Promise<RoomDetail> {
    return this.withLock(code, () => {
      const room = this.repo.getRoom(code);
      if (!room) throw new Error('Room not found');
      if (room.hostId !== requesterId) throw new Error('Only host can start rematch');
      const game = this.registry.get(room.gameId);
      const deduped: PlayerSeat[] = [];
      for (const p of room.players) {
        const appearance = this.pickUniqueSeatAppearance(deduped, p.avatar, p.color, p.isBot);
        deduped.push({ ...p, avatar: appearance.avatar, color: appearance.color });
      }
      room.players = deduped;

      const runner = new GameRunner(game);
      const seed = randomInt(1, 2_147_483_647);
      const snap = runner.init(room.players, room.options, seed);

      room.state = snap.state;
      room.rngState = snap.rngState;
      room.version = room.version + 1;
      room.undoStack = [];
      room.status = 'playing';
      room.activePlayerIds = runner.getActivePlayers(snap);
      room.updatedAt = Date.now();

      this.repo.replaceLog(room.code, []);
      this.repo.saveRoom(room);
      this.scheduleBotsOrRunSync(room.code);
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
    if (!room) throw new Error('Room not found');
    const seat = room.players.find((p) => p.id === playerId);
    const channel =
      requestedChannel.startsWith('team:') && seat?.team === requestedChannel.slice(5)
        ? requestedChannel
        : 'public';
    const clean = text.trim().slice(0, 400);
    if (!clean) throw new Error('Empty chat message');
    return this.repo.appendChat(room.code, channel, playerId, playerName, clean, Date.now());
  }

  ensureBotsScheduled(code: string): void {
    const normalized = code.toUpperCase();
    if (this.botTimers.has(normalized)) return;
    const room = this.repo.getRoom(normalized);
    if (!room || room.status !== 'playing') return;
    const hasActiveBot = room.activePlayerIds.some((id) =>
      room.players.find((p) => p.id === id)?.isBot,
    );
    if (hasActiveBot) {
      this.scheduleBotsOrRunSync(room.code);
    }
  }

  private scheduleBotsOrRunSync(code: string): void {
    const existingTimer = this.botTimers.get(code);
    if (existingTimer) {
      clearTimeout(existingTimer);
      this.botTimers.delete(code);
    }

    if (this.botDelayMs <= 0) {
      this.stepBotsSync(code, 30);
      return;
    }

    const room = this.repo.getRoom(code);
    if (!room || room.status !== 'playing') return;
    const hasActiveBot = room.activePlayerIds.some((id) =>
      room.players.find((p) => p.id === id)?.isBot,
    );
    if (!hasActiveBot) return;

    const timer = setTimeout(() => {
      this.botTimers.delete(code);
      void this.withLock(code, () => {
        this.stepOneBotTurn(code);
      });
    }, this.botDelayMs);
    this.botTimers.set(code, timer);
  }

  private stepBotsSync(code: string, maxSteps: number): void {
    for (let i = 0; i < maxSteps; i++) {
      const moved = this.stepOneBotTurn(code, false);
      if (!moved) break;
    }
  }

  private stepOneBotTurn(code: string, reschedule = true): boolean {
    const room = this.repo.getRoom(code);
    if (!room || room.status !== 'playing' || room.state === null) return false;

    const botSeat = room.players.find(
      (p) => p.isBot && room.activePlayerIds.includes(p.id),
    );
    if (!botSeat) return false;

    const game = this.registry.get(room.gameId);
    const runner = new GameRunner(game);
    const snap = this.buildSnapshot(room);
    const action = runner.suggestBotAction(snap, botSeat.id, room.version);
    if (!action) return false;

    const res = runner.dispatch(snap, botSeat.id, action, false);
    if (!res.ok) return false;

    const nextActive = runner.getActivePlayers(res.snapshot);
    room.state = res.snapshot.state;
    room.rngState = res.snapshot.rngState;
    room.version = res.snapshot.version;
    room.undoStack = [];
    room.activePlayerIds = nextActive;
    room.status = runner.isGameOver(res.snapshot) ? 'finished' : 'playing';
    room.updatedAt = Date.now();

    this.repo.appendLog(room.code, res.entry);
    this.repo.saveRoom(room);
    this.onRoomChanged?.(room.code);
    if (reschedule) {
      this.scheduleBotsOrRunSync(code);
    }
    return true;
  }

  private validateWebhookUrl(raw: string | null | undefined): string | null {
    const trimmed = raw?.trim() ?? '';
    if (!trimmed) return null;
    if (process.env.ALLOW_WEBHOOKS !== '1') {
      throw new Error('Outbound webhooks are disabled on this server');
    }
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      throw new Error('Invalid webhook URL');
    }
    if (parsed.protocol !== 'https:') {
      throw new Error('Webhook URL must use HTTPS');
    }
    if (parsed.username || parsed.password) {
      throw new Error('Webhook URL must not include credentials');
    }
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal') || host.includes(':')) {
      throw new Error('Webhook URL cannot target private or internal hosts');
    }
    if (/^(\d{1,3}\.){3}\d{1,3}$/.test(host)) {
      const octets = host.split('.').map(Number);
      const isPrivateV4 =
        octets.length === 4 &&
        octets.every((n) => Number.isInteger(n) && n >= 0 && n <= 255) &&
        (octets[0] === 0 ||
          octets[0] === 10 ||
          octets[0] === 127 ||
          (octets[0] === 169 && octets[1] === 254) ||
          (octets[0] === 172 && octets[1]! >= 16 && octets[1]! <= 31) ||
          (octets[0] === 192 && octets[1] === 168));
      if (isPrivateV4) {
        throw new Error('Webhook URL cannot target private or internal hosts');
      }
    }
    return parsed.toString();
  }

  private notifyAsyncWebhook(
    room: RoomRecord,
    prevActive: string[],
    nextActive: string[],
  ): void {
    if (process.env.ALLOW_WEBHOOKS !== '1') return;
    if (room.mode !== 'async' || !room.webhookUrl) return;
    let safeUrl: string | null = null;
    try {
      safeUrl = this.validateWebhookUrl(room.webhookUrl);
    } catch {
      return;
    }
    if (!safeUrl) return;
    const newlyActive = nextActive.filter((id) => !prevActive.includes(id));
    if (newlyActive.length === 0) return;

    const names = newlyActive
      .map((id) => room.players.find((p) => p.id === id))
      .filter((p): p is PlayerSeat => Boolean(p && !p.isBot))
      .map((p) => `${p.avatar} ${p.name}`);
    if (names.length === 0) return;

    const game = this.registry.get(room.gameId);
    const url = this.publicBaseUrl
      ? `${this.publicBaseUrl.replace(/\/$/, '')}/room/${room.code}`
      : `Room ${room.code}`;
    const content = `🎲 **${game.meta.name}** (${room.code}): It's ${names.join(', ')}'s turn! ${url}`;

    void fetch(safeUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content, roomCode: room.code, gameId: room.gameId, activePlayers: names }),
    }).catch(() => {
      // Webhook notifications are best-effort
    });
  }
}
