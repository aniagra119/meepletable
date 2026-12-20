import type { DatabaseSync } from 'node:sqlite';
import type {
  ActionLogEntry,
  BotDifficulty,
  ChatMessage,
  KickVoteState,
  PlayerSeat,
  RoomMode,
  RoomStatus,
  SessionStanding,
  UndoSnapshot,
} from '@meepletable/engine';
import { ConflictError } from '../errors.js';

export interface GuestRow {
  id: string;
  tokenHash: string;
  recoveryCode: string;
  name: string;
  avatar: string;
  color: string;
  createdAt: number;
}

export interface ActivityGuestSummary {
  id: string;
  name: string;
  avatar: string;
  color: string;
  createdAt: number;
  lastSeenAt: number;
  activeTables: number;
}

export interface ActivityLiveTableSummary {
  gameId: string;
  status: RoomStatus;
  mode: RoomMode;
  updatedAt: number;
  humanPlayers: Array<{ name: string; avatar: string }>;
  botCount: number;
}

export interface RoomRecord {
  code: string;
  gameId: string;
  hostId: string;
  mode: RoomMode;
  status: RoomStatus;
  options: Record<string, unknown>;
  allowUndo: boolean;
  botDifficulty?: BotDifficulty;
  turnTimeoutHours: number | null;
  webhookUrl: string | null;
  state: unknown | null;
  rngState: number | null;
  version: number;
  undoStack: Array<UndoSnapshot<unknown>>;
  activePlayerIds: string[];
  turnDeadlineAt: number | null;
  kickVote?: KickVoteState | null;
  sessionStandings?: SessionStanding[];
  createdAt: number;
  updatedAt: number;
  players: PlayerSeat[];
}

export interface PruneOptions {
  now?: number;
  protectedRoomCodes?: ReadonlySet<string>;
  lobbyTtlMs?: number;             // default 30m
  playingTtlMs?: number;           // default 2h (empty live games)
  asyncPlayingTtlMs?: number;      // default 14d (async turn-based games)
  abandonedNoHumansTtlMs?: number; // default 10m (playing games with 0 active humans)
  finishedTtlMs?: number;          // default 24h
  maxRooms?: number;               // default 500 (FIFO cap)
  orphanGuestTtlMs?: number;       // default 90d
  runMaintenance?: boolean;        // default true (wal_checkpoint + optimize if rows deleted)
}

export interface PruneResult {
  deletedByTtl: number;
  deletedByFifo: number;
  deletedGuests: number;
}

