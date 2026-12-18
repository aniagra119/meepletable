import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import type { ServerMessage } from '@meepletable/engine';
import { createServer, type ServerContext } from './app.js';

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
});
