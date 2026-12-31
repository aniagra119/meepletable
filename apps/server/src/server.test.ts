import { mkdtempSync, rmSync } from 'node:fs';
import type { IncomingMessage } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import WebSocket from 'ws';
import { GameRunner, makeVoiceDmChannel, type ServerMessage } from '@meepletable/engine';
import { createDefaultRegistry } from '@meepletable/games';
import { createServer, type ServerContext } from './app.js';
import { openDatabase } from './db/schema.js';
import { Repository } from './db/repository.js';
import { ConflictError } from './errors.js';
import { extractClientIp } from './services/wsHub.js';

const cleanups: Array<() => Promise<void> | void> = [];

afterEach(async () => {
  while (cleanups.length > 0) {
    const fn = cleanups.pop()!;
    await fn();
  }
});

function nextWsMessage(ws: WebSocket, predicate: (m: ServerMessage) => boolean): Promise<ServerMessage> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('WS timeout')), 4000);
    const onMsg = (raw: WebSocket.RawData) => {
      const msg = JSON.parse(raw.toString()) as ServerMessage;
      if (predicate(msg)) {
        clearTimeout(timer);
        ws.off('message', onMsg);
        resolve(msg);
      }
    };
    ws.on('message', onMsg);
  });
}

describe('MeepleTable Server Integration', () => {
  it('supports zero-friction guests, room lifecycle, per-socket WS masking, bots, and SQLite reload', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'meepletable-test-'));
    const dbPath = join(dir, 'test.sqlite');
    cleanups.push(() => rmSync(dir, { recursive: true, force: true }));

    let ctx: ServerContext = await createServer({ dbPath, botDelayMs: 0 });
    await ctx.app.listen({ port: 0, host: '127.0.0.1' });
    const addr = ctx.app.server.address();
    if (!addr || typeof addr === 'string') throw new Error('Expected address object');
    const base = `http://127.0.0.1:${addr.port}`;
    const wsBase = `ws://127.0.0.1:${addr.port}`;

    // 1. Create two zero-friction guests
    const g1Res = await fetch(`${base}/api/guest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Alice', avatar: '🦊' }),
    });
    expect(g1Res.status).toBe(201);
    const g1 = (await g1Res.json()) as { token: string; profile: { id: string; recoveryCode: string } };

    const g2Res = await fetch(`${base}/api/guest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Bob', avatar: '🐻' }),
    });
    const g2 = (await g2Res.json()) as { token: string; profile: { id: string } };

    // Verify all 8 games listed
    const gamesRes = await fetch(`${base}/api/games`);
    const gamesData = (await gamesRes.json()) as { games: Array<{ id: string }> };
    expect(gamesData.games).toHaveLength(11);

    // 2. Create a Skull King async room & join as Bob
    const createRes = await fetch(`${base}/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g1.token}` },
      body: JSON.stringify({ gameId: 'skull-king', mode: 'async' }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { room: { code: string } };
    const code = created.room.code;

    const joinRes = await fetch(`${base}/api/rooms/${code}/join`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${g2.token}` },
    });
    expect(joinRes.status).toBe(200);

    // 3. Connect both via WebSocket & verify masked state on start
    const ws1 = new WebSocket(`${wsBase}/ws?room=${code}&token=${g1.token}`);
    const ws2 = new WebSocket(`${wsBase}/ws?room=${code}&token=${g2.token}`);
    cleanups.push(() => {
      ws1.close();
      ws2.close();
    });

    await Promise.all([
      nextWsMessage(ws1, (m) => m.type === 'room_state'),
      nextWsMessage(ws2, (m) => m.type === 'room_state'),
    ]);

    const p1PlayMsg = nextWsMessage(
      ws1,
      (m) => m.type === 'room_state' && m.room.status === 'playing',
    );
    const p2PlayMsg = nextWsMessage(
      ws2,
      (m) => m.type === 'room_state' && m.room.status === 'playing',
    );

    const startRes = await fetch(`${base}/api/rooms/${code}/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g1.token}` },
      body: JSON.stringify({ seed: 555 }),
    });
    expect(startRes.status).toBe(200);

    const [m1, m2] = await Promise.all([p1PlayMsg, p2PlayMsg]);
    if (m1.type !== 'room_state' || m2.type !== 'room_state') throw new Error('Expected room_state');

    const v1 = m1.room.view as { players: Array<{ id: string; hand: unknown }> };
    const v2 = m2.room.view as { players: Array<{ id: string; hand: unknown }> };

    // Each socket sees ONLY its own hand!
    expect(v1.players.find((p) => p.id === g1.profile.id)!.hand).not.toBeNull();
    expect(v1.players.find((p) => p.id === g2.profile.id)!.hand).toBeNull();
    expect(v2.players.find((p) => p.id === g2.profile.id)!.hand).not.toBeNull();
    expect(v2.players.find((p) => p.id === g1.profile.id)!.hand).toBeNull();

    // Check /api/me/tables reports isYourTurn
    const tablesRes = await fetch(`${base}/api/me/tables`, {
      headers: { Authorization: `Bearer ${g1.token}` },
    });
    const tablesData = (await tablesRes.json()) as {
      tables: Array<{ code: string; isYourTurn: boolean }>;
    };
    expect(tablesData.tables[0]!.code).toBe(code);
    expect(tablesData.tables[0]!.isYourTurn).toBe(true);

    // Alice submits secret bid via WS; Bob shouldn't see Alice's bid!
    const bobAfterBid = nextWsMessage(
      ws2,
      (m) =>
        m.type === 'room_state' &&
        (m.room.view as { players: Array<{ id: string; hasBid: boolean }> }).players.some(
          (p) => p.id === g1.profile.id && p.hasBid,
        ),
    );
    ws1.send(JSON.stringify({ type: 'action', action: { type: 'SUBMIT_BID', bid: 1 } }));
    const bobSeen = await bobAfterBid;
    if (bobSeen.type !== 'room_state') throw new Error('Expected room_state');
    const aliceInBob = (
      bobSeen.room.view as { players: Array<{ id: string; bid: number | null }> }
    ).players.find((p) => p.id === g1.profile.id)!;
    expect(aliceInBob.bid).toBeNull();

    // 4. Close server and reopen from same SQLite file -> state persists & recovery PIN works!
    ws1.close();
    ws2.close();
    await ctx.close();

    ctx = await createServer({ dbPath, botDelayMs: 0 });
    await ctx.app.listen({ port: 0, host: '127.0.0.1' });
    cleanups.push(() => ctx.close());
    const addr2 = ctx.app.server.address();
    if (!addr2 || typeof addr2 === 'string') throw new Error('Expected address object');
    const base2 = `http://127.0.0.1:${addr2.port}`;

    const recRes = await fetch(`${base2}/api/guest/recover`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recoveryCode: g1.profile.recoveryCode }),
    });
    expect(recRes.status).toBe(200);
    const rec = (await recRes.json()) as { token: string };

    const reloadedRes = await fetch(`${base2}/api/rooms/${code}`, {
      headers: { Authorization: `Bearer ${rec.token}` },
    });
    const reloaded = (await reloadedRes.json()) as {
      room: { status: string; players: Array<{ id: string }> };
    };
    expect(reloaded.room.status).toBe('playing');
    expect(reloaded.room.players).toHaveLength(2);
  });

  it('prunes expired rooms by TTL, respects protected rooms, enforces FIFO maxRooms, and drops old orphan guests', () => {
    const dir = mkdtempSync(join(tmpdir(), 'meepletable-prune-'));
    const dbPath = join(dir, 'prune.sqlite');
    cleanups.push(() => rmSync(dir, { recursive: true, force: true }));

    const db = openDatabase(dbPath);
    cleanups.push(() => db.close());
    const repo = new Repository(db);

    const now = 1_800_000_000_000;
    const H = 60 * 60 * 1000;
    const D = 24 * H;

    repo.createGuest({ id: 'g-old-orphan', tokenHash: 'h1', recoveryCode: 'R1', name: 'Old', avatar: 'A', color: '#000', createdAt: now - 95 * D });
    repo.createGuest({ id: 'g-old-active', tokenHash: 'h2', recoveryCode: 'R2', name: 'Act', avatar: 'B', color: '#111', createdAt: now - 95 * D });
    repo.createGuest({ id: 'g-fresh', tokenHash: 'h3', recoveryCode: 'R3', name: 'New', avatar: 'C', color: '#222', createdAt: now - 5 * D });

    const makeRoom = (
      code: string,
      status: 'lobby' | 'playing' | 'finished',
      updatedAt: number,
      hostId: string,
      opts?: { mode?: 'live' | 'async'; allBots?: boolean },
    ) => {
      repo.saveRoom({
        code,
        gameId: 'jungo',
        hostId,
        mode: opts?.mode ?? 'live',
        status,
        options: {},
        allowUndo: true,
        turnTimeoutHours: null,
        webhookUrl: null,
        state: null,
        rngState: null,
        version: 1,
        undoStack: [],
        activePlayerIds: [],
        turnDeadlineAt: null,
        createdAt: updatedAt,
        updatedAt,
        players: [
          {
            id: hostId,
            name: hostId,
            avatar: 'A',
            color: '#000',
            isBot: Boolean(opts?.allBots),
            connected: false,
          },
        ],
      });
      repo.appendLog(code, { seq: 1, playerId: hostId, summary: 'init', timestamp: updatedAt });
      repo.appendChat(code, 'public', hostId, 'Host', 'hi', updatedAt);
    };

    const M = 60 * 1000;
    makeRoom('LOBOLD', 'lobby', now - 31 * M, 'g-fresh');
    makeRoom('LOBPRO', 'lobby', now - 31 * M, 'g-old-active'); // protected
    makeRoom('PLYOLD', 'playing', now - 3 * H, 'g-fresh'); // live empty > 2h
    makeRoom('PLYBOT', 'playing', now - 11 * M, 'g-fresh', { allBots: true }); // no humans > 10m
    makeRoom('PLYASY', 'playing', now - 3 * H, 'g-fresh', { mode: 'async' }); // async kept (<14d)
    makeRoom('FINOLD', 'finished', now - 25 * H, 'g-fresh'); // finished > 24h
    makeRoom('FINNEW', 'finished', now - 2 * H, 'g-fresh'); // evicted by FIFO first
    makeRoom('PLYNEW', 'playing', now - 1 * H, 'g-fresh');
    makeRoom('LOBNEW', 'lobby', now - 10 * M, 'g-fresh');

    const res = repo.pruneData({
      now,
      protectedRoomCodes: new Set(['LOBPRO']),
      maxRooms: 4, // LOBPRO (protected) + FINNEW (evicted by FIFO) + PLYASY + PLYNEW + LOBNEW -> keep 4
      runMaintenance: false,
    });

    expect(res.deletedByTtl).toBe(4); // LOBOLD, PLYOLD, PLYBOT, FINOLD
    expect(res.deletedByFifo).toBe(1); // FINNEW evicted first among remaining non-protected
    expect(res.deletedGuests).toBe(1); // g-old-orphan only

    expect(repo.getRoom('LOBOLD')).toBeNull();
    expect(repo.getRoom('PLYOLD')).toBeNull();
    expect(repo.getRoom('PLYBOT')).toBeNull();
    expect(repo.getRoom('FINOLD')).toBeNull();
    expect(repo.getRoom('FINNEW')).toBeNull();
    expect(repo.getRoom('LOBPRO')).not.toBeNull();
    expect(repo.getRoom('PLYASY')).not.toBeNull();
    expect(repo.getRoom('PLYNEW')).not.toBeNull();
    expect(repo.getRoom('LOBNEW')).not.toBeNull();
    expect(repo.getLog('LOBOLD')).toHaveLength(0);
    expect(repo.findGuestByTokenHash('h1')).toBeNull();
    expect(repo.findGuestByTokenHash('h2')).not.toBeNull();
    expect(repo.findGuestByTokenHash('h3')).not.toBeNull();
  });

  it('enforces per-IP rate limiting and blocks SSRF webhook URLs', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'meepletable-sec-'));
    const dbPath = join(dir, 'sec.sqlite');
    cleanups.push(() => rmSync(dir, { recursive: true, force: true }));

    const ctx = await createServer({ dbPath, botDelayMs: 0, rateLimit: true });
    cleanups.push(() => ctx.close());
    await ctx.app.listen({ port: 0, host: '127.0.0.1' });
    const addr = ctx.app.server.address();
    if (!addr || typeof addr === 'string') throw new Error('Expected address object');
    const base = `http://127.0.0.1:${addr.port}`;

    let lastToken = '';
    for (let i = 0; i < 15; i++) {
      const r = await fetch(`${base}/api/guest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: `Player ${i}` }),
      });
      expect(r.status).toBe(201);
      lastToken = ((await r.json()) as { token: string }).token;
    }

    const blocked = await fetch(`${base}/api/guest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Spammer' }),
    });
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get('retry-after'))).toBeGreaterThanOrEqual(1);

    const ssrf = await fetch(`${base}/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${lastToken}` },
      body: JSON.stringify({
        gameId: 'jungo',
        mode: 'async',
        webhookUrl: 'http://169.254.169.254/latest/meta-data/',
      }),
    });
    expect(ssrf.status).toBe(400);
  });

  it('enforces unique player symbols and colors per room across join, updateSeat, bots, start, and rematch', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'meepletable-symbols-'));
    const dbPath = join(dir, 'symbols.sqlite');
    cleanups.push(() => rmSync(dir, { recursive: true, force: true }));

    const ctx = await createServer({ dbPath, botDelayMs: 0 });
    cleanups.push(() => ctx.close());
    await ctx.app.listen({ port: 0, host: '127.0.0.1' });
    const addr = ctx.app.server.address();
    if (!addr || typeof addr === 'string') throw new Error('Expected address object');
    const base = `http://127.0.0.1:${addr.port}`;
    const wsBase = `ws://127.0.0.1:${addr.port}`;

    // 1. Two guests both pick the exact same default symbol & color
    const g1 = (await (
      await fetch(`${base}/api/guest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Alice', avatar: '🦊', color: '#f59e0b' }),
      })
    ).json()) as { token: string; profile: { id: string } };

    const g2 = (await (
      await fetch(`${base}/api/guest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Bob', avatar: '🦊', color: '#f59e0b' }),
      })
    ).json()) as { token: string; profile: { id: string } };

    const createRes = await fetch(`${base}/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g1.token}` },
      body: JSON.stringify({ gameId: 'classic-art' }),
    });
    expect(createRes.status).toBe(201);
    const { room: created } = (await createRes.json()) as { room: { code: string } };
    const code = created.code;

    const joinRes = await fetch(`${base}/api/rooms/${code}/join`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${g2.token}` },
    });
    expect(joinRes.status).toBe(200);
    const joined = (await joinRes.json()) as {
      room: { players: Array<{ id: string; avatar: string; color: string }> };
    };
    const aliceSeat = joined.room.players.find((p) => p.id === g1.profile.id)!;
    const bobSeat = joined.room.players.find((p) => p.id === g2.profile.id)!;
    expect(aliceSeat.avatar).toBe('🦊');
    expect(bobSeat.avatar).not.toBe('🦊');
    expect(bobSeat.color.toLowerCase()).not.toBe('#f59e0b');

    // 2. Bob cannot switch to Alice's symbol or color
    const conflictAvatarRes = await fetch(`${base}/api/rooms/${code}/seat`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g2.token}` },
      body: JSON.stringify({ avatar: '🦊' }),
    });
    expect(conflictAvatarRes.status).toBe(409);
    const conflictAvatarBody = (await conflictAvatarRes.json()) as { error: string; code?: string };
    expect(conflictAvatarBody.code).toBe('CONFLICT');
    expect(conflictAvatarBody.error).toContain('Alice');

    const conflictColorRes = await fetch(`${base}/api/rooms/${code}/seat`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g2.token}` },
      body: JSON.stringify({ color: '#f59e0b' }),
    });
    expect(conflictColorRes.status).toBe(409);
    const conflictColorBody = (await conflictColorRes.json()) as { error: string; code?: string };
    expect(conflictColorBody.code).toBe('CONFLICT');
    expect(conflictColorBody.error).toContain('Alice');

    // 3. Bob switches to a free symbol & color and Alice receives WS broadcast
    const ws1 = new WebSocket(`${wsBase}/ws?room=${code}&token=${g1.token}`);
    cleanups.push(() => ws1.close());
    await nextWsMessage(ws1, (m) => m.type === 'room_state');

    const aliceUpdatePromise = nextWsMessage(
      ws1,
      (m) =>
        m.type === 'room_state' &&
        m.room.players.some((p) => p.id === g2.profile.id && p.avatar === '🦉'),
    );

    const okSeatRes = await fetch(`${base}/api/rooms/${code}/seat`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g2.token}` },
      body: JSON.stringify({ avatar: '🦉', color: '#3b82f6' }),
    });
    expect(okSeatRes.status).toBe(200);
    const okSeatBody = (await okSeatRes.json()) as {
      room: { players: Array<{ id: string; avatar: string; color: string }> };
    };
    const bobUpdated = okSeatBody.room.players.find((p) => p.id === g2.profile.id)!;
    expect(bobUpdated.avatar).toBe('🦉');
    expect(bobUpdated.color).toBe('#3b82f6');
    await aliceUpdatePromise;

    // 4. Adding bots, removing Bot 1, and adding another bot keeps all avatars unique
    const bot1Res = (await (
      await fetch(`${base}/api/rooms/${code}/bot`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${g1.token}` },
      })
    ).json()) as { room: { players: Array<{ id: string; avatar: string; isBot: boolean }> } };
    const bot1 = bot1Res.room.players.find((p) => p.isBot)!;

    await fetch(`${base}/api/rooms/${code}/bot`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${g1.token}` },
    });
    await fetch(`${base}/api/rooms/${code}/players/${bot1.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${g1.token}` },
    });
    const afterReadd = (await (
      await fetch(`${base}/api/rooms/${code}/bot`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${g1.token}` },
      })
    ).json()) as { room: { players: Array<{ id: string; avatar: string }> } };
    const avatarsAfterBots = afterReadd.room.players.map((p) => p.avatar);
    expect(new Set(avatarsAfterBots).size).toBe(avatarsAfterBots.length);

    // 5. Legacy DB room with duplicate avatars: startGame rejects, rematch deduplicates
    const db = openDatabase(dbPath);
    cleanups.push(() => db.close());
    const legacyRepo = new Repository(db);
    const now = Date.now();

    legacyRepo.saveRoom({
      code: 'LEGLBY',
      gameId: 'classic-art',
      hostId: g1.profile.id,
      mode: 'live',
      status: 'lobby',
      options: {},
      allowUndo: true,
      turnTimeoutHours: null,
      webhookUrl: null,
      state: null,
      rngState: null,
      version: 1,
      undoStack: [],
      activePlayerIds: [],
      turnDeadlineAt: null,
      createdAt: now,
      updatedAt: now,
      players: [
        { id: g1.profile.id, name: 'Alice', avatar: '🦊', color: '#f59e0b', isBot: false, connected: false },
        { id: g2.profile.id, name: 'Bob', avatar: '🦊', color: '#f59e0b', isBot: false, connected: false },
      ],
    });

    const startLegacy = await fetch(`${base}/api/rooms/LEGLBY/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g1.token}` },
      body: JSON.stringify({}),
    });
    expect(startLegacy.status).toBe(409);
    const startLegacyBody = (await startLegacy.json()) as { error: string; code?: string };
    expect(startLegacyBody.code).toBe('CONFLICT');
    expect(startLegacyBody.error).toContain('unique symbol');

    legacyRepo.saveRoom({
      code: 'LEGFIN',
      gameId: 'classic-art',
      hostId: g1.profile.id,
      mode: 'live',
      status: 'finished',
      options: {},
      allowUndo: true,
      turnTimeoutHours: null,
      webhookUrl: null,
      state: null,
      rngState: null,
      version: 1,
      undoStack: [],
      activePlayerIds: [],
      turnDeadlineAt: null,
      createdAt: now,
      updatedAt: now,
      players: [
        { id: g1.profile.id, name: 'Alice', avatar: '🦊', color: '#f59e0b', isBot: false, connected: false },
        { id: g2.profile.id, name: 'Bob', avatar: '🦊', color: '#f59e0b', isBot: false, connected: false },
      ],
    });

    const rematchLegacy = await fetch(`${base}/api/rooms/LEGFIN/rematch`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${g1.token}` },
    });
    expect(rematchLegacy.status).toBe(200);
    const rematchBody = (await rematchLegacy.json()) as {
      room: { players: Array<{ avatar: string; color: string }> };
    };
    expect(new Set(rematchBody.room.players.map((p) => p.avatar)).size).toBe(2);
    expect(new Set(rematchBody.room.players.map((p) => p.color.toLowerCase())).size).toBe(2);
  });

  it('maps typed domain errors to accurate HTTP status codes', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'meepletable-errors-'));
    const dbPath = join(dir, 'errors.sqlite');
    cleanups.push(() => rmSync(dir, { recursive: true, force: true }));

    const ctx = await createServer({ dbPath, botDelayMs: 0 });
    cleanups.push(() => ctx.close());
    await ctx.app.listen({ port: 0, host: '127.0.0.1' });
    const addr = ctx.app.server.address();
    if (!addr || typeof addr === 'string') throw new Error('Expected address object');
    const base = `http://127.0.0.1:${addr.port}`;

    // 401 when missing guest token
    const unauth = await fetch(`${base}/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gameId: 'jungo' }),
    });
    expect(unauth.status).toBe(401);
    expect(((await unauth.json()) as { code?: string }).code).toBe('UNAUTHORIZED');

    const host = (await (
      await fetch(`${base}/api/guest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Host' }),
      })
    ).json()) as { token: string };
    const guest = (await (
      await fetch(`${base}/api/guest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Guest' }),
      })
    ).json()) as { token: string };

    // 400 on invalid gameId
    const badGame = await fetch(`${base}/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${host.token}` },
      body: JSON.stringify({ gameId: 'nonexistent-game' }),
    });
    expect(badGame.status).toBe(400);
    expect(((await badGame.json()) as { code?: string }).code).toBe('VALIDATION_ERROR');

    // 404 on joining a missing room
    const missingRoom = await fetch(`${base}/api/rooms/ZZZZZZ/join`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${guest.token}` },
    });
    expect(missingRoom.status).toBe(404);
    expect(((await missingRoom.json()) as { code?: string }).code).toBe('NOT_FOUND');

    // 403 when non-host attempts host-only actions
    const { room } = (await (
      await fetch(`${base}/api/rooms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${host.token}` },
        body: JSON.stringify({ gameId: 'jungo' }),
      })
    ).json()) as { room: { code: string } };
    await fetch(`${base}/api/rooms/${room.code}/join`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${guest.token}` },
    });

    const addBotForbidden = await fetch(`${base}/api/rooms/${room.code}/bot`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${guest.token}` },
    });
    expect(addBotForbidden.status).toBe(403);
    expect(((await addBotForbidden.json()) as { code?: string }).code).toBe('FORBIDDEN');

    const startForbidden = await fetch(`${base}/api/rooms/${room.code}/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${guest.token}` },
      body: JSON.stringify({}),
    });
    expect(startForbidden.status).toBe(403);
    expect(((await startForbidden.json()) as { code?: string }).code).toBe('FORBIDDEN');
  });

  it('enforces atomic room+log transactions with version CAS, lock eviction, and conflict-safe profile sync', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'meepletable-cas-'));
    const dbPath = join(dir, 'cas.sqlite');
    cleanups.push(() => rmSync(dir, { recursive: true, force: true }));

    const ctx = await createServer({ dbPath, botDelayMs: 0 });
    cleanups.push(() => ctx.close());
    await ctx.app.listen({ port: 0, host: '127.0.0.1' });
    const addr = ctx.app.server.address();
    if (!addr || typeof addr === 'string') throw new Error('Expected address object');
    const base = `http://127.0.0.1:${addr.port}`;

    const g1 = (await (
      await fetch(`${base}/api/guest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Alice', avatar: '🦊', color: '#f59e0b' }),
      })
    ).json()) as { token: string; profile: { id: string } };
    const g2 = (await (
      await fetch(`${base}/api/guest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Bob', avatar: '🐼', color: '#3b82f6' }),
      })
    ).json()) as { token: string; profile: { id: string } };

    // 1. Create room & join in lobby
    const created = (await (
      await fetch(`${base}/api/rooms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g1.token}` },
        body: JSON.stringify({ gameId: 'skull-king' }),
      })
    ).json()) as { room: { code: string; version: number } };
    const roomCode = created.room.code;

    const joinRes = await fetch(`${base}/api/rooms/${roomCode}/join`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${g2.token}` },
    });
    expect(joinRes.status).toBe(200);

    // 2. PATCH /api/guest/me with Alice's avatar & color must update Bob's name
    //    globally & in lobby without introducing duplicate seat avatars/colors.
    const patchRes = await fetch(`${base}/api/guest/me`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g2.token}` },
      body: JSON.stringify({ name: 'Bobby', avatar: '🦊', color: '#f59e0b' }),
    });
    expect(patchRes.status).toBe(200);
    const patchBody = (await patchRes.json()) as {
      profile: { name: string; avatar: string; color: string };
    };
    expect(patchBody.profile.name).toBe('Bobby');
    expect(patchBody.profile.avatar).toBe('🦊');

    const lobbyAfterPatch = (await (
      await fetch(`${base}/api/rooms/${roomCode}`)
    ).json()) as { room: { players: Array<{ id: string; name: string; avatar: string; color: string }> } };
    const bobSeat = lobbyAfterPatch.room.players.find((p) => p.id === g2.profile.id)!;
    expect(bobSeat.name).toBe('Bobby');
    expect(bobSeat.avatar).toBe('🐼');
    expect(bobSeat.color.toLowerCase()).toBe('#3b82f6');
    expect(new Set(lobbyAfterPatch.room.players.map((p) => p.avatar)).size).toBe(2);
    expect(new Set(lobbyAfterPatch.room.players.map((p) => p.color.toLowerCase())).size).toBe(2);

    // 3. Direct DB-level CAS mismatch must throw ConflictError and roll back action_log
    const casDb = openDatabase(dbPath);
    cleanups.push(() => casDb.close());
    const casRepo = new Repository(casDb);

    const rawRoom = casRepo.getRoom(roomCode)!;
    expect(() =>
      casRepo.saveRoom(
        { ...rawRoom, version: rawRoom.version + 1 },
        {
          expectedVersion: 999,
          appendLog: { seq: 1, playerId: g1.profile.id, summary: 'Should roll back', timestamp: Date.now() },
        },
      ),
    ).toThrow(ConflictError);
    expect(casRepo.getLog(roomCode)).toHaveLength(0);
    expect(casRepo.getRoom(roomCode)!.version).toBe(rawRoom.version);

    // 4. Simultaneous Skull King bids serialize cleanly with matching log count & lock eviction
    const startRes = await fetch(`${base}/api/rooms/${roomCode}/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g1.token}` },
      body: JSON.stringify({ seed: 42 }),
    });
    expect(startRes.status).toBe(200);
    const startVersion = ((await startRes.json()) as { room: { version: number } }).room.version;

    const [b1, b2] = await Promise.all([
      fetch(`${base}/api/rooms/${roomCode}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g1.token}` },
        body: JSON.stringify({ action: { type: 'SUBMIT_BID', bid: 0 }, expectedVersion: startVersion }),
      }),
      fetch(`${base}/api/rooms/${roomCode}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g2.token}` },
        body: JSON.stringify({ action: { type: 'SUBMIT_BID', bid: 0 }, expectedVersion: startVersion }),
      }),
    ]);
    expect(b1.status).toBe(200);
    expect(b2.status).toBe(200);
    expect(casRepo.getLog(roomCode)).toHaveLength(2);
    expect(casRepo.getRoom(roomCode)!.version).toBe(startVersion + 2);
    await new Promise((r) => setImmediate(r));
    expect(ctx.rooms.getActiveLockCount()).toBe(0);

    // 5. Stale expectedVersion on sequential turn returns 409 CONFLICT
    const activeRoom = casRepo.getRoom(roomCode)!;
    const activeId = activeRoom.activePlayerIds[0]!;
    const activeToken = activeId === g1.profile.id ? g1.token : g2.token;
    const staleRes = await fetch(`${base}/api/rooms/${roomCode}/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${activeToken}` },
      body: JSON.stringify({
        action: { type: 'PLAY_CARD', cardId: 'missing' },
        expectedVersion: startVersion,
      }),
    });
    expect(staleRes.status).toBe(409);
    expect(((await staleRes.json()) as { code?: string }).code).toBe('CONFLICT');
    await new Promise((r) => setImmediate(r));
    expect(ctx.rooms.getActiveLockCount()).toBe(0);
  });

  it('reaps unresponsive WebSocket connections via ping/pong heartbeat', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'meepletable-hb-'));
    const dbPath = join(dir, 'hb.sqlite');
    cleanups.push(() => rmSync(dir, { recursive: true, force: true }));

    const ctx = await createServer({ dbPath, botDelayMs: 0, wsHeartbeatMs: 60 });
    cleanups.push(() => ctx.close());
    await ctx.app.listen({ port: 0, host: '127.0.0.1' });
    const addr = ctx.app.server.address();
    if (!addr || typeof addr === 'string') throw new Error('Expected address object');
    const base = `http://127.0.0.1:${addr.port}`;
    const wsBase = `ws://127.0.0.1:${addr.port}`;

    const g1 = (await (
      await fetch(`${base}/api/guest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Alive' }),
      })
    ).json()) as { token: string };
    const { room } = (await (
      await fetch(`${base}/api/rooms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g1.token}` },
        body: JSON.stringify({ gameId: 'jungo' }),
      })
    ).json()) as { room: { code: string } };

    const aliveWs = new WebSocket(`${wsBase}/ws?room=${room.code}&token=${g1.token}`);
    const deadWs = new WebSocket(`${wsBase}/ws?room=${room.code}`, { autoPong: false });
    cleanups.push(() => {
      aliveWs.terminate();
      deadWs.terminate();
    });

    const deadClosed = new Promise<void>((resolve) => {
      deadWs.once('close', () => resolve());
    });

    await Promise.all([
      nextWsMessage(aliveWs, (m) => m.type === 'room_state'),
      nextWsMessage(deadWs, (m) => m.type === 'room_state'),
    ]);
    expect(ctx.wsHub.getTotalSockets()).toBe(2);

    await Promise.race([
      deadClosed,
      new Promise((_, reject) => setTimeout(() => reject(new Error('Dead WS was not reaped')), 1500)),
    ]);

    await new Promise((r) => setTimeout(r, 40));
    expect(aliveWs.readyState).toBe(WebSocket.OPEN);
    expect(ctx.wsHub.getTotalSockets()).toBe(1);
  });

  it('extracts client IP safely from a single trusted proxy hop only', () => {
    const makeReq = (remoteAddress: string | undefined, xff?: string): IncomingMessage =>
      ({
        socket: { remoteAddress },
        headers: xff ? { 'x-forwarded-for': xff } : {},
      }) as unknown as IncomingMessage;

    expect(extractClientIp(makeReq('198.51.100.42', '203.0.113.1, 203.0.113.9'))).toBe('198.51.100.42');
    expect(extractClientIp(makeReq('127.0.0.1', '198.51.100.1, 203.0.113.9'))).toBe('203.0.113.9');
    expect(extractClientIp(makeReq('::ffff:172.18.0.2', '198.51.100.1, 203.0.113.9'))).toBe('203.0.113.9');
    expect(extractClientIp(makeReq('10.0.0.5', ' 203.0.113.7 , '))).toBe('203.0.113.7');
    expect(extractClientIp(makeReq('192.168.1.10'))).toBe('192.168.1.10');
    expect(extractClientIp(makeReq(undefined, '203.0.113.9'))).toBe('unknown');
  });

  it('deduplicates SQLite reads across multi-socket room and chat broadcasts', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'meepletable-bcast-'));
    const dbPath = join(dir, 'bcast.sqlite');
    cleanups.push(() => rmSync(dir, { recursive: true, force: true }));

    const ctx = await createServer({ dbPath, botDelayMs: 0 });
    cleanups.push(() => ctx.close());
    await ctx.app.listen({ port: 0, host: '127.0.0.1' });
    const addr = ctx.app.server.address();
    if (!addr || typeof addr === 'string') throw new Error('Expected address object');
    const base = `http://127.0.0.1:${addr.port}`;
    const wsBase = `ws://127.0.0.1:${addr.port}`;

    const g1 = (await (
      await fetch(`${base}/api/guest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Alice' }),
      })
    ).json()) as { token: string; profile: { id: string } };
    const g2 = (await (
      await fetch(`${base}/api/guest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Bob' }),
      })
    ).json()) as { token: string; profile: { id: string } };

    const { room } = (await (
      await fetch(`${base}/api/rooms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g1.token}` },
        body: JSON.stringify({ gameId: 'skull-king' }),
      })
    ).json()) as { room: { code: string } };
    await fetch(`${base}/api/rooms/${room.code}/join`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${g2.token}` },
    });

    const ws1 = new WebSocket(`${wsBase}/ws?room=${room.code}&token=${g1.token}`);
    const ws2 = new WebSocket(`${wsBase}/ws?room=${room.code}&token=${g2.token}`);
    const ws3 = new WebSocket(`${wsBase}/ws?room=${room.code}`); // spectator
    cleanups.push(() => {
      ws1.close();
      ws2.close();
      ws3.close();
    });

    await Promise.all([
      nextWsMessage(ws1, (m) => m.type === 'room_state'),
      nextWsMessage(ws2, (m) => m.type === 'room_state'),
      nextWsMessage(ws3, (m) => m.type === 'room_state'),
    ]);

    const getRoomSpy = vi.spyOn(Repository.prototype, 'getRoom');
    const getLogSpy = vi.spyOn(Repository.prototype, 'getLog');
    const getChatSpy = vi.spyOn(Repository.prototype, 'getChat');
    cleanups.push(() => {
      getRoomSpy.mockRestore();
      getLogSpy.mockRestore();
      getChatSpy.mockRestore();
    });

    // Room broadcast across 3 sockets reads room/chat once each
    getRoomSpy.mockClear();
    getLogSpy.mockClear();
    getChatSpy.mockClear();

    const p1 = nextWsMessage(ws1, (m) => m.type === 'room_state');
    const p2 = nextWsMessage(ws2, (m) => m.type === 'room_state');
    const p3 = nextWsMessage(ws3, (m) => m.type === 'room_state');
    ctx.wsHub.broadcastRoom(room.code);
    await Promise.all([p1, p2, p3]);

    expect(getRoomSpy).toHaveBeenCalledTimes(1);
    expect(getChatSpy).toHaveBeenCalledTimes(1);

    // Chat broadcast across 3 sockets reads room once and skips getLog/getChat entirely
    getRoomSpy.mockClear();
    getLogSpy.mockClear();
    getChatSpy.mockClear();

    const c1 = nextWsMessage(ws1, (m) => m.type === 'chat_message');
    const c2 = nextWsMessage(ws2, (m) => m.type === 'chat_message');
    const c3 = nextWsMessage(ws3, (m) => m.type === 'chat_message');
    ws1.send(JSON.stringify({ type: 'chat', text: 'hello table', channel: 'public' }));
    await Promise.all([c1, c2, c3]);

    // addChat calls getRoom once + broadcastChat calls getRoom once = 2 total (never 1 per socket)
    expect(getRoomSpy).toHaveBeenCalledTimes(2);
    expect(getLogSpy).toHaveBeenCalledTimes(0);
    expect(getChatSpy).toHaveBeenCalledTimes(0);
  });

  it('supports first-frame WS auth, exposes /api/metrics & CSP, and notifies clients on graceful shutdown', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'meepletable-hardening-'));
    const dbPath = join(dir, 'hardening.sqlite');
    cleanups.push(() => rmSync(dir, { recursive: true, force: true }));

    const ctx = await createServer({
      dbPath,
      botDelayMs: 0,
      publicBaseUrl: 'https://rollnight.duckdns.org',
    });
    let closed = false;
    cleanups.push(async () => {
      if (!closed) await ctx.close();
    });
    await ctx.app.listen({ port: 0, host: '127.0.0.1' });
    const addr = ctx.app.server.address();
    if (!addr || typeof addr === 'string') throw new Error('Expected address object');
    const base = `http://127.0.0.1:${addr.port}`;
    const wsBase = `ws://127.0.0.1:${addr.port}`;

    // 1. /api/metrics + CSP header
    const healthRes = await fetch(`${base}/api/health`);
    expect(healthRes.headers.get('content-security-policy')).toContain("default-src 'self'");
    const metricsRes = await fetch(`${base}/api/metrics`);
    expect(metricsRes.status).toBe(200);
    const metrics = (await metricsRes.json()) as { ok: boolean; gamesCount: number; activeRooms: number };
    expect(metrics.ok).toBe(true);
    expect(metrics.gamesCount).toBe(11);

    // 2. Create guest & room
    const g1 = (await (
      await fetch(`${base}/api/guest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'AuthFirst' }),
      })
    ).json()) as { token: string; profile: { id: string } };
    const { room } = (await (
      await fetch(`${base}/api/rooms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g1.token}` },
        body: JSON.stringify({ gameId: 'jungo' }),
      })
    ).json()) as { room: { code: string } };

    // 3. Connect WS with NO token in query string, then send first-frame auth
    const ws = new WebSocket(`${wsBase}/ws?room=${room.code}`);
    cleanups.push(() => ws.terminate());
    await nextWsMessage(ws, (m) => m.type === 'room_state');

    const authedState = nextWsMessage(
      ws,
      (m) =>
        m.type === 'room_state' &&
        m.room.players.some((p) => p.id === g1.profile.id && p.connected),
    );
    ws.send(JSON.stringify({ type: 'auth', token: g1.token }));
    await authedState;

    // 4. Graceful shutdown broadcasts server_restarting before closing sockets
    const restartNotice = nextWsMessage(ws, (m) => m.type === 'server_restarting');
    await ctx.close();
    closed = true;
    await restartNotice;
  });

  it('supports vote-out to bot (with 2p online guard), self step-out/reclaim, and offline host claim', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'meepletable-vote-'));
    const dbPath = join(dir, 'vote.sqlite');
    cleanups.push(() => rmSync(dir, { recursive: true, force: true }));

    const ctx = await createServer({ dbPath, botDelayMs: 0 });
    cleanups.push(() => ctx.close());
    await ctx.app.listen({ port: 0, host: '127.0.0.1' });
    const addr = ctx.app.server.address();
    if (!addr || typeof addr === 'string') throw new Error('Expected address object');
    const base = `http://127.0.0.1:${addr.port}`;
    const wsBase = `ws://127.0.0.1:${addr.port}`;

    const mkGuest = async (name: string, avatar: string, color: string) =>
      (await (
        await fetch(`${base}/api/guest`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, avatar, color }),
        })
      ).json()) as { token: string; profile: { id: string } };

    const g1 = await mkGuest('HostA', '🦊', '#f59e0b');
    const g2 = await mkGuest('PlayerB', '🐼', '#3b82f6');
    const g3 = await mkGuest('PlayerC', '🦉', '#10b981');

    // A) 2-player game: online target blocked (409), offline target allowed (replaces with bot + blocks kicked player)
    const r2 = (await (
      await fetch(`${base}/api/rooms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g1.token}` },
        body: JSON.stringify({ gameId: 'skull-king' }),
      })
    ).json()) as { room: { code: string } };
    await fetch(`${base}/api/rooms/${r2.room.code}/join`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${g2.token}` },
    });
    await fetch(`${base}/api/rooms/${r2.room.code}/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g1.token}` },
      body: JSON.stringify({ seed: 11 }),
    });

    const ws1 = new WebSocket(`${wsBase}/ws?room=${r2.room.code}&token=${g1.token}`);
    const ws2 = new WebSocket(`${wsBase}/ws?room=${r2.room.code}&token=${g2.token}`);
    cleanups.push(() => {
      ws1.terminate();
      ws2.terminate();
    });
    await Promise.all([
      nextWsMessage(ws1, (m) => m.type === 'room_state'),
      nextWsMessage(ws2, (m) => m.type === 'room_state'),
    ]);

    // Blocked while g1 is online
    const blockedKick = await fetch(`${base}/api/rooms/${r2.room.code}/vote-kick`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g2.token}` },
      body: JSON.stringify({ targetPlayerId: g1.profile.id }),
    });
    expect(blockedKick.status).toBe(409);

    // Offline host: g2 can claim host AND vote out offline host g1
    ws1.terminate();
    await new Promise((r) => setTimeout(r, 40));

    const claimRes = await fetch(`${base}/api/rooms/${r2.room.code}/host`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g2.token}` },
      body: JSON.stringify({ targetPlayerId: g2.profile.id }),
    });
    expect(claimRes.status).toBe(200);
    expect(((await claimRes.json()) as { room: { hostId: string } }).room.hostId).toBe(g2.profile.id);

    const offlineKick = await fetch(`${base}/api/rooms/${r2.room.code}/vote-kick`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g2.token}` },
      body: JSON.stringify({ targetPlayerId: g1.profile.id }),
    });
    expect(offlineKick.status).toBe(200);
    const kickedRoom = ((await offlineKick.json()) as {
      room: { players: Array<{ id: string; isBot: boolean; kicked?: boolean }> };
    }).room;
    const g1Seat = kickedRoom.players.find((p) => p.id === g1.profile.id)!;
    expect(g1Seat.isBot).toBe(true);
    expect(g1Seat.kicked).toBe(true);

    // Kicked user cannot reclaim or dispatch actions (403)
    const reclaimDenied = await fetch(`${base}/api/rooms/${r2.room.code}/reclaim`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${g1.token}` },
    });
    expect(reclaimDenied.status).toBe(403);

    const actDenied = await fetch(`${base}/api/rooms/${r2.room.code}/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g1.token}` },
      body: JSON.stringify({ action: { type: 'SUBMIT_BID', bid: 0 } }),
    });
    expect(actDenied.status).toBe(403);

    // B) 3-human game: step-out + reclaim, and 2/2 majority vote-out
    const r3 = (await (
      await fetch(`${base}/api/rooms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g1.token}` },
        body: JSON.stringify({ gameId: 'skull-king' }),
      })
    ).json()) as { room: { code: string } };
    await fetch(`${base}/api/rooms/${r3.room.code}/join`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${g2.token}` },
    });
    await fetch(`${base}/api/rooms/${r3.room.code}/join`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${g3.token}` },
    });
    await fetch(`${base}/api/rooms/${r3.room.code}/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g1.token}` },
      body: JSON.stringify({ seed: 22 }),
    });

    const stepOut = await fetch(`${base}/api/rooms/${r3.room.code}/step-out`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${g2.token}` },
    });
    expect(stepOut.status).toBe(200);
    const afterStepOut = ((await stepOut.json()) as {
      room: { players: Array<{ id: string; isBot: boolean; botTakeover?: boolean }> };
    }).room;
    expect(afterStepOut.players.find((p) => p.id === g2.profile.id)?.botTakeover).toBe(true);

    const reclaimed = await fetch(`${base}/api/rooms/${r3.room.code}/reclaim`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${g2.token}` },
    });
    expect(reclaimed.status).toBe(200);
    expect(
      ((await reclaimed.json()) as { room: { players: Array<{ id: string; isBot: boolean }> } })
        .room.players.find((p) => p.id === g2.profile.id)?.isBot,
    ).toBe(false);

    // 3-human majority vote-kick on g3: 1st vote keeps g3 human, 2nd vote replaces with bot
    const v1 = (await (
      await fetch(`${base}/api/rooms/${r3.room.code}/vote-kick`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g1.token}` },
        body: JSON.stringify({ targetPlayerId: g3.profile.id }),
      })
    ).json()) as { room: { kickVote: { voterIds: string[]; requiredVotes: number } | null } };
    expect(v1.room.kickVote?.requiredVotes).toBe(2);
    expect(v1.room.kickVote?.voterIds).toHaveLength(1);

    const v2 = (await (
      await fetch(`${base}/api/rooms/${r3.room.code}/vote-kick`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g2.token}` },
        body: JSON.stringify({ targetPlayerId: g3.profile.id }),
      })
    ).json()) as {
      room: {
        kickVote: null;
        players: Array<{ id: string; isBot: boolean; kicked?: boolean }>;
      };
    };
    expect(v2.room.kickVote).toBeNull();
    expect(v2.room.players.find((p) => p.id === g3.profile.id)?.kicked).toBe(true);
    expect(v2.room.players.find((p) => p.id === g3.profile.id)?.isBot).toBe(true);
  });

  it('supports switch-game keep-crew, session standings, WS reactions/nudge, and botDifficulty', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'meepletable-fun-'));
    const dbPath = join(dir, 'fun.sqlite');
    cleanups.push(() => rmSync(dir, { recursive: true, force: true }));

    const ctx = await createServer({ dbPath, botDelayMs: 0 });
    cleanups.push(() => ctx.close());
    await ctx.app.listen({ port: 0, host: '127.0.0.1' });
    const addr = ctx.app.server.address();
    if (!addr || typeof addr === 'string') throw new Error('Expected address object');
    const base = `http://127.0.0.1:${addr.port}`;
    const wsBase = `ws://127.0.0.1:${addr.port}`;

    const mkGuest = async (name: string, avatar: string, color: string) =>
      (await (
        await fetch(`${base}/api/guest`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, avatar, color }),
        })
      ).json()) as { token: string; profile: { id: string } };

    const g1 = await mkGuest('Host', '🦊', '#f59e0b');
    const g2 = await mkGuest('Mate', '🐼', '#3b82f6');

    const created = (await (
      await fetch(`${base}/api/rooms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g1.token}` },
        body: JSON.stringify({ gameId: 'skull-king', botDifficulty: 'chill' }),
      })
    ).json()) as { room: { code: string; botDifficulty: string } };
    expect(created.room.botDifficulty).toBe('chill');

    await fetch(`${base}/api/rooms/${created.room.code}/join`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${g2.token}` },
    });

    const settingsRes = await fetch(`${base}/api/rooms/${created.room.code}/settings`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g1.token}` },
      body: JSON.stringify({ botDifficulty: 'tactical' }),
    });
    expect(((await settingsRes.json()) as { room: { botDifficulty: string } }).room.botDifficulty).toBe('tactical');

    await fetch(`${base}/api/rooms/${created.room.code}/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g1.token}` },
      body: JSON.stringify({ seed: 7 }),
    });

    const ws1 = new WebSocket(`${wsBase}/ws?room=${created.room.code}&token=${g1.token}`);
    const ws2 = new WebSocket(`${wsBase}/ws?room=${created.room.code}&token=${g2.token}`);
    cleanups.push(() => {
      ws1.terminate();
      ws2.terminate();
    });
    await Promise.all([
      nextWsMessage(ws1, (m) => m.type === 'room_state'),
      nextWsMessage(ws2, (m) => m.type === 'room_state'),
    ]);

    // WS Reaction broadcast
    const reactionPromise = nextWsMessage(ws2, (m) => m.type === 'reaction' && m.emoji === '🔥');
    ws1.send(JSON.stringify({ type: 'reaction', emoji: '🔥' }));
    await reactionPromise;

    // WS Nudge broadcast + cooldown
    const nudgePromise = nextWsMessage(ws2, (m) => m.type === 'nudge' && m.targetPlayerId === g2.profile.id);
    ws1.send(JSON.stringify({ type: 'nudge', targetPlayerId: g2.profile.id }));
    await nudgePromise;

    const cooldownErr = nextWsMessage(ws1, (m) => m.type === 'error' && m.message.includes('cooldown'));
    ws1.send(JSON.stringify({ type: 'nudge', targetPlayerId: g2.profile.id }));
    await cooldownErr;

    // Switch game keeps both human players & resets into new lobby
    const switched = await fetch(`${base}/api/rooms/${created.room.code}/switch-game`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g1.token}` },
      body: JSON.stringify({ gameId: 'jungo' }),
    });
    expect(switched.status).toBe(200);
    const switchedBody = (await switched.json()) as {
      room: { game: { id: string }; status: string; players: Array<{ id: string }> };
    };
    expect(switchedBody.room.game.id).toBe('jungo');
    expect(switchedBody.room.status).toBe('lobby');
    expect(switchedBody.room.players.map((p) => p.id).sort()).toEqual(
      [g1.profile.id, g2.profile.id].sort(),
    );
  });

  it('supports manual room close with WS broadcast, host-leave handoff/auto-close, and zero-human bot cancellation', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'meepletable-close-'));
    const dbPath = join(dir, 'close.sqlite');
    const ctx = await createServer({ dbPath, botDelayMs: 0, rateLimit: false });
    cleanups.push(async () => {
      await ctx.close();
      rmSync(dir, { recursive: true, force: true });
    });

    await ctx.app.listen({ port: 0, host: '127.0.0.1' });
    const addr = ctx.app.server.address();
    if (!addr || typeof addr === 'string') throw new Error('Expected TCP address');
    const base = `http://127.0.0.1:${addr.port}`;
    const wsBase = `ws://127.0.0.1:${addr.port}`;

    const mkGuest = async (name: string) => {
      const res = await fetch(`${base}/api/guest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      return (await res.json()) as { token: string; profile: { id: string; name: string } };
    };

    const g1 = await mkGuest('HostA');
    const g2 = await mkGuest('GuestB');

    // 1. Host leaves lobby -> promotes GuestB; then GuestB leaves -> deletes lobby
    const lob = (await (
      await fetch(`${base}/api/rooms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g1.token}` },
        body: JSON.stringify({ gameId: 'skull-king' }),
      })
    ).json()) as { room: { code: string } };
    await fetch(`${base}/api/rooms/${lob.room.code}/join`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${g2.token}` },
    });

    const hostLeaveRes = await fetch(
      `${base}/api/rooms/${lob.room.code}/players/${g1.profile.id}`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${g1.token}` } },
    );
    expect(hostLeaveRes.status).toBe(200);
    const hostLeaveBody = (await hostLeaveRes.json()) as { room: { hostId: string } | null };
    expect(hostLeaveBody.room?.hostId).toBe(g2.profile.id);

    const lastLeaveRes = await fetch(
      `${base}/api/rooms/${lob.room.code}/players/${g2.profile.id}`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${g2.token}` } },
    );
    expect(lastLeaveRes.status).toBe(200);
    expect(((await lastLeaveRes.json()) as { closed?: boolean }).closed).toBe(true);
    expect((await fetch(`${base}/api/rooms/${lob.room.code}`)).status).toBe(404);

    // 2. Active game manual close auth + WS room_closed broadcast + code 4000
    const active = (await (
      await fetch(`${base}/api/rooms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g1.token}` },
        body: JSON.stringify({ gameId: 'skull-king' }),
      })
    ).json()) as { room: { code: string } };
    await fetch(`${base}/api/rooms/${active.room.code}/join`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${g2.token}` },
    });
    await fetch(`${base}/api/rooms/${active.room.code}/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g1.token}` },
      body: JSON.stringify({ seed: 42 }),
    });

    const ws1 = new WebSocket(`${wsBase}/ws?room=${active.room.code}&token=${g1.token}`);
    const ws2 = new WebSocket(`${wsBase}/ws?room=${active.room.code}&token=${g2.token}`);
    cleanups.push(() => {
      ws1.terminate();
      ws2.terminate();
    });
    await Promise.all([
      nextWsMessage(ws1, (m) => m.type === 'room_state'),
      nextWsMessage(ws2, (m) => m.type === 'room_state'),
    ]);

    // Non-host cannot close while host is online
    const forbiddenClose = await fetch(`${base}/api/rooms/${active.room.code}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${g2.token}` },
    });
    expect(forbiddenClose.status).toBe(403);

    // Host closes room -> ws2 receives room_closed and closes with 4000
    const closedMsgPromise = nextWsMessage(ws2, (m) => m.type === 'room_closed');
    const closeCodePromise = new Promise<number>((resolve) => {
      ws2.once('close', (code) => resolve(code));
    });
    const hostClose = await fetch(`${base}/api/rooms/${active.room.code}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${g1.token}` },
    });
    expect(hostClose.status).toBe(200);
    const closedMsg = await closedMsgPromise;
    expect(closedMsg.type).toBe('room_closed');
    expect(await closeCodePromise).toBe(4000);
    expect((await fetch(`${base}/api/rooms/${active.room.code}`)).status).toBe(404);
    const tablesRes = (await (
      await fetch(`${base}/api/me/tables`, { headers: { Authorization: `Bearer ${g1.token}` } })
    ).json()) as { tables: Array<{ code: string }> };
    expect(tablesRes.tables.some((t) => t.code === active.room.code)).toBe(false);

    // 3. Offline host & alone -> non-host can close; stepping out last human pauses bots
    const solo = (await (
      await fetch(`${base}/api/rooms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g1.token}` },
        body: JSON.stringify({ gameId: 'skull-king' }),
      })
    ).json()) as { room: { code: string } };
    await fetch(`${base}/api/rooms/${solo.room.code}/join`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${g2.token}` },
    });
    await fetch(`${base}/api/rooms/${solo.room.code}/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g1.token}` },
      body: JSON.stringify({ seed: 9 }),
    });
    // Both step out -> zero humans left -> bots should NOT run runaway turns
    const s1 = await fetch(`${base}/api/rooms/${solo.room.code}/step-out`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${g1.token}` },
    });
    expect(s1.status).toBe(200);
    const s2 = await fetch(`${base}/api/rooms/${solo.room.code}/step-out`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${g2.token}` },
    });
    expect(s2.status).toBe(200);
    const afterStepOut = (await s2.json()) as { room: { version: number } };
    await new Promise((r) => setTimeout(r, 80));
    const recheck = (await (await fetch(`${base}/api/rooms/${solo.room.code}`)).json()) as {
      room: { version: number; status: string };
    };
    expect(recheck.room.version).toBe(afterStepOut.room.version);
    expect(recheck.room.status).toBe('playing');

    // Non-host can close when host is offline & no other online humans
    const closeAbandoned = await fetch(`${base}/api/rooms/${solo.room.code}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${g2.token}` },
    });
    expect(closeAbandoned.status).toBe(200);
    expect((await fetch(`${base}/api/rooms/${solo.room.code}`)).status).toBe(404);
  });

  it('archives completed matches on GAME_OVER and serves /api/matches/:matchId and /api/matches/recent', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'meepletable-archive-'));
    const dbPath = join(dir, 'archive.sqlite');
    const ctx = await createServer({ dbPath, botDelayMs: 0, rateLimit: false });
    cleanups.push(async () => {
      await ctx.close();
      rmSync(dir, { recursive: true, force: true });
    });

    await ctx.app.listen({ port: 0, host: '127.0.0.1' });
    const addr = ctx.app.server.address();
    if (!addr || typeof addr === 'string') throw new Error('Expected TCP address');
    const base = `http://127.0.0.1:${addr.port}`;

    // Unknown match returns 404
    const missing = await fetch(`${base}/api/matches/NOPE-1`);
    expect(missing.status).toBe(404);

    const g1 = (await (
      await fetch(`${base}/api/guest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Archiver' }),
      })
    ).json()) as { token: string; profile: { id: string } };

    const { room: created } = (await (
      await fetch(`${base}/api/rooms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g1.token}` },
        body: JSON.stringify({ gameId: 'faraway' }),
      })
    ).json()) as { room: { code: string } };

    await fetch(`${base}/api/rooms/${created.code}/bot`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${g1.token}` },
    });
    await fetch(`${base}/api/rooms/${created.code}/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g1.token}` },
      body: JSON.stringify({ seed: 123 }),
    });

    // Play out the rest of the human turns using suggestBotAction until GAME_OVER
    const testDb = openDatabase(dbPath);
    cleanups.push(() => testDb.close());
    const testRepo = new Repository(testDb);
    const game = createDefaultRegistry().get('faraway');
    const runner = new GameRunner(game);
    let finishedDetail: { status: string; archiveMatchId?: string; version: number } | null = null;
    for (let step = 0; step < 60; step++) {
      const rec = testRepo.getRoom(created.code)!;
      if (rec.status === 'finished') {
        finishedDetail = (
          (await (await fetch(`${base}/api/rooms/${created.code}`)).json()) as {
            room: { status: string; archiveMatchId?: string; version: number };
          }
        ).room;
        break;
      }
      if (!rec.activePlayerIds.includes(g1.profile.id)) break;
      const snap = {
        gameId: rec.gameId,
        version: rec.version,
        rngState: rec.rngState ?? 0,
        players: rec.players,
        state: rec.state,
        undoStack: rec.undoStack,
        log: [],
        createdAt: rec.createdAt,
        updatedAt: rec.updatedAt,
      };
      const action = runner.suggestBotAction(snap, g1.profile.id, rec.version, 'tactical');
      expect(action).toBeTruthy();
      const actRes = await fetch(`${base}/api/rooms/${created.code}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g1.token}` },
        body: JSON.stringify({ action, expectedVersion: rec.version }),
      });
      expect(actRes.status).toBe(200);
    }

    expect(finishedDetail?.status).toBe('finished');
    expect(finishedDetail?.archiveMatchId).toBe(`${created.code}-${finishedDetail?.version}`);

    const archiveRes = await fetch(`${base}/api/matches/${finishedDetail!.archiveMatchId}`);
    expect(archiveRes.status).toBe(200);
    const { match } = (await archiveRes.json()) as {
      match: { matchId: string; gameId: string; roomCode: string; scores: unknown[]; winnerName: string };
    };
    expect(match.matchId).toBe(finishedDetail!.archiveMatchId);
    expect(match.gameId).toBe('faraway');
    expect(match.roomCode).toBe(created.code);
    expect(match.scores.length).toBe(2);
    expect(match.winnerName.length).toBeGreaterThan(0);

    const recentRes = await fetch(`${base}/api/matches/recent?gameId=faraway&limit=5`);
    expect(recentRes.status).toBe(200);
    const { matches } = (await recentRes.json()) as { matches: Array<{ matchId: string }> };
    expect(matches.some((m) => m.matchId === match.matchId)).toBe(true);
  });

  it('randomizes play order on startGame and rematch while preserving teams in Decrypto', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'meepletable-order-'));
    const dbPath = join(dir, 'order.sqlite');
    const ctx = await createServer({ dbPath, botDelayMs: 0, rateLimit: false });
    cleanups.push(async () => {
      await ctx.close();
      rmSync(dir, { recursive: true, force: true });
    });

    await ctx.app.listen({ port: 0, host: '127.0.0.1' });
    const addr = ctx.app.server.address();
    if (!addr || typeof addr === 'string') throw new Error('Expected TCP address');
    const base = `http://127.0.0.1:${addr.port}`;

    const host = (await (
      await fetch(`${base}/api/guest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Host' }),
      })
    ).json()) as { token: string; profile: { id: string } };

    // 1. Non-team game (Century: Spice Road) with 4 players across 12 rematches
    const { room: cRoom } = (await (
      await fetch(`${base}/api/rooms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${host.token}` },
        body: JSON.stringify({ gameId: 'century-spice-road' }),
      })
    ).json()) as { room: { code: string } };
    for (let i = 0; i < 3; i++) {
      await fetch(`${base}/api/rooms/${cRoom.code}/bot`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${host.token}` },
      });
    }
    const cStart = (await (
      await fetch(`${base}/api/rooms/${cRoom.code}/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${host.token}` },
        body: JSON.stringify({}),
      })
    ).json()) as { room: { players: Array<{ id: string }>; activePlayerIds: string[] } };
    const expectedIds = cStart.room.players.map((p) => p.id).sort();
    const firstSeats = new Set<string>([cStart.room.players[0]!.id]);

    for (let i = 0; i < 12; i++) {
      const rm = (await (
        await fetch(`${base}/api/rooms/${cRoom.code}/rematch`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${host.token}` },
        })
      ).json()) as { room: { players: Array<{ id: string }> } };
      expect(rm.room.players.map((p) => p.id).sort()).toEqual(expectedIds);
      firstSeats.add(rm.room.players[0]!.id);
    }
    expect(firstSeats.size).toBeGreaterThan(1);

    // 2. Team game (Decrypto) preserves white/black team assignments while shuffling order
    const { room: dRoom } = (await (
      await fetch(`${base}/api/rooms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${host.token}` },
        body: JSON.stringify({ gameId: 'decrypto' }),
      })
    ).json()) as { room: { code: string } };
    for (let i = 0; i < 3; i++) {
      await fetch(`${base}/api/rooms/${dRoom.code}/bot`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${host.token}` },
      });
    }
    const dLobby = (await (await fetch(`${base}/api/rooms/${dRoom.code}`)).json()) as {
      room: { players: Array<{ id: string; team?: string }> };
    };
    const originalTeams = new Map(dLobby.room.players.map((p) => [p.id, p.team]));

    const dStart = (await (
      await fetch(`${base}/api/rooms/${dRoom.code}/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${host.token}` },
        body: JSON.stringify({}),
      })
    ).json()) as { room: { players: Array<{ id: string; team?: string }> } };
    const orders = new Set<string>([dStart.room.players.map((p) => p.id).join(',')]);
    for (const p of dStart.room.players) {
      expect(p.team).toBe(originalTeams.get(p.id));
    }

    for (let i = 0; i < 10; i++) {
      const rm = (await (
        await fetch(`${base}/api/rooms/${dRoom.code}/rematch`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${host.token}` },
        })
      ).json()) as { room: { players: Array<{ id: string; team?: string }> } };
      for (const p of rm.room.players) {
        expect(p.team).toBe(originalTeams.get(p.id));
      }
      orders.add(rm.room.players.map((p) => p.id).join(','));
    }
    expect(orders.size).toBeGreaterThan(1);
  });

  it('restricts /api/activity to secret admin key and never leaks tokens, recovery PINs, or room codes', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'meepletable-activity-'));
    const dbPath = join(dir, 'activity.sqlite');
    const adminKey = 'secret-club-key';
    const ctx = await createServer({
      dbPath,
      botDelayMs: 0,
      rateLimit: false,
      adminActivityKey: adminKey,
    });
    cleanups.push(async () => {
      await ctx.close();
      rmSync(dir, { recursive: true, force: true });
    });

    await ctx.app.listen({ port: 0, host: '127.0.0.1' });
    const addr = ctx.app.server.address();
    if (!addr || typeof addr === 'string') throw new Error('Expected TCP address');
    const base = `http://127.0.0.1:${addr.port}`;

    // Fail closed with 404 when missing or invalid key
    expect((await fetch(`${base}/api/activity`)).status).toBe(404);
    expect(
      (await fetch(`${base}/api/activity`, { headers: { 'x-admin-key': 'wrong' } })).status,
    ).toBe(404);

    // Fail closed when no admin key is configured
    const unconfigured = await createServer({
      dbPath: join(dir, 'no-key.sqlite'),
      botDelayMs: 0,
      rateLimit: false,
      adminActivityKey: '',
    });
    cleanups.push(async () => unconfigured.close());
    await unconfigured.app.listen({ port: 0, host: '127.0.0.1' });
    const uncfgAddr = unconfigured.app.server.address();
    if (!uncfgAddr || typeof uncfgAddr === 'string') throw new Error('Expected TCP address');
    expect((await fetch(`http://127.0.0.1:${uncfgAddr.port}/api/activity`)).status).toBe(404);

    const createGuest = async (name: string) => {
      const r = await fetch(`${base}/api/guest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, avatar: '🦊', color: '#f59e0b' }),
      });
      return (await r.json()) as { token: string; profile: { id: string; recoveryCode: string } };
    };

    const g1 = await createGuest('ActivityAlice');
    const g2 = await createGuest('ActivityBob');
    const roomRes = (await (
      await fetch(`${base}/api/rooms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g1.token}` },
        body: JSON.stringify({ gameId: 'dixit' }),
      })
    ).json()) as { room: { code: string } };
    await fetch(`${base}/api/rooms/${roomRes.room.code}/join`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${g2.token}` },
    });

    await ctx.matches.save({
      matchId: `${roomRes.room.code}-1`,
      roomCode: roomRes.room.code,
      gameId: 'dixit',
      gameName: 'Dixit',
      finishedAt: Date.now(),
      winnerName: 'ActivityAlice',
      players: [
        { id: g1.profile.id, name: 'ActivityAlice', avatar: '🦊', color: '#f59e0b', isBot: false },
        { id: g2.profile.id, name: 'ActivityBob', avatar: '🦉', color: '#3b82f6', isBot: false },
      ],
      scores: [
        { playerId: g1.profile.id, score: 31, rank: 1 },
        { playerId: g2.profile.id, score: 22, rank: 2 },
      ],
      sessionStandings: [],
    });

    const actRes = await fetch(`${base}/api/activity`, {
      headers: { 'x-admin-key': adminKey },
    });
    expect(actRes.status).toBe(200);
    const bodyText = await actRes.text();
    expect(bodyText).not.toContain(g1.profile.recoveryCode);
    expect(bodyText).not.toContain(g2.profile.recoveryCode);
    expect(bodyText).not.toContain('tokenHash');

    const act = JSON.parse(bodyText) as {
      online: { activeRooms: number; connectedSockets: number };
      totalPlayers: number;
      totalArchivedMatches: number;
      activeTables: Array<{ gameName: string; code?: string; humanPlayers: Array<{ name: string }> }>;
      recentPlayers: Array<{ id: string; name: string; matchesCompleted: number; wins: number; gamesPlayed: string[] }>;
      recentMatches: Array<{ matchId: string }>;
    };

    expect(act.totalPlayers).toBeGreaterThanOrEqual(2);
    expect(act.totalArchivedMatches).toBeGreaterThanOrEqual(1);
    expect(act.activeTables.every((t) => !('code' in t))).toBe(true);
    const alice = act.recentPlayers.find((p) => p.id === g1.profile.id);
    expect(alice).toBeTruthy();
    expect(alice?.matchesCompleted).toBe(1);
    expect(alice?.wins).toBe(1);
    expect(alice?.gamesPlayed).toContain('Dixit');

    const recentRes = await fetch(`${base}/api/matches/recent`);
    expect(recentRes.status).toBe(200);
    const recentJson = (await recentRes.json()) as { matches: Array<{ matchId: string }> };
    expect(recentJson.matches.some((m) => m.matchId === `${roomRes.room.code}-1`)).toBe(true);
  });

  it('serves ICE config and enforces P2P voice channel isolation, invites, and team-switch eviction', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'meepletable-voice-'));
    const dbPath = join(dir, 'voice.sqlite');
    const ctx = await createServer({ dbPath, botDelayMs: 0, rateLimit: false });
    cleanups.push(async () => {
      await ctx.close();
      rmSync(dir, { recursive: true, force: true });
    });

    await ctx.app.listen({ port: 0, host: '127.0.0.1' });
    const addr = ctx.app.server.address();
    if (!addr || typeof addr === 'string') throw new Error('Expected TCP address');
    const base = `http://127.0.0.1:${addr.port}`;
    const wsBase = `ws://127.0.0.1:${addr.port}/ws`;

    // 1. Default ICE config endpoint requires guest auth and disables caching
    const unauthCfgRes = await fetch(`${base}/api/voice/config`);
    expect(unauthCfgRes.status).toBe(401);

    const createGuest = async (name: string) => {
      const r = await fetch(`${base}/api/guest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      return (await r.json()) as { token: string; profile: { id: string; name: string } };
    };

    const g1 = await createGuest('VoiceP1');
    const g2 = await createGuest('VoiceP2');
    const g3 = await createGuest('VoiceP3');

    const cfgRes = await fetch(`${base}/api/voice/config`, {
      headers: { Authorization: `Bearer ${g1.token}` },
    });
    expect(cfgRes.status).toBe(200);
    expect(cfgRes.headers.get('cache-control')).toContain('no-store');
    const cfg = (await cfgRes.json()) as { iceServers: Array<{ urls: string }> };
    expect(cfg.iceServers.length).toBeGreaterThanOrEqual(1);

    const { room } = (await (
      await fetch(`${base}/api/rooms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g1.token}` },
        body: JSON.stringify({ gameId: 'decrypto' }),
      })
    ).json()) as { room: { code: string } };

    await fetch(`${base}/api/rooms/${room.code}/join`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${g2.token}` },
    });
    await fetch(`${base}/api/rooms/${room.code}/join`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${g3.token}` },
    });

    // Place g1 on white, g2 on black, g3 on white
    await fetch(`${base}/api/rooms/${room.code}/team`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g1.token}` },
      body: JSON.stringify({ team: 'white' }),
    });
    await fetch(`${base}/api/rooms/${room.code}/team`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g2.token}` },
      body: JSON.stringify({ team: 'black' }),
    });
    await fetch(`${base}/api/rooms/${room.code}/team`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g3.token}` },
      body: JSON.stringify({ team: 'white' }),
    });

    const openWs = async (token: string) => {
      const ws = new WebSocket(`${wsBase}?room=${room.code}`);
      await new Promise<void>((res, rej) => {
        ws.once('open', () => res());
        ws.once('error', rej);
      });
      const authed = nextWsMessage(ws, (m) => m.type === 'voice_state');
      ws.send(JSON.stringify({ type: 'auth', token }));
      await authed;
      cleanups.push(() => {
        ws.close();
      });
      return ws;
    };

    const ws1 = await openWs(g1.token);
    const ws2 = await openWs(g2.token);
    const ws3 = await openWs(g3.token);

    // 2. White-team player cannot join black team's voice channel
    const denyErr = nextWsMessage(ws1, (m) => m.type === 'error');
    ws1.send(JSON.stringify({ type: 'voice_join', channel: 'team:black' }));
    expect((await denyErr).type).toBe('error');

    // 3. White-team player joins team:white, black-team joins team:black
    const v1 = nextWsMessage(ws1, (m) => m.type === 'voice_state' && m.peers.length === 1);
    ws1.send(JSON.stringify({ type: 'voice_join', channel: 'team:white' }));
    await v1;

    const v2 = nextWsMessage(ws2, (m) => m.type === 'voice_state' && m.peers.length === 2);
    ws2.send(JSON.stringify({ type: 'voice_join', channel: 'team:black' }));
    await v2;

    // Cross-channel WebRTC signal from team:white -> team:black MUST be dropped
    let g2GotCrossSignal = false;
    const crossSpy = (raw: WebSocket.RawData) => {
      const m = JSON.parse(raw.toString()) as ServerMessage;
      if (m.type === 'voice_signal') g2GotCrossSignal = true;
    };
    ws2.on('message', crossSpy);
    ws1.send(
      JSON.stringify({
        type: 'voice_signal',
        targetPlayerId: g2.profile.id,
        channel: 'team:white',
        signal: { kind: 'offer', sdp: 'v=0' },
      }),
    );
    await new Promise((r) => setTimeout(r, 80));
    ws2.off('message', crossSpy);
    expect(g2GotCrossSignal).toBe(false);

    // 4. Team switch in Lobby automatically moves g1 from team:white to table
    const evicted = nextWsMessage(
      ws1,
      (m) =>
        m.type === 'voice_state' &&
        m.peers.some((p) => p.playerId === g1.profile.id && p.channel === 'table'),
    );
    await fetch(`${base}/api/rooms/${room.code}/team`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g1.token}` },
      body: JSON.stringify({ team: 'black' }),
    });
    await evicted;

    // 5. Private 1-on-1 DM channel invite, isolation against g3, and signal forwarding
    const dmChannel = makeVoiceDmChannel(g1.profile.id, g2.profile.id);
    const inviteRecv = nextWsMessage(ws2, (m) => m.type === 'voice_invite');
    ws1.send(JSON.stringify({ type: 'voice_invite', targetPlayerId: g2.profile.id }));
    const inv = (await inviteRecv) as Extract<ServerMessage, { type: 'voice_invite' }>;
    expect(inv.channel).toBe(dmChannel);

    // Third-party g3 MUST be rejected from joining g1:g2 DM channel
    const dmReject = nextWsMessage(ws3, (m) => m.type === 'error');
    ws3.send(JSON.stringify({ type: 'voice_join', channel: dmChannel }));
    expect((await dmReject).type).toBe('error');

    // g1 & g2 both join DM -> signal relays directly
    const dm1 = nextWsMessage(
      ws1,
      (m) =>
        m.type === 'voice_state' &&
        m.peers.some((p) => p.playerId === g1.profile.id && p.channel === dmChannel),
    );
    ws1.send(JSON.stringify({ type: 'voice_update', channel: dmChannel }));
    await dm1;

    const dm2 = nextWsMessage(
      ws2,
      (m) =>
        m.type === 'voice_state' &&
        m.peers.some((p) => p.playerId === g2.profile.id && p.channel === dmChannel),
    );
    ws2.send(JSON.stringify({ type: 'voice_update', channel: dmChannel }));
    await dm2;

    // Malformed signal payload in the same channel MUST be dropped
    let g2GotBadSignal = false;
    const badSpy = (raw: WebSocket.RawData) => {
      const m = JSON.parse(raw.toString()) as ServerMessage;
      if (m.type === 'voice_signal') g2GotBadSignal = true;
    };
    ws2.on('message', badSpy);
    ws1.send(
      JSON.stringify({
        type: 'voice_signal',
        targetPlayerId: g2.profile.id,
        channel: dmChannel,
        signal: { kind: 'offer', sdp: '' },
      }),
    );
    await new Promise((r) => setTimeout(r, 80));
    ws2.off('message', badSpy);
    expect(g2GotBadSignal).toBe(false);

    const sigRecv = nextWsMessage(ws2, (m) => m.type === 'voice_signal');
    ws1.send(
      JSON.stringify({
        type: 'voice_signal',
        targetPlayerId: g2.profile.id,
        channel: dmChannel,
        signal: { kind: 'offer', sdp: 'v=0-dm' },
      }),
    );
    const sig = (await sigRecv) as Extract<ServerMessage, { type: 'voice_signal' }>;
    expect(sig.fromPlayerId).toBe(g1.profile.id);
    expect(sig.channel).toBe(dmChannel);
    expect(sig.signal).toEqual({ kind: 'offer', sdp: 'v=0-dm' });

    // Decline notification works cleanly
    const declinedRecv = nextWsMessage(ws1, (m) => m.type === 'voice_invite_declined');
    ws2.send(
      JSON.stringify({
        type: 'voice_invite_response',
        fromPlayerId: g1.profile.id,
        accept: false,
      }),
    );
    const declined = (await declinedRecv) as Extract<ServerMessage, { type: 'voice_invite_declined' }>;
    expect(declined.byPlayerId).toBe(g2.profile.id);

    // Disconnect cleanup removes g2 from voice state
    const leftState = nextWsMessage(
      ws1,
      (m) => m.type === 'voice_state' && !m.peers.some((p) => p.playerId === g2.profile.id),
    );
    ws2.close();
    await leftState;
  });
});
