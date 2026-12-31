import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import type { RoomDetail, ServerMessage } from '@meepletable/engine';
import { createServer, type ServerContext } from './app.js';

const cleanups: Array<() => Promise<void> | void> = [];

afterEach(async () => {
  while (cleanups.length > 0) {
    const fn = cleanups.pop()!;
    await fn();
  }
});

async function bootServer(botDelayMs = 0): Promise<{
  ctx: ServerContext;
  base: string;
  wsBase: string;
}> {
  const dir = mkdtempSync(join(tmpdir(), 'meepletable-e2e-'));
  const dbPath = join(dir, 'e2e.sqlite');
  cleanups.push(() => rmSync(dir, { recursive: true, force: true }));

  const ctx = await createServer({ dbPath, botDelayMs });
  cleanups.push(() => ctx.close());
  await ctx.app.listen({ port: 0, host: '127.0.0.1' });
  const addr = ctx.app.server.address();
  if (!addr || typeof addr === 'string') throw new Error('Expected TCP address');
  return {
    ctx,
    base: `http://127.0.0.1:${addr.port}`,
    wsBase: `ws://127.0.0.1:${addr.port}`,
  };
}

async function apiJson<T>(
  base: string,
  path: string,
  opts: RequestInit = {},
  token?: string,
): Promise<{ status: number; data: T & { error?: string } }> {
  const res = await fetch(`${base}${path}`, {
    ...opts,
    headers: {
      ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(opts.headers || {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  return { status: res.status, data };
}

function nextWsMsg(
  ws: WebSocket,
  predicate: (m: ServerMessage) => boolean,
  timeoutMs = 5000,
): Promise<ServerMessage> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off('message', onMsg);
      reject(new Error('WS message timeout'));
    }, timeoutMs);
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

async function connectSocket(wsUrl: string): Promise<{ ws: WebSocket; initial: RoomDetail }> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    const timer = setTimeout(() => reject(new Error('WS connect timeout')), 4000);
    ws.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    ws.on('message', function onFirst(raw) {
      const msg = JSON.parse(raw.toString()) as ServerMessage;
      if (msg.type === 'room_state') {
        clearTimeout(timer);
        ws.off('message', onFirst);
        resolve({ ws, initial: msg.room });
      }
    });
  });
}

