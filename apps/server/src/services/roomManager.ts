import { randomBytes, randomInt } from 'node:crypto';
import {
  BOT_AVATARS,
  GameRegistry,
  GameRunner,
  PLAYER_AVATARS,
  PLAYER_COLORS,
  SeededRNG,
  type ActiveTableItem,
  type ArchivedMatch,
  type BotDifficulty,
  type ChatMessage,
  type GameScore,
  type GuestProfile,
  type KickVoteState,
  type PlayerSeat,
  type RoomDetail,
  type RoomMode,
  type RoomSummary,
  type RunnerSnapshot,
  type SessionStanding,
} from '@meepletable/engine';
import type { Repository, RoomRecord } from '../db/repository.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../errors.js';
import { BotScheduler, mergeSessionStandings } from './botScheduler.js';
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
  private readonly onRoomClosed?: (roomCode: string, message: string) => void;
  private readonly onMatchArchived?: (match: ArchivedMatch) => void;
  private readonly bots: BotScheduler;
  private readonly webhooks: WebhookNotifier;

  constructor(
    private readonly repo: Repository,
    private readonly registry: GameRegistry,
    opts: RoomManagerOptions & {
      isPlayerConnected?: (roomCode: string, playerId: string) => boolean;
      onRoomChanged?: (roomCode: string) => void;
      onRoomClosed?: (roomCode: string, message: string) => void;
      onMatchArchived?: (match: ArchivedMatch) => void;
    } = {},
  ) {
    this.presenceChecker = opts.isPlayerConnected;
    this.onRoomChanged = opts.onRoomChanged;
    this.onRoomClosed = opts.onRoomClosed;
    this.onMatchArchived = opts.onMatchArchived;
    this.webhooks = new WebhookNotifier(registry, opts.publicBaseUrl ?? '');
    this.bots = new BotScheduler({
      repo,
      registry,
      botDelayMs: opts.botDelayMs ?? 260,
      withLock: (code, fn) => this.withLock(code, fn),
      buildSnapshot: (room) => this.buildSnapshot(room),
      onRoomChanged: opts.onRoomChanged,
      onGameFinished: (room, gameName, scores) => this.emitArchivedMatch(room, gameName, scores),
    });
  }

  private emitArchivedMatch(room: RoomRecord, gameName: string, scores: GameScore[]): void {
    if (!this.onMatchArchived) return;
    const winner = scores.find((s) => s.rank === 1) ?? scores[0];
    const winnerSeat = winner ? room.players.find((p) => p.id === winner.playerId) : null;
    this.onMatchArchived({
      matchId: `${room.code}-${room.version}`,
      roomCode: room.code,
      gameId: room.gameId,
      gameName,
      finishedAt: room.updatedAt,
      winnerName: winnerSeat?.originalName ?? winnerSeat?.name ?? winner?.playerId ?? 'Winner',
      players: room.players.map((p) => ({
        id: p.id,
        name: p.originalName ?? p.name,
        avatar: p.avatar,
        color: p.color,
        isBot: p.isBot,
      })),
      scores,
      sessionStandings: room.sessionStandings ?? [],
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
        botDifficulty: room.botDifficulty ?? 'tactical',
        turnTimeoutHours: room.turnTimeoutHours,
        turnDeadlineAt: room.turnDeadlineAt,
        hasWebhook: Boolean(room.webhookUrl),
        players: seats,
        version: room.version,
        activePlayerIds: room.activePlayerIds,
        canUndo,
        kickVote: room.kickVote ?? null,
        sessionStandings: room.sessionStandings ?? [],
        archiveMatchId: room.status === 'finished' ? `${room.code}-${room.version}` : undefined,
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
      botDifficulty?: BotDifficulty;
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
      botDifficulty: input.botDifficulty === 'chill' ? 'chill' : 'tactical',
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

  async removePlayer(
    code: string,
    requesterId: string,
    targetPlayerId: string,
  ): Promise<{ room: RoomDetail | null; closed?: boolean }> {
    return this.withLock(code, () => {
      const room = this.repo.getRoom(code);
      if (!room) throw new NotFoundError('Room not found');
      if (room.status !== 'lobby') {
        throw new ConflictError('Cannot remove players once started');
      }
      if (requesterId !== room.hostId && requesterId !== targetPlayerId) {
        throw new ForbiddenError('Only host can remove other players');
      }
      room.players = room.players.filter((p) => p.id !== targetPlayerId);
      if (targetPlayerId === room.hostId) {
        const nextHost = room.players.find((p) => !p.isBot && !p.kicked);
        if (!nextHost) {
          this.bots.cancel(room.code);
          this.repo.deleteRoom(room.code);
          this.onRoomClosed?.(room.code, 'Lobby closed after host left.');
          return { room: null, closed: true };
        }
        room.hostId = nextHost.id;
        room.updatedAt = Date.now();
        this.repo.saveRoom(room, { expectedVersion: room.version });
        this.appendSystemChat(room.code, `${nextHost.name} is now Host.`);
        this.onRoomChanged?.(room.code);
        return { room: this.getRoomDetail(room.code, requesterId)! };
      }
      room.updatedAt = Date.now();
      this.repo.saveRoom(room, { expectedVersion: room.version });
      this.onRoomChanged?.(room.code);
      return { room: this.getRoomDetail(room.code, requesterId)! };
    });
  }

  async closeRoom(code: string, requesterId: string): Promise<{ code: string; closed: true }> {
    return this.withLock(code, () => {
      const room = this.repo.getRoom(code);
      if (!room) throw new NotFoundError('Room not found');
      const seat = room.players.find((p) => p.id === requesterId);
      if (!seat) {
        throw new ForbiddenError('Only seated players can close this table');
      }

      const isConnected = (playerId: string) =>
        this.presenceChecker ? this.presenceChecker(room.code, playerId) : false;
      const otherOnlineHumans = room.players.filter(
        (p) => p.id !== requesterId && !p.isBot && !p.kicked && isConnected(p.id),
      );
      const activeHumans = room.players.filter((p) => !p.isBot && !p.kicked);

      const allowed =
        requesterId === room.hostId ||
        room.status === 'finished' ||
        activeHumans.length <= 1 ||
        (!isConnected(room.hostId) && otherOnlineHumans.length === 0);

      if (!allowed) {
        throw new ForbiddenError(
          'Only the host can close an active table while other players are online',
        );
      }

      this.bots.cancel(room.code);
      this.repo.deleteRoom(room.code);
      this.onRoomClosed?.(room.code, `${seat.originalName ?? seat.name} closed the table.`);
      return { code: room.code, closed: true };
    });
  }

  pauseEmptyRoom(code: string): void {
    this.bots.cancel(code.toUpperCase());
  }

  async updateSettings(
    code: string,
    requesterId: string,
    patch: {
      mode?: RoomMode;
      allowUndo?: boolean;
      botDifficulty?: BotDifficulty;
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
      if (patch.botDifficulty === 'chill' || patch.botDifficulty === 'tactical') {
        room.botDifficulty = patch.botDifficulty;
      }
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
      room.players = this.randomizePlayOrder(
        room.players,
        Boolean(game.meta.supportsTeams),
        new SeededRNG((actualSeed ^ 0x5f3759df) >>> 0),
      );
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
      const callerSeat = room.players.find((p) => p.id === playerId);
      if (!callerSeat) {
        throw new ForbiddenError('Only seated players can perform actions');
      }
      if (callerSeat.isBot) {
        throw new ForbiddenError(
          callerSeat.kicked
            ? 'You were voted out of this table'
            : 'Bot currently controls this seat — reclaim it first',
        );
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
      const wasPlaying = room.status === 'playing';
      const nextActive = runner.getActivePlayers(res.snapshot);
      const finished = runner.isGameOver(res.snapshot);
      room.state = res.snapshot.state;
      room.rngState = res.snapshot.rngState;
      room.version = res.snapshot.version;
      room.undoStack = res.snapshot.undoStack;
      room.activePlayerIds = nextActive;
      room.status = finished ? 'finished' : 'playing';
      const scores = finished && wasPlaying ? runner.getScores(res.snapshot) : null;
      if (scores) {
        room.sessionStandings = mergeSessionStandings(room.sessionStandings, room.players, scores);
      }
      room.turnDeadlineAt =
        room.status === 'playing' && room.mode === 'async' && room.turnTimeoutHours
          ? Date.now() + room.turnTimeoutHours * 3_600_000
          : null;
      room.updatedAt = Date.now();

      this.repo.saveRoom(room, { expectedVersion: prevVersion, appendLog: res.entry });
      if (scores) {
        this.emitArchivedMatch(room, game.meta.name, scores);
      }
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

  private randomizePlayOrder(
    players: PlayerSeat[],
    supportsTeams: boolean,
    rng: SeededRNG,
  ): PlayerSeat[] {
    if (players.length <= 1) return [...players];
    if (!supportsTeams) return rng.shuffle(players);

    const white = rng.shuffle(players.filter((p) => p.team === 'white'));
    const black = rng.shuffle(players.filter((p) => p.team === 'black'));
    const other = rng.shuffle(players.filter((p) => p.team !== 'white' && p.team !== 'black'));
    const whiteFirst = rng.nextInt(2) === 0;
    const first = whiteFirst ? white : black;
    const second = whiteFirst ? black : white;

    const interleaved: PlayerSeat[] = [];
    const maxLen = Math.max(first.length, second.length);
    for (let i = 0; i < maxLen; i++) {
      if (i < first.length) interleaved.push(first[i]!);
      if (i < second.length) interleaved.push(second[i]!);
    }
    return [...interleaved, ...other];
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
      room.players = this.randomizePlayOrder(
        room.players,
        Boolean(game.meta.supportsTeams),
        new SeededRNG((seed ^ 0x5f3759df) >>> 0),
      );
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

  async switchGame(
    code: string,
    requesterId: string,
    nextGameId: string,
    options?: Record<string, unknown>,
  ): Promise<RoomDetail> {
    return this.withLock(code, () => {
      const room = this.repo.getRoom(code);
      if (!room) throw new NotFoundError('Room not found');
      if (room.hostId !== requesterId) {
        throw new ForbiddenError('Only host can switch games');
      }
      if (!this.registry.has(nextGameId)) {
        throw new ValidationError(`Unknown game: ${nextGameId}`);
      }
      this.bots.cancel(room.code);

      const newGame = this.registry.get(nextGameId);
      const humans = room.players
        .filter((p) => !p.kicked && (!p.isBot || p.botTakeover))
        .map((p) => ({
          ...p,
          isBot: false,
          botTakeover: false,
          kicked: false,
          name: p.originalName ?? p.name.replace(/\s*\(Bot\)$/, ''),
          originalName: undefined,
        }));

      if (humans.length > newGame.meta.maxPlayers) {
        throw new ConflictError(
          `${newGame.meta.name} supports up to ${newGame.meta.maxPlayers} players (${humans.length} seated)`,
        );
      }

      const existingBots = room.players.filter((p) => p.isBot && !p.botTakeover);
      const keptBots = existingBots.slice(
        0,
        Math.max(0, newGame.meta.maxPlayers - humans.length),
      );
      const combined: PlayerSeat[] = this.dedupeSeats([...humans, ...keptBots]).map((p, idx) => ({
        ...p,
        team: newGame.meta.supportsTeams
          ? idx % 2 === 0
            ? ('white' as const)
            : ('black' as const)
          : undefined,
      }));

      const prevVersion = room.version;
      room.gameId = newGame.meta.id;
      room.options = { ...newGame.defaultOptions, ...(options ?? {}) };
      room.players = combined;
      room.status = 'lobby';
      room.state = null;
      room.rngState = null;
      room.undoStack = [];
      room.activePlayerIds = [];
      room.kickVote = null;
      room.turnDeadlineAt = null;
      room.version = room.version + 1;
      room.updatedAt = Date.now();

      this.repo.saveRoom(room, { expectedVersion: prevVersion, replaceLog: [] });
      this.appendSystemChat(
        room.code,
        `Switched table to ${newGame.meta.name} — session standings preserved!`,
      );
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

  private promoteNextHostIfNeeded(room: RoomRecord): string | null {
    const currentHost = room.players.find((p) => p.id === room.hostId);
    if (currentHost && !currentHost.isBot && !currentHost.kicked) {
      return null;
    }
    const candidates = room.players.filter((p) => !p.isBot && !p.kicked);
    const connectedCandidate = candidates.find(
      (p) => this.presenceChecker?.(room.code, p.id) ?? false,
    );
    const nextHost = connectedCandidate ?? candidates[0];
    if (nextHost) {
      room.hostId = nextHost.id;
      return nextHost.name;
    }
    return null;
  }

  private appendSystemChat(code: string, text: string): void {
    this.repo.appendChat(code, 'public', 'system', 'Table', text, Date.now());
  }

  async stepOutToBot(code: string, playerId: string): Promise<RoomDetail> {
    return this.withLock(code, () => {
      const room = this.repo.getRoom(code);
      if (!room) throw new NotFoundError('Room not found');
      if (room.status !== 'playing') {
        throw new ConflictError('Can only hand seat to a bot while a game is playing');
      }
      const seat = room.players.find((p) => p.id === playerId);
      if (!seat || seat.isBot) {
        throw new ValidationError('Player is not actively controlling a human seat');
      }
      const prevVersion = room.version;
      const origName = seat.originalName ?? seat.name;
      seat.originalName = origName;
      seat.name = `${origName} (Bot)`;
      seat.isBot = true;
      seat.botTakeover = true;
      if (room.kickVote?.targetPlayerId === playerId) {
        room.kickVote = null;
      }
      const promoted = this.promoteNextHostIfNeeded(room);
      room.updatedAt = Date.now();
      this.repo.saveRoom(room, { expectedVersion: prevVersion });
      this.appendSystemChat(
        room.code,
        `${origName} stepped out — a bot is holding the seat.${promoted ? ` ${promoted} is now Host.` : ''}`,
      );
      if (room.players.some((p) => !p.isBot && !p.kicked)) {
        this.bots.scheduleOrRunSync(room.code);
      } else {
        this.bots.cancel(room.code);
      }
      this.onRoomChanged?.(room.code);
      return this.getRoomDetail(room.code, playerId)!;
    });
  }

  async setBotStandIn(
    code: string,
    hostId: string,
    targetPlayerId: string,
    enabled: boolean,
  ): Promise<RoomDetail> {
    return this.withLock(code, () => {
      const room = this.repo.getRoom(code);
      if (!room) throw new NotFoundError('Room not found');
      if (room.hostId !== hostId) {
        throw new ForbiddenError('Only host can manage bot stand-ins');
      }
      if (room.status !== 'playing') {
        throw new ConflictError('Bot stand-in is only available during an active game');
      }
      const seat = room.players.find((p) => p.id === targetPlayerId);
      if (!seat) throw new NotFoundError('Player not at table');

      const prevVersion = room.version;
      if (enabled) {
        if (seat.isBot) {
          return this.getRoomDetail(room.code, hostId)!;
        }
        const isOnline = this.presenceChecker?.(room.code, targetPlayerId) ?? false;
        if (isOnline) {
          throw new ConflictError('Cannot replace an online player without a vote');
        }
        const origName = seat.originalName ?? seat.name;
        seat.originalName = origName;
        seat.name = `${origName} (Bot)`;
        seat.isBot = true;
        seat.botTakeover = true;
        if (room.kickVote?.targetPlayerId === targetPlayerId) {
          room.kickVote = null;
        }
        room.updatedAt = Date.now();
        this.repo.saveRoom(room, { expectedVersion: prevVersion });
        this.appendSystemChat(room.code, `Bot stand-in enabled for offline player ${origName}.`);
        this.bots.scheduleOrRunSync(room.code);
      } else {
        if (!seat.botTakeover || seat.kicked) {
          throw new ForbiddenError('Only non-kicked bot stand-in seats can be restored');
        }
        this.bots.cancel(room.code);
        const origName = seat.originalName ?? seat.name.replace(/\s*\(Bot\)$/, '');
        seat.name = origName;
        seat.isBot = false;
        seat.botTakeover = false;
        room.updatedAt = Date.now();
        this.repo.saveRoom(room, { expectedVersion: prevVersion });
        this.appendSystemChat(room.code, `${origName}'s seat was restored to human control.`);
        this.bots.scheduleOrRunSync(room.code);
      }

      this.onRoomChanged?.(room.code);
      return this.getRoomDetail(room.code, hostId)!;
    });
  }

  async reclaimSeat(code: string, playerId: string): Promise<RoomDetail> {
    return this.withLock(code, () => {
      const room = this.repo.getRoom(code);
      if (!room) throw new NotFoundError('Room not found');
      const seat = room.players.find((p) => p.id === playerId);
      if (!seat) throw new NotFoundError('Player not at table');
      if (seat.kicked) {
        throw new ForbiddenError('You were voted out of this table');
      }
      if (!seat.botTakeover) {
        return this.getRoomDetail(room.code, playerId)!;
      }

      this.bots.cancel(room.code);
      const prevVersion = room.version;
      const origName = seat.originalName ?? seat.name.replace(/\s*\(Bot\)$/, '');
      seat.name = origName;
      seat.isBot = false;
      seat.botTakeover = false;
      room.updatedAt = Date.now();
      this.repo.saveRoom(room, { expectedVersion: prevVersion });
      this.appendSystemChat(room.code, `${origName} is back and reclaimed their seat.`);
      this.bots.scheduleOrRunSync(room.code);
      this.onRoomChanged?.(room.code);
      return this.getRoomDetail(room.code, playerId)!;
    });
  }

  async castKickVote(code: string, voterId: string, targetPlayerId: string): Promise<RoomDetail> {
    return this.withLock(code, () => {
      const room = this.repo.getRoom(code);
      if (!room) throw new NotFoundError('Room not found');
      if (voterId === targetPlayerId) {
        throw new ValidationError('You cannot vote yourself out — use Step Out instead');
      }
      const voter = room.players.find((p) => p.id === voterId);
      if (!voter || voter.isBot || voter.kicked) {
        throw new ForbiddenError('Only active human players can vote');
      }
      const target = room.players.find((p) => p.id === targetPlayerId);
      if (!target || target.isBot || target.kicked) {
        throw new ValidationError('Target is not an active human player');
      }

      const eligible = room.players.filter(
        (p) => !p.isBot && !p.kicked && p.id !== targetPlayerId,
      );
      const targetOnline = this.presenceChecker?.(room.code, targetPlayerId) ?? false;
      if (eligible.length === 1 && targetOnline) {
        throw new ConflictError('Cannot vote out the other player while they are online in a 2-player game');
      }
      const requiredVotes = eligible.length === 1 ? 1 : Math.floor(eligible.length / 2) + 1;
      const now = Date.now();

      let vote: KickVoteState | null = room.kickVote ?? null;
      if (vote && vote.targetPlayerId !== targetPlayerId) {
        if (now - vote.createdAt < 90_000) {
          throw new ConflictError('Another vote-out is currently active at this table');
        }
        vote = null;
      }

      if (!vote) {
        vote = {
          targetPlayerId,
          initiatedBy: voterId,
          voterIds: [voterId],
          requiredVotes,
          createdAt: now,
        };
      } else {
        const validSet = new Set(eligible.map((p) => p.id));
        const nextVoters = new Set(vote.voterIds.filter((id) => validSet.has(id)));
        nextVoters.add(voterId);
        vote = {
          ...vote,
          voterIds: Array.from(nextVoters),
          requiredVotes,
        };
      }

      const prevVersion = room.version;
      const origTargetName = target.originalName ?? target.name;

      if (vote.voterIds.length >= vote.requiredVotes) {
        room.kickVote = null;
        if (room.status === 'lobby') {
          room.players = room.players.filter((p) => p.id !== targetPlayerId);
          const promoted = this.promoteNextHostIfNeeded(room);
          room.updatedAt = now;
          this.repo.saveRoom(room, { expectedVersion: prevVersion });
          this.appendSystemChat(
            room.code,
            `${origTargetName} was voted out of the lobby.${promoted ? ` ${promoted} is now Host.` : ''}`,
          );
        } else {
          target.originalName = origTargetName;
          target.name = `${origTargetName} (Bot)`;
          target.isBot = true;
          target.botTakeover = true;
          target.kicked = true;
          const promoted = this.promoteNextHostIfNeeded(room);
          room.updatedAt = now;
          this.repo.saveRoom(room, { expectedVersion: prevVersion });
          this.appendSystemChat(
            room.code,
            `${origTargetName} was voted out and replaced by a bot.${promoted ? ` ${promoted} is now Host.` : ''}`,
          );
          if (room.players.some((p) => !p.isBot && !p.kicked)) {
            this.bots.scheduleOrRunSync(room.code);
          } else {
            this.bots.cancel(room.code);
          }
        }
      } else {
        room.kickVote = vote;
        room.updatedAt = now;
        this.repo.saveRoom(room, { expectedVersion: prevVersion });
        this.appendSystemChat(
          room.code,
          `${voter.name} voted to replace ${origTargetName} with a bot (${vote.voterIds.length}/${vote.requiredVotes}).`,
        );
      }

      this.onRoomChanged?.(room.code);
      return this.getRoomDetail(room.code, voterId)!;
    });
  }

  async cancelKickVote(code: string, requesterId: string): Promise<RoomDetail> {
    return this.withLock(code, () => {
      const room = this.repo.getRoom(code);
      if (!room) throw new NotFoundError('Room not found');
      if (!room.kickVote) return this.getRoomDetail(room.code, requesterId)!;
      if (room.kickVote.initiatedBy !== requesterId && room.hostId !== requesterId) {
        throw new ForbiddenError('Only the vote initiator or host can cancel the vote');
      }
      const prevVersion = room.version;
      room.kickVote = null;
      room.updatedAt = Date.now();
      this.repo.saveRoom(room, { expectedVersion: prevVersion });
      this.onRoomChanged?.(room.code);
      return this.getRoomDetail(room.code, requesterId)!;
    });
  }

  async transferHost(code: string, requesterId: string, targetPlayerId: string): Promise<RoomDetail> {
    return this.withLock(code, () => {
      const room = this.repo.getRoom(code);
      if (!room) throw new NotFoundError('Room not found');
      const target = room.players.find((p) => p.id === targetPlayerId);
      if (!target || target.isBot || target.kicked) {
        throw new ValidationError('Target must be an active human player');
      }

      const hostOnline = this.presenceChecker?.(room.code, room.hostId) ?? false;
      const isHostTransfer = room.hostId === requesterId;
      const isOfflineClaim =
        !hostOnline && targetPlayerId === requesterId && !room.players.find((p) => p.id === requesterId)?.isBot;

      if (!isHostTransfer && !isOfflineClaim) {
        throw new ForbiddenError('Only the host can transfer host (or claim when host is offline)');
      }

      const prevVersion = room.version;
      room.hostId = target.id;
      room.updatedAt = Date.now();
      this.repo.saveRoom(room, { expectedVersion: prevVersion });
      this.appendSystemChat(room.code, `${target.name} is now the table host.`);
      this.onRoomChanged?.(room.code);
      return this.getRoomDetail(room.code, requesterId)!;
    });
  }

  ensureBotsScheduled(code: string): void {
    this.bots.ensureScheduled(code);
  }
}
