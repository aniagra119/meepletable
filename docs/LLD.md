# MeepleTable — Low-Level Design (LLD)

This document describes the module boundaries, core game-engine contract, security invariants, persistence model, frontend architecture, and extension guide for adding new games to **MeepleTable**.

---

## 1. Package Dependency Graph

Strict unidirectional dependencies prevent server/database code from leaking into game rules or browser bundles:

```
packages/engine   (zero runtime dependencies)
       ▲
       ├────────────────────────┐
       │                        │
packages/games             apps/web
(8 pure game plugins)      (React + Vite PWA)
       ▲
       │
apps/server
(Fastify + ws + node:sqlite)
```

- **`@meepletable/engine`**: Pure TypeScript types, Mulberry32 `SeededRNG`, `GameRegistry`, `GameRunner`, `RoomDetail`/`ServerMessage` wire protocol, and stateless primitives (`drawFromDeck`, `drawWithReshuffle`, `findPlayer`, `pendingPlayers`, `rankScores`, `nextIndex`).
- **`@meepletable/games`**: Pure deterministic rule modules (`setup`, `getActivePlayers`, `validateAction`, `applyAction`, `maskState`, `isGameOver`, `getScores`, `botAction`). Zero I/O, zero network, zero DOM. Complex games are decomposed internally (for example, Wingspan splits into `helpers.ts`, `scoring.ts`, `powers.ts`, `bot.ts`, and `rules.ts`).
- **`@meepletable/server`**: Authoritative host. Owns guest identities, SQLite persistence, typed domain errors, room locking, `BotScheduler`, `WebhookNotifier`, rate limiting, TTL/FIFO cleanup, and per-socket state projection.
- **`@meepletable/web`**: Mobile-first SPA/PWA with route-level lazy board loading (`apps/web/src/games/registry.ts`), semantic Tailwind v4 `@theme` tokens (`Gallery Slate & Warm Linen`), shared UI primitives (`Modal`, `CardLightbox`, `PlayerBadge`), and Service Worker caching (`sw.js`).

---

## 2. The `GameDefinition` Plugin Contract

Every game implements `GameDefinition<TState, TAction, TView, TOptions>` (`packages/engine/src/types.ts`):

```ts
export interface GameDefinition<TState, TAction, TView, TOptions> {
  meta: GameMeta;
  defaultOptions: TOptions;
  optionFields: GameOptionField[];
  undoPolicy: 'always' | 'until-hidden-reveal' | 'never';

  setup(players: PlayerSeat[], options: TOptions, rng: SeededRNG): TState;
  getActivePlayers(state: TState): string[];
  validateAction(state: TState, playerId: string, action: TAction): ValidationResult | ValidationFailure;
  applyAction(state: TState, playerId: string, action: TAction, rng: SeededRNG): ApplyActionResult<TState>;
  maskState(state: TState, viewerId: string | null): TView;
  isGameOver(state: TState): boolean;
  getScores(state: TState): GameScore[];
  botAction(state: TState, playerId: string, rng: SeededRNG): TAction | null;
}
```

### Unified Sequential & Simultaneous Turn Model

`getActivePlayers(state)` returns `string[]`:
- **Sequential turns** (Century, Jungo, Classic Art, Trick Play): returns `[currentPlayerId]`.
- **Simultaneous phases** (Skull King bidding, Faraway region pick, Decrypto encrypt/guess, Dixit decoy/vote, Wingspan opening draft): returns all players who have not yet submitted.

Because `RoomManager` guards every action through `withLock(roomCode, ...)`, simultaneous submissions from multiple WebSocket clients never race or overwrite each other.

---

## 3. Server Service Decomposition & Typed Errors

`apps/server/src/` separates transport, orchestration, scheduling, and notifications:

- **`errors.ts`**: Typed `AppError` hierarchy mapped directly to HTTP status codes in `routes/api.ts` (`handleRouteError`) and Fastify's `setErrorHandler`:
  - `ValidationError` → `400 VALIDATION_ERROR`
  - `UnauthorizedError` → `401 UNAUTHORIZED`
  - `ForbiddenError` → `403 FORBIDDEN`
  - `NotFoundError` → `404 NOT_FOUND`
  - `ConflictError` → `409 CONFLICT` (e.g., duplicate avatar/color in a room, game already started, table full, stale optimistic version)