// Pure masked-view action picker for every game (no peeking into server internals!)
function pickActionFromView(gameId: string, view: Record<string, any>, viewerId: string): unknown {
  const players = view.players as Array<Record<string, any>>;
  const me = players.find((p) => p.id === viewerId)!;

  switch (gameId) {
    case 'century-spice-road': {
      if (view.phase === 'DISCARD_EXCESS') {
        const total = Object.values(me.caravan as Record<string, number>).reduce((a, b) => a + b, 0);
        const need = total - 10;
        const spices: string[] = [];
        const temp = { ...(me.caravan as Record<string, number>) };
        for (const s of ['yellow', 'red', 'green', 'brown']) {
          while ((temp[s] ?? 0) > 0 && spices.length < need) {
            temp[s]! -= 1;
            spices.push(s);
          }
        }
        return { type: 'DISCARD_EXCESS', spices };
      }
      const canAfford = (cost: Record<string, number>) =>
        ['yellow', 'red', 'green', 'brown'].every(
          (s) => (me.caravan[s] ?? 0) >= (cost[s] ?? 0),
        );
      for (let i = 0; i < view.pointRow.length; i++) {
        if (canAfford(view.pointRow[i].cost)) {
          return { type: 'CLAIM_POINT', rowIndex: i };
        }
      }
      if ((me.hand as unknown[]).length < 6 && view.merchantRow.length > 0) {
        return { type: 'ACQUIRE_MERCHANT', rowIndex: 0, paymentSpices: [] };
      }
      for (const c of me.hand as Array<Record<string, any>>) {
        if (c.kind === 'trade' && c.give && canAfford(c.give)) {
          return { type: 'PLAY_MERCHANT', cardId: c.id, repeat: 1 };
        }
        if (c.kind === 'upgrade') {
          const steps: string[] = [];
          const copy = { ...(me.caravan as Record<string, number>) };
          const maxSteps = c.upgradeSteps ?? 2;
          const upOrder = ['yellow', 'red', 'green'];
          for (let k = 0; k < maxSteps; k++) {
            const pick = upOrder.find((s) => (copy[s] ?? 0) > 0);
            if (!pick) break;
            copy[pick]! -= 1;
            const next = pick === 'yellow' ? 'red' : pick === 'red' ? 'green' : 'brown';
            copy[next] = (copy[next] ?? 0) + 1;
            steps.push(pick);
          }
          if (steps.length > 0) return { type: 'PLAY_MERCHANT', cardId: c.id, upgradeSteps: steps };
        }
        if (c.kind === 'produce') return { type: 'PLAY_MERCHANT', cardId: c.id };
      }
      return { type: 'REST' };
    }

    case 'wingspan': {
      if (view.phase === 'OPENING_DRAFT') {
        const birds = (me.draftPool ?? []).slice(0, 2).map((b: any) => b.id);
        return {
          type: 'SUBMIT_OPENING_DRAFT',
          keepBirdIds: birds,
          discardFoods: ['invertebrate', 'seed'].slice(0, birds.length),
          bonusCardId: me.bonusDraftPool[0].id,
        };
      }
      if (view.phase === 'RESOLVING' && view.pendingStep) {
        const step = view.pendingStep;
        if (step.kind === 'PICK_FEEDER_DICE') {
          for (let i = 0; i < view.birdfeeder.length; i++) {
            const d = view.birdfeeder[i];
            if (d === 'invertebrate_or_seed') {
              const pick = !step.allowed || step.allowed.includes('invertebrate') ? 'invertebrate' : step.allowed.includes('seed') ? 'seed' : null;
              if (pick) return { type: 'TAKE_FEEDER_DIE', dieIndex: i, asFood: pick };
            } else if (!step.allowed || step.allowed.includes(d)) {
              return { type: 'TAKE_FEEDER_DIE', dieIndex: i };
            }
          }
          return { type: 'SKIP_STEP' };
        }
        if (step.kind === 'LAY_EGGS') {
          const targets: Array<{ habitat: string; slotIndex: number }> = [];
          for (const h of ['forest', 'grassland', 'wetland']) {
            (me.habitats[h] as Array<any>).forEach((b, idx) => {
              if (!step.nestFilter || b.card.nest === step.nestFilter || b.card.nest === 'star') {
                let space = b.card.eggLimit - b.eggs;
                while (space > 0 && targets.length < step.remaining) {
                  targets.push({ habitat: h, slotIndex: idx });
                  space--;
                }
              }
            });
          }
          return targets.length > 0 ? { type: 'PLACE_EGGS', targets } : { type: 'SKIP_STEP' };
        }
        if (step.kind === 'DRAW_CARDS') {
          return view.birdDeckCount > 0 || view.birdDiscardCount > 0
            ? { type: 'DRAW_BIRD_CARD', source: 'deck' }
            : view.birdTray.length > 0
              ? { type: 'DRAW_BIRD_CARD', source: 'tray', trayIndex: 0 }
              : { type: 'SKIP_STEP' };
        }
        if (step.kind === 'KEEP_DRAWN_CARDS') {
          return {
            type: 'KEEP_CARDS',
            keepIds: step.drawn.slice(0, step.keepCount).map((c: any) => c.id),
          };
        }
        return { type: 'SKIP_STEP' };
      }
      return { type: 'ACTIVATE_HABITAT', habitat: 'forest' };
    }

    case 'decrypto': {
      if (view.phase === 'ROUND_RESULT') return { type: 'NEXT_ROUND' };
      const myTeam = view.teams[view.viewerTeam];
      if (view.phase === 'ENCRYPT') {
        return { type: 'SUBMIT_CLUES', clues: ['SignalA', 'SignalB', 'SignalC'] };
      }
      if (myTeam.myEncryptorId !== viewerId && !myTeam.hasSubmittedDecrypt) {
        return { type: 'SUBMIT_DECRYPT', guess: [1, 2, 3] };
      }
      return { type: 'SUBMIT_INTERCEPT', guess: [1, 2, 3] };
    }

    case 'faraway': {
      if (view.phase === 'SELECT_REGION') {
        return { type: 'PLAY_REGION', cardId: me.hand[0].id };
      }
      if (me.needsDraftPick && view.centerMarket.length > 0) {
        return { type: 'DRAFT_REGION', cardId: view.centerMarket[0].id };
      }
      if (me.needsSanctuaryPick && me.sanctuaryChoices?.length > 0) {
        return { type: 'PICK_SANCTUARY', sanctuaryId: me.sanctuaryChoices[0].id };
      }
      return null;
    }

    case 'classic-art': {
      if (view.phase === 'HIGH_RISK_BET') return { type: 'SKIP_HIGH_RISK' };
      if (view.phase === 'SEASON_SUMMARY') return { type: 'NEXT_SEASON' };
      const hand = me.hand as Array<any>;
      const played = hand.slice(0, Math.min(2, hand.length)).map((c) => c.id);
      const discardCardId = hand.length === 3 ? hand[2]?.id : undefined;
      return { type: 'PLAY_TURN', cardIds: played, ...(discardCardId ? { discardCardId } : {}) };
    }

    case 'skull-king': {
      if (view.phase === 'BIDDING') return { type: 'SUBMIT_BID', bid: 0 };
      if (view.phase === 'ROUND_SUMMARY') return { type: 'NEXT_ROUND' };
      const cardId = view.legalCardIds[0];
      const card = (me.hand as Array<any>).find((c) => c.id === cardId);
      return card?.kind === 'tigress'
        ? { type: 'PLAY_CARD', cardId, tigressAs: 'pirate' }
        : { type: 'PLAY_CARD', cardId };
    }

    case 'jungo': {
      if (view.phase === 'ROUND_END') return { type: 'START_NEXT_ROUND' };
      if (view.phase === 'RESOLVE_BEATEN') return { type: 'DISCARD_BEATEN' };
      const beats = (len: number, val: number) =>
        !view.table ||
        len > view.table.cards.length ||
        (len === view.table.cards.length && val > view.table.declaredValue);
      if (view.phase === 'RESOLVE_DRAWN') {
        const drawn = view.drawnCard;
        for (const v of drawn.values) {
          if (beats(1, v)) {
            return { type: 'PLAY_JUNGO', insertDrawnAt: -1, startIndex: 0, endIndex: 0, declaredValue: v };
          }
        }
        return { type: 'DISCARD_DRAWN' };
      }
      const hand = me.hand as Array<{ values: number[] }>;
      for (let s = 0; s < hand.length; s++) {
        for (const v of hand[s]!.values) {
          let e = s;
          while (e + 1 < hand.length && hand[e + 1]!.values.includes(v)) e++;
          if (beats(e - s + 1, v)) {
            return { type: 'PLAY_COMBO', startIndex: s, endIndex: e, declaredValue: v };
          }
        }
      }
      return view.deckCount + view.discardCount > 0 ? { type: 'DRAW_CARD' } : { type: 'PASS_EMPTY_DECK' };
    }

    case 'dixit': {
      if (view.phase === 'STORYTELLER_CLUE') {
        return { type: 'SUBMIT_STORYTELLER_CLUE', cardId: me.hand[0].id, clue: 'Drifting lanterns' };
      }
      if (view.phase === 'SUBMIT_DECOYS') {
        return {
          type: 'SUBMIT_DECOYS',
          cardIds: (me.hand as Array<any>).slice(0, view.decoysRequired).map((c) => c.id),
        };
      }
      if (view.phase === 'VOTE') {
        const target = (view.pool as Array<any>).find((e) => !e.isYours);
        return { type: 'SUBMIT_VOTE', slotIndex: target.slotIndex };
      }
      if (view.phase === 'ROUND_REVEAL') return { type: 'NEXT_ROUND' };
      return null;
    }

    case 'splendor': {
      if (view.phase === 'CHOOSE_NOBLE') {
        return { type: 'CHOOSE_NOBLE', nobleId: view.eligibleNobleIds[0] };
      }
      if (view.phase === 'RETURN_TOKENS') {
        const excess = me.tokenCount - 10;
        const ret: Record<string, number> = {};
        let left = excess;
        for (const c of ['white', 'blue', 'green', 'red', 'black', 'gold']) {
          const take = Math.min(left, me.tokens[c] ?? 0);
          if (take > 0) {
            ret[c] = take;
            left -= take;
          }
          if (left === 0) break;
        }
        return { type: 'RETURN_TOKENS', tokens: ret };
      }
      const colors = ['white', 'blue', 'green', 'red', 'black'];
      // Buy first affordable card if possible
      const canBuy = (card: any) => {
        let gold = 0;
        for (const c of colors) {
          const need = Math.max(0, (card.cost?.[c] ?? 0) - (me.bonuses?.[c] ?? 0));
          gold += Math.max(0, need - (me.tokens?.[c] ?? 0));
        }
        return (me.tokens?.gold ?? 0) >= gold;
      };
      for (const tier of [3, 2, 1]) {
        for (const card of view.market[tier] as Array<any>) {
          if (card && canBuy(card)) {
            return { type: 'BUY_CARD', source: 'market', tier, cardId: card.id };
          }
        }
      }
      const avail = colors.filter((c) => (view.supply[c] ?? 0) > 0);
      if (avail.length > 0 && me.tokenCount < 10) {
        return { type: 'TAKE_GEMS', gems: avail.slice(0, Math.min(3, avail.length)) };
      }
      if (me.reservedCount < 3) {
        for (const tier of [1, 2, 3]) {
          const c = (view.market[tier] as Array<any>).find(Boolean);
          if (c) return { type: 'RESERVE_CARD', tier, cardId: c.id };
        }
      }
      return { type: 'TAKE_GEMS', gems: avail.slice(0, Math.min(3, avail.length)) };
    }

    case 'flip-7': {
      if (view.phase === 'ROUND_SUMMARY') return { type: 'NEXT_ROUND' };
      if (view.phase === 'RESOLVE_ACTION') {
        return { type: 'RESOLVE_ACTION', targetPlayerId: view.pendingAction.validTargetIds[0] };
      }
      if (me.numbers.length >= 3 && !me.hasSecondChance) return { type: 'STAY' };
      return { type: 'HIT' };
    }

    case 'flip-7-vengeance': {
      if (view.phase === 'ROUND_SUMMARY') return { type: 'NEXT_ROUND' };
      if (view.phase === 'RESOLVE_MODIFIER') {
        return { type: 'ASSIGN_MODIFIER', targetPlayerId: view.pendingItem.validTargetIds[0] };
      }
      if (view.phase === 'RESOLVE_ACTION') {
        const act = view.pendingItem.card.action;
        const targets: string[] = view.pendingItem.validTargetIds;
        if (act === 'flip_four' || act === 'just_one_more') {
          return { type: 'RESOLVE_ACTION', targetPlayerId: targets[0] };
        }
        const cardsOf = (id: string) => {
          const p = (view.players as Array<any>).find((x) => x.id === id);
          return [...(p?.numbers ?? []), ...(p?.modifiers ?? [])];
        };
        if (act === 'discard' || act === 'steal') {
          const tid = targets[0]!;
          return { type: 'RESOLVE_ACTION', targetPlayerId: tid, cardId: cardsOf(tid)[0].id };
        }
        const aId = targets[0]!;
        const bId = targets[1]!;
        return {
          type: 'RESOLVE_ACTION',
          playerAId: aId,
          cardAId: cardsOf(aId)[0].id,
          playerBId: bId,
          cardBId: cardsOf(bId)[0].id,
        };
      }
      if (me.numbers.length >= 3 && !me.hasZeroCurse) return { type: 'STAY' };
      return { type: 'HIT' };
    }

    default:
      throw new Error(`Unknown gameId: ${gameId}`);
  }
}

