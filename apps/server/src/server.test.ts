import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import type { ServerMessage } from '@meepletable/engine';
import { createServer, type ServerContext } from './app.js';
import { openDatabase } from './db/schema.js';
import { Repository } from './db/repository.js';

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
    expect(gamesData.games).toHaveLength(8);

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

    const makeRoom = (code: string, status: 'lobby' | 'playing' | 'finished', updatedAt: number, hostId: string) => {
      repo.saveRoom({
        code,
        gameId: 'jungo',
        hostId,
        mode: 'live',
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
        players: [{ id: hostId, name: hostId, avatar: 'A', color: '#000', isBot: false, connected: false }],
      });
      repo.appendLog(code, { seq: 1, playerId: hostId, summary: 'init', timestamp: updatedAt });
      repo.appendChat(code, 'public', hostId, 'Host', 'hi', updatedAt);
    };

    makeRoom('LOBOLD', 'lobby', now - 25 * H, 'g-fresh');
    makeRoom('LOBPRO', 'lobby', now - 25 * H, 'g-old-active'); // protected
    makeRoom('PLYOLD', 'playing', now - 15 * D, 'g-fresh');
    makeRoom('FINOLD', 'finished', now - 31 * D, 'g-fresh');
    makeRoom('FINNEW', 'finished', now - 2 * D, 'g-fresh');
    makeRoom('PLYNEW', 'playing', now - 1 * D, 'g-fresh');
    makeRoom('LOBNEW', 'lobby', now - 1 * H, 'g-fresh');

    const res = repo.pruneData({
      now,
      protectedRoomCodes: new Set(['LOBPRO']),
      maxRooms: 3, // LOBPRO (protected) + FINNEW (evicted by FIFO as oldest finished) + PLYNEW + LOBNEW -> keep 3
      runMaintenance: false,
    });

    expect(res.deletedByTtl).toBe(3); // LOBOLD, PLYOLD, FINOLD
    expect(res.deletedByFifo).toBe(1); // FINNEW evicted first among remaining non-protected
    expect(res.deletedGuests).toBe(1); // g-old-orphan only

    expect(repo.getRoom('LOBOLD')).toBeNull();
    expect(repo.getRoom('PLYOLD')).toBeNull();
    expect(repo.getRoom('FINOLD')).toBeNull();
    expect(repo.getRoom('FINNEW')).toBeNull();
    expect(repo.getRoom('LOBPRO')).not.toBeNull();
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
});