- **`services/roomManager.ts`**: Lobby/seat CRUD (including per-room unique avatar & color enforcement), action dispatch, undo, rematch, switch-game keep-crew (retaining non-kicked humans + Tonight's Crown standings), vote-out to bot (`castKickVote`/`cancelKickVote`), self step-out, host bot stand-in, seat reclaim, and host transfer / offline host claim.
- **`services/botScheduler.ts`**: Manages per-room bot timers, sync bot stepping for deterministic tests (`botDelayMs: 0`), `chill` (≥1100ms paced, lighter exploration) vs `tactical` (default, zero-cheat domain-specific heuristics passed into `GameDefinition.botAction(..., difficulty)`) bot difficulty, Tonight's Crown `sessionStandings` updates on game completion, cancellation on undo/rematch/switch-game, and clean shutdown via `clearAll()`.
- **`services/webhookNotifier.ts`**: Opt-in async turn notification hook (`ALLOW_WEBHOOKS=1`) with strict SSRF validation (HTTPS-only, blocks credentials, localhost, `.local`/`.internal`, IPv6 literals, and RFC1918/link-local/loopback IPv4 ranges).
- **`services/matchArchive.ts`**: Cold permanent scoreboard archive backed by **DynamoDB Provisioned Mode** (`meepletable-matches`, GSI `by-game`) with a bounded 3-second abort timeout, non-blocking fire-and-forget writes on `GAME_OVER` (both human and bot finishing turns), and a bounded 200-entry in-memory fallback for local dev/tests. Served at `GET /api/matches/:matchId` and `GET /api/matches/recent?gameId=`.

---

## 4. Hidden-Information Security Model

All hidden state (opponent hands, draw decks, Decrypto team keywords & 3-digit codes, Skull King secret bids, Dixit card owners before reveal, Classic Art final-round hidden discard) lives exclusively in server memory + SQLite (`rooms.state_json`).

**Invariant:** Neither REST endpoints nor `WsHub` ever transmit raw `TState`.
When broadcasting a room update in `WsHub.broadcastRoom(roomCode)`:
```ts
const project = this.manager.createBroadcastProjector(code); // 1 SQLite read per room
if (!project) return;
for (const sock of set) {
  this.send(sock.ws, { type: 'room_state', room: project(sock.playerId) }); // calls maskState
}
```
- Spectators (`viewerId === null`) receive a fully sanitized public view.
- In Decrypto, `chat_messages` are additionally partitioned by `channel` (`'public'` vs `'team:white'` / `'team:black'`), enforced on both REST reads and WebSocket broadcasts.

---

## 5. Concurrency, Atomicity & Authorization Model

### Two-Layer Serialization & Atomicity

1. **Layer 1 — In-Process Per-Room Mutex (`RoomManager.withLock`):**
   Every room mutation (`joinRoom`, `switchTeam`, `updateSeat`, `syncGuestProfile`, `addBot`, `removePlayer`, `updateSettings`, `startGame`, `dispatchAction`, `undoAction`, `rematch`) and every async `BotScheduler` tick executes sequentially through a per-room Promise chain. When the tail promise settles, `withLock()` evicts the room key (`if (this.locks.get(key) === tail) this.locks.delete(key)`) so idle rooms never leak memory (`getActiveLockCount()`).
2. **Layer 2 — Atomic SQLite Transaction + Optimistic Version CAS (`Repository.saveRoom`):**
   With `PRAGMA journal_mode = WAL` and `PRAGMA busy_timeout = 5000`, every room mutation and its matching `action_log` write (`appendLog` or `replaceLog`) commit inside a single `BEGIN IMMEDIATE` transaction guarded by a DB-level compare-and-swap (`UPDATE rooms ... WHERE code = ? AND version = ?`). Any version mismatch throws `ConflictError` (`409`) and rolls back both `rooms` and `action_log` atomically.

### Simultaneous-Phase Version Reconciliation

`dispatchAction()` rejects stale `expectedVersion` values with `409 CONFLICT` on sequential turns, while allowing concurrent simultaneous-phase submissions (e.g., Skull King bidding, Faraway drafting, Dixit voting) **only** when the caller is still in `activePlayerIds` and has not already acted in the intervening `versionDiff` `action_log` entries.

### Server-Enforced Authorization Matrix

All permissions are enforced server-side (`403 ForbiddenError` or game rule rejection — client UI checks are purely advisory):

| Action | Authorized Actor | Enforcement Point |
| :--- | :--- | :--- |
| `addBot`, `updateSettings` (incl. `allowUndo`, `botDifficulty`), `startGame`, `rematch`, `switchGame`, `setBotStandIn` | **Host only** (`room.hostId === requesterId`) | `RoomManager` (`403 ForbiddenError`) |
| `removePlayer` | **Host** (any seat) or **self** (leave lobby; host leaving promotes next human or auto-closes empty lobby) | `RoomManager` (`403 ForbiddenError`) |
| `closeRoom` (`DELETE /api/rooms/:code`) | **Host**, any seated player on a **finished** table, sole remaining active human, or when host + all other humans are offline | `RoomManager` (`403 ForbiddenError`) |
| `stepOutToBot` | **Self only** (active seated human hands seat to a bot) | `RoomManager` (`403 ForbiddenError`) |
| `reclaimSeat` | **Original human seat owner** (reclaims their own bot-replaced seat) | `RoomManager` (`403 ForbiddenError`) |
| `castKickVote` / `cancelKickVote` | **Eligible seated humans** (majority quorum `floor(eligible / 2) + 1`, with 2-player online abuse guard preventing kicking an online opponent) | `RoomManager` (`403`/`409`) |
| `transferHost` | **Current host**, or **any seated human** claiming host when the current host is offline | `RoomManager` (`403 ForbiddenError`) |
| `dispatchAction` | **Active non-bot player(s) only** (`activePlayerIds.includes(playerId)` and `!seat.isBot`) | `RoomManager` + `GameRunner.dispatch()` |
| `undoAction` | **Last mover only** (`last.actorId === requesterId`), when `allowUndo` is enabled and no hidden info was revealed | `GameRunner.undo()` |
| `NEXT_ROUND` / `START_NEXT_ROUND` | **Designated round-controller per game** (Decrypto: Round Master / seat 0; Dixit: Storyteller; Skull King: Round Starter; Jungo: current `turnIndex` player) | Per-game `validateAction()` |
| Spectators (`viewerId === null`) | **Read-only** sanitized public view (`maskState(state, null)`) | `WsHub` + REST routes |

### Bot Cancellation & Conflict-Safe Profile Sync

- **Bot timer safety:** `undoAction()`, `rematch()`, and `switchGame()` explicitly call `this.bots.cancel(room.code)` inside `withLock()` before rewinding or re-initializing state so a stale bot tick never lands on the new state.
- **Disconnect recovery & vote-out:** Seated humans can self step-out (`POST /api/rooms/:code/step-out`), hosts can assign a bot stand-in (`POST /api/rooms/:code/stand-in`), displaced players can reclaim their seat anytime (`POST /api/rooms/:code/reclaim`), and tables can vote out AFK/disconnected players (`POST`/`DELETE /api/rooms/:code/vote-kick`) with majority quorum and a 2-player online abuse guard. Offline hosts can be transferred/claimed via `POST /api/rooms/:code/host`, and bot-controlled seats are explicitly blocked from human `dispatchAction` calls.
- **Conflict-safe lobby sync:** `PATCH /api/guest/me` updates only the `guests` table first, then calls `RoomManager.syncGuestProfile()` which re-reads each `'lobby'` room inside `withLock()` and applies avatar/color updates only if they do not collide with another seated player.

### Single-Node Design Choice & Horizontal Scaling Path

MeepleTable deliberately runs as a single Node.js 22 process + EBS-backed SQLite (`WAL` mode) for zero external database cost and sub-millisecond in-process serialization on EC2. Scaling horizontally across multiple replicas requires replacing `withLock()` with distributed locks (e.g., Redis `SET NX EX` / fencing tokens) + Pub/Sub WS fan-out and migrating storage to PostgreSQL while retaining the exact same `WHERE code = ? AND version = ?` CAS contract.

---

## 6. Deterministic RNG & Undo Invalidation

Randomness flows strictly through `SeededRNG` (Mulberry32). `GameRunner` snapshots `rngState` before every action and stores it alongside `state` in SQLite:
- Same initial seed + identical action sequence = byte-for-byte identical state (verified in `packages/games/src/contract.test.ts`).
- When `applyAction` returns `{ revealedHiddenInfo: true }` (drawing from a deck, revealing simultaneous bids/cards, advancing rounds), `GameRunner` clears `undoStack` automatically under `'until-hidden-reveal'` so players can never undo after peeking at hidden information.

---

## 7. Persistence, Production Hardening & Caching

- **SQLite (`node:sqlite`, `WAL` mode, `busy_timeout = 5000`):** Tables for `guests` (SHA-256 token hash + 6-char recovery PIN), `rooms` (including `bot_difficulty`, `kick_vote_json`, `session_standings_json`), `room_players` (including `bot_takeover`, `kicked`, `original_name`), `action_log`, and `chat_messages`. Schema upgrades run via idempotent `PRAGMA table_info` + `ALTER TABLE ADD COLUMN` migrations on boot for zero-downtime upgrades. Every room mutation and its corresponding `action_log` append/replace commit atomically inside a single `BEGIN IMMEDIATE` transaction guarded by a DB-level optimistic `version` compare-and-swap (`WHERE code = ? AND version = ?`).
- **TTL, Abandoned-Room & FIFO Janitor (`Repository.pruneData`):** Runs on boot and every **5 minutes** while protecting rooms with active WebSocket connections. Removes unprotected lobbies after **30m**, zero-human playing rooms (all seats `is_bot = 1 OR kicked = 1`) after **10m**, live playing rooms after **2h**, async playing rooms after **14d**, and finished rooms after **24h**; enforces a FIFO room cap and prunes orphaned guests. Empty rooms with zero WS sockets immediately pause `BotScheduler`, and manual `DELETE /api/rooms/:code` broadcasts `room_closed` and terminates room sockets with close code `4000`.
- **WebSocket Auth, Liveness, Social Events & Proxy IP Hygiene (`WsHub`):** Guest tokens authenticate via a **first-frame `{ type: 'auth', token }` message** (never in the WS query string, keeping tokens out of proxy/access logs). Tracks `isAlive` per socket across 25s `ping`/`pong` heartbeats and terminates unresponsive half-open connections so `MAX_TOTAL_SOCKETS` (`120`) cannot leak. Enforces `16 KB` max message payload, `16` sockets per IP, and per-socket sliding-window throttling (`40` msgs / 10s). Ephemeral WS `reaction` (allowlist, `1.5s` per-socket cooldown) and `nudge` (active-player check, `25s` per-room cooldown) events broadcast without touching SQLite. `extractClientIp` and Fastify's `trustProxy` predicate (`hop === 0 && isTrustedProxyAddress(address)`) trust only a single loopback/RFC1918 proxy hop (rightmost `X-Forwarded-For`), preventing spoofed leftmost headers from bypassing rate limits.
- **Graceful Shutdown, Observability & Security Headers:** On `SIGTERM`/close, Fastify broadcasts `server_restarting` to all connected clients, runs `PRAGMA wal_checkpoint(PASSIVE)`, and closes the rate limiter cleanly. Strict CORS allows no-origin, `localhost`, and `PUBLIC_BASE_URL`, paired with a `Content-Security-Policy` header and lightweight `GET /api/metrics` (`uptimeSec`, `activeRooms`, `connectedSockets`, `activeLocks`, `gamesCount`).
- **Mobile Reconnect & Resync (`useRoomSocket.ts`):** Uses jittered exponential reconnect backoff, `visibilitychange` + `online` probe/reconnect triggers for mobile tab switches, and automatic `api.getRoom` state resync on WS `CONFLICT` errors.
- **Usage & Cost Guards:** Per-IP sliding-window HTTP rate limits (`guest`, `rooms`, `api`, `media`), optional `ROOM_CREATE_PASSCODE`, 64 KB REST body limit, WebSocket payload cap (`16 KB`), per-IP/total socket caps, and per-socket message throttling.
- **Static Headers, CDN & Client Caching:** At build time, `VITE_CDN_URL` sets Vite's `base` and rewrites `/art/*` (including Classic Art paintings resolved in `ClassicArtCards.tsx` from domain `artSlug`, keeping presentation paths out of `@meepletable/games`) and `/sfx/*` URLs to **CloudFront + private S3 (OAC SigV4)** (`immutable` 1-year edge cache). On AWS EC2, Caddy routes `/api/*` and `/ws` to the slim `server-runner` API/WS container and proxies `/`, `/sw.js`, `/manifest.json`, and `/icon.svg` from CloudFront so browsers load 100% of JS/CSS/media from the edge while keeping the clean same-origin URL. For self-hosted all-in-one Docker builds, `fastify-static` sets `immutable` 1-year caching for `/assets/*`, 30-day `stale-while-revalidate` for `/art/*` & `/sfx/*`, and `no-cache` for `index.html` & `sw.js`, backed by lazy-loaded game bundles and image `loading="lazy" decoding="async"`.
- **Shareable Match Records (`/match/:matchId`):** Completed matches persist outside the SQLite room janitor lifecycle via `MatchArchiveService`, exposing standalone permanent scoreboard URLs (`MatchArchiveView.tsx` + **Copy Match Link** on `GameOverSheet`).
- **Async Hook:** Live-only mode is presented in the UI to keep game nights focused; backend `mode: 'async'`, `turn_timeout_hours`, and `webhook_url` remain available behind `ALLOW_WEBHOOKS=1` for future Discord/Slack reminders.

---

## 8. Frontend Architecture (`apps/web`)

- **Semantic `@theme` tokens** (`apps/web/src/index.css`): Shared Gallery Slate & Warm Linen palette (`--color-obsidian`, `--color-surface`, `--color-surface-elevated`, `--color-ink`, `--color-champagne`, `--color-linen`, `--color-hairline`).
- **Shared UI primitives** (`apps/web/src/components/ui/`): Reusable `Modal`, `CardLightbox` (with `Escape` and backdrop dismiss), and `PlayerBadge` components consumed across shared chrome and individual game boards.
- **Code Splitting & Phase Banner Adapter:** Each game board is lazily imported via `React.lazy` in `apps/web/src/games/registry.ts`, keeping the initial lobby payload lightweight. Turn/phase banners are decoupled from `GameShell.tsx` via `apps/web/src/games/phaseBanner.ts` (`resolveGamePhaseBanner`), keeping shared chrome agnostic of individual game phase strings.
- **Mobile CI Gate (`e2e/mobile-smoke.spec.ts`):** Playwright tests a real `375×812` Chromium viewport on every PR/push (parallel `mobile-ui` CI job), verifying guest onboarding, 1-click Solo Bots launches across Skull King, Century: Spice Road, Wingspan, and Classic Art, zero uncaught `pageerror`s, no horizontal overflow (`scrollWidth <= 376`), and strict 3D card back containment inside `.card-3d-scene`.

---

## 9. How to Add a New Game (Step-by-Step)

1. **Create the Rules Plugin:**
   Add `packages/games/src/<your-game>/`:
   - `types.ts` (`TState`, `TAction`, `TView`, `TOptions`)
   - `data.ts` (deck/card/board definitions)
   - `rules.ts` (implement `GameDefinition`; split `helpers.ts`/`scoring.ts`/`powers.ts`/`bot.ts` as complexity grows)
   - `rules.test.ts` (targeted edge-case unit tests)
   - `index.ts` (re-export)
2. **Register It:**
   Add the new `GameDefinition` to `ALL_GAMES` in `packages/games/src/index.ts`.
3. **Verify Automatically:**
   Run `pnpm --filter @meepletable/games test`. `contract.test.ts` automatically runs determinism, invalid-action, hidden-info masking, and a full bot-driven game-to-completion simulation against your new game.
4. **Build the Mobile Board UI:**
   - Add `apps/web/src/games/<your-game>/Board.tsx` implementing `GameBoardProps<TView>`.
   - Register it in `apps/web/src/games/registry.ts`.
5. **Done:** Lobbies, invite links, SQLite persistence, undo, bots, rules modal, and chat work automatically with zero server changes.