function assertMasking(gameId: string, view: Record<string, any>, viewerId: string) {
  const players = view.players as Array<Record<string, any>>;
  if (gameId !== 'century-spice-road') {
    for (const p of players) {
      if (p.id !== viewerId) {
        if ('hand' in p) expect(p.hand).toBeNull();
        if (gameId === 'wingspan' && view.phase !== 'GAME_OVER') expect(p.bonusCards).toBeNull();
      } else if ('hand' in p) {
        expect(p.hand).not.toBeNull();
      }
    }
  }
  if (gameId === 'skull-king' && view.phase === 'BIDDING') {
    for (const p of players) {
      if (p.id !== viewerId) expect(p.bid).toBeNull();
    }
  }
  if (gameId === 'dixit' && view.phase === 'VOTE') {
    for (const e of view.pool as Array<any>) {
      expect(e.ownerId).toBeNull();
      expect(e.voterIds).toEqual([]);
    }
  }
  if (gameId === 'faraway' && view.phase === 'SELECT_REGION') {
    for (const p of players) {
      if (p.id !== viewerId) expect('pendingCard' in p).toBe(false);
    }
  }
  if (gameId === 'jungo' && view.currentPlayerId !== viewerId) {
    expect(view.drawnCard).toBeNull();
  }
  if (gameId === 'decrypto' && view.phase !== 'GAME_OVER') {
    const rivalTeam = view.viewerTeam === 'white' ? 'black' : 'white';
    expect(view.teams[rivalTeam].keywords).toBeNull();
    expect(view.teams[rivalTeam].currentCode).toBeNull();
  }
}