export interface SaveRoomOptions {
  expectedVersion?: number;
  appendLog?: ActionLogEntry;
  replaceLog?: readonly ActionLogEntry[];
}

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export class Repository {
  constructor(private readonly db: DatabaseSync) {}

  createGuest(row: GuestRow): void {
    this.db
      .prepare(
        `INSERT INTO guests (id, token_hash, recovery_code, name, avatar, color, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(row.id, row.tokenHash, row.recoveryCode, row.name, row.avatar, row.color, row.createdAt);
  }

  findGuestByTokenHash(tokenHash: string): GuestRow | null {
    const r = this.db
      .prepare(
        `SELECT id, token_hash, recovery_code, name, avatar, color, created_at
         FROM guests WHERE token_hash = ?`,
      )
      .get(tokenHash) as Record<string, unknown> | undefined;
    return r ? this.mapGuest(r) : null;
  }

  findGuestByRecoveryCode(code: string): GuestRow | null {
    const r = this.db
      .prepare(
        `SELECT id, token_hash, recovery_code, name, avatar, color, created_at
         FROM guests WHERE recovery_code = ?`,
      )
      .get(code.toUpperCase().trim()) as Record<string, unknown> | undefined;
    return r ? this.mapGuest(r) : null;
  }

  updateGuestToken(guestId: string, newTokenHash: string): void {
    this.db
      .prepare(`UPDATE guests SET token_hash = ? WHERE id = ?`)
      .run(newTokenHash, guestId);
  }

  updateGuestProfile(guestId: string, name: string, avatar: string, color: string): void {
    this.db
      .prepare(`UPDATE guests SET name = ?, avatar = ?, color = ? WHERE id = ?`)
      .run(name, avatar, color, guestId);
  }

  private mapGuest(r: Record<string, unknown>): GuestRow {
    return {
      id: String(r.id),
      tokenHash: String(r.token_hash),
      recoveryCode: String(r.recovery_code),
      name: String(r.name),
      avatar: String(r.avatar),
      color: String(r.color),
      createdAt: Number(r.created_at),
    };
  }

  saveRoom(room: RoomRecord, opts?: SaveRoomOptions): void {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const optionsJson = JSON.stringify(room.options);
      const stateJson = room.state !== null ? JSON.stringify(room.state) : null;
      const undoStackJson = JSON.stringify(room.undoStack);
      const activeIdsJson = JSON.stringify(room.activePlayerIds);
      const botDifficulty = room.botDifficulty ?? 'tactical';
      const kickVoteJson = room.kickVote ? JSON.stringify(room.kickVote) : null;
      const sessionStandingsJson = JSON.stringify(room.sessionStandings ?? []);

      if (opts?.expectedVersion !== undefined) {
        const info = this.db
          .prepare(
            `UPDATE rooms SET
              game_id = ?,
              host_id = ?,
              mode = ?,
              status = ?,
              options_json = ?,
              allow_undo = ?,
              bot_difficulty = ?,
              turn_timeout_hours = ?,
              webhook_url = ?,
              state_json = ?,
              rng_state = ?,
              version = ?,
              undo_stack_json = ?,
              active_player_ids_json = ?,
              turn_deadline_at = ?,
              kick_vote_json = ?,
              session_standings_json = ?,
              updated_at = ?
             WHERE code = ? AND version = ?`,
          )
          .run(
            room.gameId,
            room.hostId,
            room.mode,
            room.status,
            optionsJson,
            room.allowUndo ? 1 : 0,
            botDifficulty,
            room.turnTimeoutHours,
            room.webhookUrl,
            stateJson,
            room.rngState,
            room.version,
            undoStackJson,
            activeIdsJson,
            room.turnDeadlineAt,
            kickVoteJson,
            sessionStandingsJson,
            room.updatedAt,
            room.code,
            opts.expectedVersion,
          );
        if (Number(info.changes ?? 0) !== 1) {
          throw new ConflictError('Concurrent room state modification detected — please sync');
        }
      } else {
        this.db
          .prepare(
            `INSERT INTO rooms (
              code, game_id, host_id, mode, status, options_json, allow_undo,
              bot_difficulty, turn_timeout_hours, webhook_url, state_json, rng_state, version,
              undo_stack_json, active_player_ids_json, turn_deadline_at, kick_vote_json,
              session_standings_json, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(code) DO UPDATE SET
              game_id = excluded.game_id,
              host_id = excluded.host_id,
              mode = excluded.mode,
              status = excluded.status,
              options_json = excluded.options_json,
              allow_undo = excluded.allow_undo,
              bot_difficulty = excluded.bot_difficulty,
              turn_timeout_hours = excluded.turn_timeout_hours,
              webhook_url = excluded.webhook_url,
              state_json = excluded.state_json,
              rng_state = excluded.rng_state,
              version = excluded.version,
              undo_stack_json = excluded.undo_stack_json,
              active_player_ids_json = excluded.active_player_ids_json,
              turn_deadline_at = excluded.turn_deadline_at,
              kick_vote_json = excluded.kick_vote_json,
              session_standings_json = excluded.session_standings_json,
              updated_at = excluded.updated_at`,
          )
          .run(
            room.code,
            room.gameId,
            room.hostId,
            room.mode,
            room.status,
            optionsJson,
            room.allowUndo ? 1 : 0,
            botDifficulty,
            room.turnTimeoutHours,
            room.webhookUrl,
            stateJson,
            room.rngState,
            room.version,
            undoStackJson,
            activeIdsJson,
            room.turnDeadlineAt,
            kickVoteJson,
            sessionStandingsJson,
            room.createdAt,
            room.updatedAt,
          );
      }

      this.db.prepare(`DELETE FROM room_players WHERE room_code = ?`).run(room.code);
      const insertSeat = this.db.prepare(
        `INSERT INTO room_players (
          room_code, player_id, seat_index, name, avatar, color, is_bot, team, ready,
          bot_takeover, kicked, original_name
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      room.players.forEach((p, idx) => {
        insertSeat.run(
          room.code,
          p.id,
          idx,
          p.name,
          p.avatar,
          p.color,
          p.isBot ? 1 : 0,
          p.team ?? null,
          1,
          p.botTakeover ? 1 : 0,
          p.kicked ? 1 : 0,
          p.originalName ?? null,
        );
      });

      if (opts?.replaceLog !== undefined) {
        this.db.prepare(`DELETE FROM action_log WHERE room_code = ?`).run(room.code);
        const logStmt = this.db.prepare(
          `INSERT INTO action_log (room_code, seq, player_id, summary, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        );
        for (const e of opts.replaceLog) {
          logStmt.run(room.code, e.seq, e.playerId, e.summary, e.timestamp);
        }
      } else if (opts?.appendLog) {
        this.db
          .prepare(
            `INSERT INTO action_log (room_code, seq, player_id, summary, created_at)
             VALUES (?, ?, ?, ?, ?)`,
          )
          .run(
            room.code,
            opts.appendLog.seq,
            opts.appendLog.playerId,
            opts.appendLog.summary,
            opts.appendLog.timestamp,
          );
      }

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  getRoom(code: string): RoomRecord | null {
    const r = this.db
      .prepare(`SELECT * FROM rooms WHERE code = ?`)
      .get(code.toUpperCase()) as Record<string, unknown> | undefined;
    if (!r) return null;

    const seats = this.db
      .prepare(`SELECT * FROM room_players WHERE room_code = ? ORDER BY seat_index ASC`)
      .all(String(r.code)) as Array<Record<string, unknown>>;

    return {
      code: String(r.code),
      gameId: String(r.game_id),
      hostId: String(r.host_id),
      mode: String(r.mode) as RoomMode,
      status: String(r.status) as RoomStatus,
      options: JSON.parse(String(r.options_json)) as Record<string, unknown>,
      allowUndo: Number(r.allow_undo) === 1,
      botDifficulty: (String(r.bot_difficulty ?? 'tactical') === 'chill'
        ? 'chill'
        : 'tactical') as BotDifficulty,
      turnTimeoutHours: r.turn_timeout_hours !== null ? Number(r.turn_timeout_hours) : null,
      webhookUrl: r.webhook_url !== null ? String(r.webhook_url) : null,
      state: r.state_json !== null ? JSON.parse(String(r.state_json)) : null,
      rngState: r.rng_state !== null ? Number(r.rng_state) : null,
      version: Number(r.version),
      undoStack: JSON.parse(String(r.undo_stack_json)) as Array<UndoSnapshot<unknown>>,
      activePlayerIds: JSON.parse(String(r.active_player_ids_json)) as string[],
      turnDeadlineAt: r.turn_deadline_at !== null ? Number(r.turn_deadline_at) : null,
      kickVote: r.kick_vote_json
        ? (JSON.parse(String(r.kick_vote_json)) as KickVoteState)
        : null,
      sessionStandings: r.session_standings_json
        ? (JSON.parse(String(r.session_standings_json)) as SessionStanding[])
        : [],
      createdAt: Number(r.created_at),
      updatedAt: Number(r.updated_at),
      players: seats.map((s) => ({
        id: String(s.player_id),
        name: String(s.name),
        avatar: String(s.avatar),
        color: String(s.color),
        isBot: Number(s.is_bot) === 1,
        connected: false,
        team: s.team ? (String(s.team) as 'white' | 'black') : undefined,
        botTakeover: Number(s.bot_takeover ?? 0) === 1 || undefined,
        kicked: Number(s.kicked ?? 0) === 1 || undefined,
        originalName: s.original_name ? String(s.original_name) : undefined,
      })),
    };
  }

  listRoomsForPlayer(playerId: string): RoomRecord[] {
    const rows = this.db
      .prepare(
        `SELECT r.code FROM rooms r
         INNER JOIN room_players rp ON rp.room_code = r.code
         WHERE rp.player_id = ?
         ORDER BY r.updated_at DESC
         LIMIT 50`,
      )
      .all(playerId) as Array<{ code: string }>;
    const out: RoomRecord[] = [];
    for (const row of rows) {
      const full = this.getRoom(row.code);
      if (full) out.push(full);
    }
    return out;
  }

  replaceLog(roomCode: string, entries: readonly ActionLogEntry[]): void {
    this.db.exec('BEGIN');
    try {
      this.db.prepare(`DELETE FROM action_log WHERE room_code = ?`).run(roomCode);
      const stmt = this.db.prepare(
        `INSERT INTO action_log (room_code, seq, player_id, summary, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      );
      for (const e of entries) {
        stmt.run(roomCode, e.seq, e.playerId, e.summary, e.timestamp);
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  appendLog(roomCode: string, entry: ActionLogEntry): void {
    this.db
      .prepare(
        `INSERT INTO action_log (room_code, seq, player_id, summary, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(roomCode, entry.seq, entry.playerId, entry.summary, entry.timestamp);
  }

  getLog(roomCode: string, limit = 100): ActionLogEntry[] {
    const rows = this.db
      .prepare(
        `SELECT seq, player_id, summary, created_at
         FROM action_log WHERE room_code = ?
         ORDER BY seq DESC LIMIT ?`,
      )
      .all(roomCode, limit) as Array<Record<string, unknown>>;
    return rows
      .map((r) => ({
        seq: Number(r.seq),
        playerId: String(r.player_id),
        summary: String(r.summary),
        timestamp: Number(r.created_at),
      }))
      .reverse();
  }

  appendChat(
    roomCode: string,
    channel: string,
    playerId: string,
    playerName: string,
    text: string,
    timestamp: number,
  ): ChatMessage {
    const res = this.db
      .prepare(
        `INSERT INTO chat_messages (room_code, channel, player_id, player_name, text, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(roomCode, channel, playerId, playerName, text, timestamp);
    return {
      id: Number(res.lastInsertRowid),
      channel,
      playerId,
      playerName,
      text,
      timestamp,
    };
  }

  getChat(roomCode: string, allowedChannels: string[], limit = 100): ChatMessage[] {
    const placeholders = allowedChannels.map(() => '?').join(', ');
    const rows = this.db
      .prepare(
        `SELECT id, channel, player_id, player_name, text, created_at
         FROM chat_messages
         WHERE room_code = ? AND channel IN (${placeholders})
         ORDER BY id DESC LIMIT ?`,
      )
      .all(roomCode, ...allowedChannels, limit) as Array<Record<string, unknown>>;
    return rows
      .map((r) => ({
        id: Number(r.id),
        channel: String(r.channel),
        playerId: String(r.player_id),
        playerName: String(r.player_name),
        text: String(r.text),
        timestamp: Number(r.created_at),
      }))
      .reverse();
  }

  deleteRoom(code: string): boolean {
    const info = this.db.prepare(`DELETE FROM rooms WHERE code = ?`).run(code.toUpperCase());
    return Number(info.changes ?? 0) > 0;
  }

  pruneData(opts: PruneOptions = {}): PruneResult {
    const now = opts.now ?? Date.now();
    const protectedCodes = opts.protectedRoomCodes ?? new Set<string>();
    const lobbyCutoff = now - (opts.lobbyTtlMs ?? 30 * 60 * 1000);
    const livePlayingCutoff = now - (opts.playingTtlMs ?? 2 * HOUR_MS);
    const asyncPlayingCutoff = now - (opts.asyncPlayingTtlMs ?? 14 * DAY_MS);
    const abandonedNoHumansCutoff = now - (opts.abandonedNoHumansTtlMs ?? 10 * 60 * 1000);
    const finishedCutoff = now - (opts.finishedTtlMs ?? 24 * HOUR_MS);
    const maxRooms = opts.maxRooms ?? 500;
    const orphanGuestCutoff = now - (opts.orphanGuestTtlMs ?? 90 * DAY_MS);

    let deletedByTtl = 0;
    let deletedByFifo = 0;
    let deletedGuests = 0;

    this.db.exec('BEGIN');
    try {
      const ttlRows = this.db
        .prepare(
          `SELECT code FROM rooms
           WHERE (status = 'lobby' AND updated_at < ?)
              OR (status = 'playing' AND mode = 'live' AND updated_at < ?)
              OR (status = 'playing' AND mode != 'live' AND updated_at < ?)
              OR (status = 'playing' AND updated_at < ? AND NOT EXISTS (
                SELECT 1 FROM room_players rp
                WHERE rp.room_code = rooms.code AND rp.is_bot = 0 AND rp.kicked = 0
              ))
              OR (status = 'finished' AND updated_at < ?)`,
        )
        .all(
          lobbyCutoff,
          livePlayingCutoff,
          asyncPlayingCutoff,
          abandonedNoHumansCutoff,
          finishedCutoff,
        ) as Array<{ code: string }>;

      const deleteRoom = this.db.prepare(`DELETE FROM rooms WHERE code = ?`);
      for (const row of ttlRows) {
        if (protectedCodes.has(row.code)) continue;
        const info = deleteRoom.run(row.code);
        deletedByTtl += Number(info.changes ?? 0);
      }

      const remainingRows = this.db
        .prepare(
          `SELECT code FROM rooms
           ORDER BY CASE status WHEN 'finished' THEN 0 WHEN 'lobby' THEN 1 ELSE 2 END ASC,
                    updated_at ASC`,
        )
        .all() as Array<{ code: string }>;

      if (remainingRows.length > maxRooms) {
        let excess = remainingRows.length - maxRooms;
        for (const row of remainingRows) {
          if (excess <= 0) break;
          if (protectedCodes.has(row.code)) continue;
          const info = deleteRoom.run(row.code);
          if (Number(info.changes ?? 0) > 0) {
            deletedByFifo += 1;
            excess -= 1;
          }
        }
      }

      const guestInfo = this.db
        .prepare(
          `DELETE FROM guests
           WHERE created_at < ?
             AND NOT EXISTS (SELECT 1 FROM room_players rp WHERE rp.player_id = guests.id)
             AND NOT EXISTS (SELECT 1 FROM rooms r WHERE r.host_id = guests.id)`,
        )
        .run(orphanGuestCutoff);
      deletedGuests = Number(guestInfo.changes ?? 0);

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    if (deletedByTtl + deletedByFifo + deletedGuests > 0 && opts.runMaintenance !== false) {
      try {
        this.db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
        this.db.exec('PRAGMA optimize;');
      } catch {
        // Ignore on :memory: databases or read-only WAL conditions
      }
    }

    return { deletedByTtl, deletedByFifo, deletedGuests };
  }

  getActivitySummary(limit = 40): {
    totalGuests: number;
    recentGuests: ActivityGuestSummary[];
    liveTables: ActivityLiveTableSummary[];
  } {
    const bounded = Math.max(1, Math.min(100, limit));
    const countRow = this.db.prepare(`SELECT COUNT(*) AS cnt FROM guests`).get() as
      | { cnt?: number }
      | undefined;
    const totalGuests = Number(countRow?.cnt ?? 0);

    const guestRows = this.db
      .prepare(
        `SELECT g.id, g.name, g.avatar, g.color, g.created_at,
                COALESCE(MAX(r.updated_at), g.created_at) AS last_seen_at,
                COUNT(DISTINCT CASE WHEN r.status IN ('lobby', 'playing') THEN r.code END) AS active_tables
         FROM guests g
         LEFT JOIN room_players rp ON rp.player_id = g.id AND rp.is_bot = 0
         LEFT JOIN rooms r ON r.code = rp.room_code
         GROUP BY g.id
         ORDER BY last_seen_at DESC
         LIMIT ?`,
      )
      .all(bounded) as Array<Record<string, unknown>>;

    const recentGuests: ActivityGuestSummary[] = guestRows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      avatar: String(r.avatar),
      color: String(r.color),
      createdAt: Number(r.created_at),
      lastSeenAt: Number(r.last_seen_at),
      activeTables: Number(r.active_tables ?? 0),
    }));

    const roomRows = this.db
      .prepare(
        `SELECT code, game_id, status, mode, updated_at
         FROM rooms
         WHERE status IN ('lobby', 'playing')
         ORDER BY updated_at DESC
         LIMIT 20`,
      )
      .all() as Array<Record<string, unknown>>;

    const seatsStmt = this.db.prepare(
      `SELECT name, avatar, is_bot FROM room_players WHERE room_code = ? AND kicked = 0 ORDER BY seat_index ASC`,
    );

    const liveTables: ActivityLiveTableSummary[] = roomRows.map((r) => {
      const seatRows = seatsStmt.all(String(r.code)) as Array<Record<string, unknown>>;
      const humanPlayers: Array<{ name: string; avatar: string }> = [];
      let botCount = 0;
      for (const s of seatRows) {
        if (Number(s.is_bot)) {
          botCount += 1;
        } else {
          humanPlayers.push({ name: String(s.name), avatar: String(s.avatar) });
        }
      }
      return {
        gameId: String(r.game_id),
        status: String(r.status) as RoomStatus,
        mode: String(r.mode) as RoomMode,
        updatedAt: Number(r.updated_at),
        humanPlayers,
        botCount,
      };
    });

    return { totalGuests, recentGuests, liveTables };
  }
}