describe('Complete Lobby, Turn Rotation & WebSocket E2E Verification', () => {
  it('enforces lobby authorization, min-player guards, seat management, and Recovery PIN restore', async () => {
    const { base } = await bootServer(0);

    const hRes = await apiJson<{ token: string; profile: { id: string; recoveryCode: string } }>(
      base,
      '/api/guest',
      { method: 'POST', body: JSON.stringify({ name: 'HostAva', avatar: '🦊' }) },
    );
    const g2Res = await apiJson<{ token: string; profile: { id: string } }>(
      base,
      '/api/guest',
      { method: 'POST', body: JSON.stringify({ name: 'GuestBen', avatar: '🐻' }) },
    );

    const hostToken = hRes.data.token;
    const guestToken = g2Res.data.token;

    const createRes = await apiJson<{ room: RoomDetail }>(
      base,
      '/api/rooms',
      { method: 'POST', body: JSON.stringify({ gameId: 'dixit', mode: 'live' }) },
      hostToken,
    );
    expect(createRes.status).toBe(201);
    const code = createRes.data.room.code;

    // Cannot start Dixit with 1 player (min 3)
    const earlyStart = await apiJson(base, `/api/rooms/${code}/start`, { method: 'POST', body: '{}' }, hostToken);
    expect(earlyStart.status).toBeGreaterThanOrEqual(400);

    // Join as GuestBen
    const joinRes = await apiJson<{ room: RoomDetail }>(base, `/api/rooms/${code}/join`, { method: 'POST' }, guestToken);
    expect(joinRes.data.room.players).toHaveLength(2);

    // Non-host rejected on host-only operations
    expect((await apiJson(base, `/api/rooms/${code}/bot`, { method: 'POST', body: '{}' }, guestToken)).status).toBeGreaterThanOrEqual(400);
    expect((await apiJson(base, `/api/rooms/${code}/settings`, { method: 'PATCH', body: JSON.stringify({ allowUndo: false }) }, guestToken)).status).toBeGreaterThanOrEqual(400);
    expect((await apiJson(base, `/api/rooms/${code}/start`, { method: 'POST', body: '{}' }, guestToken)).status).toBeGreaterThanOrEqual(400);

    // Host updates settings, removes GuestBen cleanly, then fills bots and starts Solo Bots style
    const patchRes = await apiJson<{ room: RoomDetail }>(
      base,
      `/api/rooms/${code}/settings`,
      { method: 'PATCH', body: JSON.stringify({ allowUndo: false, options: { targetScore: 20 } }) },
      hostToken,
    );
    expect(patchRes.data.room.allowUndo).toBe(false);
    expect(patchRes.data.room.options.targetScore).toBe(20);

    const rmRes = await apiJson<{ room: RoomDetail }>(
      base,
      `/api/rooms/${code}/players/${g2Res.data.profile.id}`,
      { method: 'DELETE' },
      hostToken,
    );
    expect(rmRes.data.room.players).toHaveLength(1);

    await apiJson(base, `/api/rooms/${code}/bot`, { method: 'POST', body: '{}' }, hostToken);
    await apiJson(base, `/api/rooms/${code}/bot`, { method: 'POST', body: '{}' }, hostToken);
    const startRes = await apiJson<{ room: RoomDetail }>(base, `/api/rooms/${code}/start`, { method: 'POST', body: '{}' }, hostToken);
    expect(startRes.data.room.status).toBe('playing');
    expect(startRes.data.room.players).toHaveLength(3);

    // Recovery PIN restores identical profile ID
    const recRes = await apiJson<{ profile: { id: string } }>(base, '/api/guest/recover', {
      method: 'POST',
      body: JSON.stringify({ recoveryCode: hRes.data.profile.recoveryCode }),
    });
    expect(recRes.data.profile.id).toBe(hRes.data.profile.id);
  });

  it('enforces WS ping, out-of-turn errors, version conflicts, undo, team-chat isolation & reconnect', async () => {
    const { base, wsBase } = await bootServer(0);

    const p1 = (await apiJson<{ token: string; profile: { id: string } }>(base, '/api/guest', { method: 'POST', body: JSON.stringify({ name: 'P1' }) })).data;
    const p2 = (await apiJson<{ token: string; profile: { id: string } }>(base, '/api/guest', { method: 'POST', body: JSON.stringify({ name: 'P2' }) })).data;

    // 1. Century room for Turn Order, Version Conflict, Undo & Reconnect
    const cCode = (await apiJson<{ room: RoomDetail }>(base, '/api/rooms', { method: 'POST', body: JSON.stringify({ gameId: 'century-spice-road', mode: 'live', allowUndo: true }) }, p1.token)).data.room.code;
    await apiJson(base, `/api/rooms/${cCode}/join`, { method: 'POST' }, p2.token);
    await apiJson(base, `/api/rooms/${cCode}/start`, { method: 'POST', body: JSON.stringify({ seed: 10 }) }, p1.token);

    const c1 = await connectSocket(`${wsBase}/ws?room=${cCode}&token=${p1.token}`);
    const c2 = await connectSocket(`${wsBase}/ws?room=${cCode}&token=${p2.token}`);
    cleanups.push(() => {
      c1.ws.close();
      c2.ws.close();
    });

    // Ping/pong
    const pongPromise = nextWsMsg(c1.ws, (m) => m.type === 'pong');
    c1.ws.send(JSON.stringify({ type: 'ping' }));
    expect((await pongPromise).type).toBe('pong');

    // Determine actual first/second player after randomized play order
    const firstId = c1.initial.activePlayerIds[0]!;
    const firstIsP1 = firstId === p1.profile.id;
    const first = firstIsP1 ? p1 : p2;
    const second = firstIsP1 ? p2 : p1;
    const fConn = firstIsP1 ? c1 : c2;
    const sConn = firstIsP1 ? c2 : c1;

    // Out-of-turn action from second player rejected
    const outErr = nextWsMsg(sConn.ws, (m) => m.type === 'error');
    const secondAction = pickActionFromView('century-spice-road', sConn.initial.view as any, second.profile.id);
    sConn.ws.send(JSON.stringify({ type: 'action', action: secondAction, expectedVersion: sConn.initial.version }));
    expect((await outErr).type).toBe('error');

    // Version conflict rejected
    const staleErr = nextWsMsg(fConn.ws, (m) => m.type === 'error');
    const fHand = ((fConn.initial.view as any).players.find((p: any) => p.id === first.profile.id).hand as Array<any>);
    const fProduce = fHand.find((c) => c.kind === 'produce') ?? fHand[0];
    const fAction = { type: 'PLAY_MERCHANT', cardId: fProduce.id };
    fConn.ws.send(JSON.stringify({ type: 'action', action: fAction, expectedVersion: 999 }));
    const staleMsg = await staleErr;
    if (staleMsg.type === 'error') expect(staleMsg.message).toMatch(/version mismatch/i);

    // Valid first-player move + second sees turn pass -> Undo restores turn
    const sTurnMsg = nextWsMsg(sConn.ws, (m) => m.type === 'room_state' && m.room.version > fConn.initial.version);
    fConn.ws.send(JSON.stringify({ type: 'action', action: fAction, expectedVersion: fConn.initial.version }));
    const afterFirst = await sTurnMsg;
    if (afterFirst.type !== 'room_state') throw new Error('Expected room_state');
    expect(afterFirst.room.activePlayerIds).toEqual([second.profile.id]);

    const afterUndoPromise = nextWsMsg(fConn.ws, (m) => m.type === 'room_state' && m.room.activePlayerIds[0] === first.profile.id);
    fConn.ws.send(JSON.stringify({ type: 'undo' }));
    const afterUndo = await afterUndoPromise;
    if (afterUndo.type !== 'room_state') throw new Error('Expected room_state');
    expect(afterUndo.room.activePlayerIds).toEqual([first.profile.id]);

    // Disconnect second player, make move on first, reconnect second -> sees latest state & turn!
    sConn.ws.close();
    const fAfter = nextWsMsg(fConn.ws, (m) => m.type === 'room_state' && m.room.activePlayerIds[0] === second.profile.id);
    fConn.ws.send(JSON.stringify({ type: 'action', action: fAction, expectedVersion: afterUndo.room.version }));
    const synced = await fAfter;
    if (synced.type !== 'room_state') throw new Error('Expected room_state');

    const sRejoined = await connectSocket(`${wsBase}/ws?room=${cCode}&token=${second.token}`);
    cleanups.push(() => sRejoined.ws.close());
    expect(sRejoined.initial.version).toBe(synced.room.version);
    expect(sRejoined.initial.activePlayerIds).toEqual([second.profile.id]);

    // 2. Decrypto private team chat isolation
    const dCode = (await apiJson<{ room: RoomDetail }>(base, '/api/rooms', { method: 'POST', body: JSON.stringify({ gameId: 'decrypto', mode: 'live' }) }, p1.token)).data.room.code;
    await apiJson(base, `/api/rooms/${dCode}/join`, { method: 'POST' }, p2.token); // auto-assigned black team
    await apiJson(base, `/api/rooms/${dCode}/bot`, { method: 'POST', body: '{}' }, p1.token);
    await apiJson(base, `/api/rooms/${dCode}/bot`, { method: 'POST', body: '{}' }, p1.token);

    const d1 = await connectSocket(`${wsBase}/ws?room=${dCode}&token=${p1.token}`);
    const d2 = await connectSocket(`${wsBase}/ws?room=${dCode}&token=${p2.token}`);
    cleanups.push(() => {
      d1.ws.close();
      d2.ws.close();
    });

    const pub1 = nextWsMsg(d1.ws, (m) => m.type === 'chat_message' && m.message.text === 'glhf');
    const pub2 = nextWsMsg(d2.ws, (m) => m.type === 'chat_message' && m.message.text === 'glhf');
    d1.ws.send(JSON.stringify({ type: 'chat', channel: 'public', text: 'glhf' }));
    await Promise.all([pub1, pub2]);

    const priv1 = nextWsMsg(d1.ws, (m) => m.type === 'chat_message' && m.message.text === 'secret-white-clue');
    let leakedToBlack = false;
    d2.ws.on('message', (raw) => {
      const m = JSON.parse(raw.toString()) as ServerMessage;
      if (m.type === 'chat_message' && m.message.text === 'secret-white-clue') leakedToBlack = true;
    });
    d1.ws.send(JSON.stringify({ type: 'chat', channel: 'team:white', text: 'secret-white-clue' }));
    await priv1;
    await new Promise((r) => setTimeout(r, 80));
    expect(leakedToBlack).toBe(false);

    const d2Rest = await apiJson<{ room: RoomDetail }>(base, `/api/rooms/${dCode}`, {}, p2.token);
    expect(d2Rest.data.room.chat.some((c) => c.text === 'secret-white-clue')).toBe(false);
  }, 10000);

  const GAME_CASES: Array<{
    gameId: string;
    options?: Record<string, unknown>;
    bots: number;
    maxTurns: number;
  }> = [
    { gameId: 'century-spice-road', bots: 1, maxTurns: 600 },
    { gameId: 'wingspan', bots: 0, maxTurns: 800 },
    { gameId: 'decrypto', options: { maxRounds: 8 }, bots: 2, maxTurns: 500 },
    { gameId: 'faraway', bots: 1, maxTurns: 500 },
    { gameId: 'classic-art', options: { mode: 'quick' }, bots: 1, maxTurns: 500 },
    { gameId: 'skull-king', options: { totalRounds: 5 }, bots: 1, maxTurns: 600 },
    { gameId: 'jungo', options: { targetWins: 1 }, bots: 1, maxTurns: 700 },
    { gameId: 'dixit', options: { targetScore: 20 }, bots: 1, maxTurns: 500 },
    { gameId: 'splendor', options: { targetPoints: 12 }, bots: 1, maxTurns: 600 },
    { gameId: 'flip-7', options: { targetScore: 120 }, bots: 1, maxTurns: 500 },
    { gameId: 'flip-7-vengeance', options: { targetScore: 120 }, bots: 1, maxTurns: 600 },
  ];

  it.each(GAME_CASES)(
    'plays a full multi-human + bot WS match with masking & Rematch for $gameId',
    async ({ gameId, options, bots, maxTurns }) => {
      const { base, wsBase } = await bootServer(0);

      const h1 = (await apiJson<{ token: string; profile: { id: string } }>(base, '/api/guest', { method: 'POST', body: JSON.stringify({ name: 'HumanA' }) })).data;
      const h2 = (await apiJson<{ token: string; profile: { id: string } }>(base, '/api/guest', { method: 'POST', body: JSON.stringify({ name: 'HumanB' }) })).data;

      const created = await apiJson<{ room: RoomDetail }>(
        base,
        '/api/rooms',
        { method: 'POST', body: JSON.stringify({ gameId, mode: 'live', options }) },
        h1.token,
      );
      const code = created.data.room.code;

      await apiJson(base, `/api/rooms/${code}/join`, { method: 'POST' }, h2.token);
      for (let i = 0; i < bots; i++) {
        await apiJson(base, `/api/rooms/${code}/bot`, { method: 'POST', body: '{}' }, h1.token);
      }

      const s1 = await connectSocket(`${wsBase}/ws?room=${code}&token=${h1.token}`);
      const s2 = await connectSocket(`${wsBase}/ws?room=${code}&token=${h2.token}`);
      cleanups.push(() => {
        s1.ws.close();
        s2.ws.close();
      });

      let finishedRoom: RoomDetail | null = null;
      let dispatches = 0;
      const inFlightLastSeq = new Map<string, number>();

      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error(`${gameId} timed out after ${dispatches} human WS actions`)),
          20000,
        );

        const attach = (pid: string, ws: WebSocket) => {
          ws.on('message', (raw) => {
            const msg = JSON.parse(raw.toString()) as ServerMessage;
            if (msg.type === 'error') {
              clearTimeout(timer);
              reject(new Error(`${gameId} WS error (${pid}): ${msg.message}`));
              return;
            }
            if (msg.type !== 'room_state') return;
            const rm = msg.room;
            if (rm.view) {
              assertMasking(gameId, rm.view as Record<string, any>, pid);
            }
            if (rm.status === 'finished') {
              finishedRoom = rm;
              clearTimeout(timer);
              resolve();
              return;
            }

            const sentAtSeq = inFlightLastSeq.get(pid);
            if (sentAtSeq !== undefined) {
              const committed =
                !rm.activePlayerIds.includes(pid) ||
                rm.log.some((l) => l.seq > sentAtSeq && l.playerId === pid);
              if (!committed) return;
              inFlightLastSeq.delete(pid);
            }

            if (rm.status !== 'playing' || !rm.activePlayerIds.includes(pid)) return;

            const act = pickActionFromView(gameId, rm.view as Record<string, any>, pid);
            if (!act) return;
            inFlightLastSeq.set(pid, rm.log[rm.log.length - 1]?.seq ?? 0);
            dispatches += 1;
            if (dispatches > maxTurns) {
              clearTimeout(timer);
              reject(new Error(`${gameId} exceeded maxTurns (${maxTurns})`));
              return;
            }
            ws.send(JSON.stringify({ type: 'action', action: act, expectedVersion: rm.version }));
          });
        };

        attach(h1.profile.id, s1.ws);
        attach(h2.profile.id, s2.ws);

        void apiJson(
          base,
          `/api/rooms/${code}/start`,
          { method: 'POST', body: JSON.stringify({ seed: 2026 }) },
          h1.token,
        );
      });

      expect(finishedRoom).not.toBeNull();
      expect(finishedRoom!.scores?.length).toBe(2 + bots);
      expect(dispatches).toBeGreaterThan(0);

      // Rematch resets cleanly to active playing state
      const rematch = await apiJson<{ room: RoomDetail }>(
        base,
        `/api/rooms/${code}/rematch`,
        { method: 'POST' },
        h1.token,
      );
      expect(rematch.status).toBe(200);
      expect(rematch.data.room.status).toBe('playing');
      expect(rematch.data.room.version).toBeGreaterThan(finishedRoom!.version);
    },
    25000,
  );
});
