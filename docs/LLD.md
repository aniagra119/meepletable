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
- **`services/roomManager.ts`**: Lobby/seat CRUD (including per-room unique avatar & color enforcement), action dispatch, undo, rematch, and chat validation.
- **`services/botScheduler.ts`**: Manages per-room bot timers, sync bot stepping for deterministic tests (`botDelayMs: 0`), cancellation on undo, and clean shutdown via `clearAll()`.
- **`services/webhookNotifier.ts`**: Opt-in async turn notification hook (`ALLOW_WEBHOOKS=1`) with strict SSRF validation (HTTPS-only, blocks credentials, localhost, `.local`/`.internal`, IPv6 literals, and RFC1918/link-local/loopback IPv4 ranges).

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

## 5. Deterministic RNG & Undo Invalidation

Randomness flows strictly through `SeededRNG` (Mulberry32). `GameRunner` snapshots `rngState` before every action and stores it alongside `state` in SQLite:
- Same initial seed + identical action sequence = byte-for-byte identical state (verified in `packages/games/src/contract.test.ts`).
- When `applyAction` returns `{ revealedHiddenInfo: true }` (drawing from a deck, revealing simultaneous bids/cards, advancing rounds), `GameRunner` clears `undoStack` automatically under `'until-hidden-reveal'` so players can never undo after peeking at hidden information.

---

## 6. Persistence, Production Hardening & Caching

- **SQLite (`node:sqlite`, `WAL` mode, `busy_timeout = 5000`):** Tables for `guests` (SHA-256 token hash + 6-char recovery PIN), `rooms`, `room_players`, `action_log`, and `chat_messages`. Every room mutation and its corresponding `action_log` append/replace commit atomically inside a single `BEGIN IMMEDIATE` transaction guarded by a DB-level optimistic `version` compare-and-swap (`WHERE code = ? AND version = ?`).
- **Room Lock Hygiene & Profile Sync:** `RoomManager.withLock()` serializes per-room mutations and automatically evicts idle room keys when the tail promise settles. Global profile edits (`PATCH /api/guest/me`) update `guests` first and propagate into active lobbies via `syncGuestProfile()` under the room lock without creating duplicate seat avatars or colors.
- **TTL & FIFO Janitor (`Repository.pruneData`):** Runs on boot and every 6 hours while protecting rooms with active WebSocket connections. Removes expired lobbies/finished/inactive rooms, enforces a FIFO room cap, and prunes orphaned guests.
- **WebSocket Liveness & Proxy IP Hygiene:** `WsHub` tracks `isAlive` per socket across 25s `ping`/`pong` heartbeats and terminates unresponsive half-open connections so `MAX_TOTAL_SOCKETS` cannot leak. `extractClientIp` and Fastify's `trustProxy` predicate (`hop === 0 && isTrustedProxyAddress(address)`) trust only a single loopback/RFC1918 proxy hop (rightmost `X-Forwarded-For`), preventing spoofed leftmost headers from bypassing rate limits.
- **Usage & Cost Guards:** Per-IP sliding-window HTTP rate limits (`guest`, `rooms`, `api`, `media`), optional `ROOM_CREATE_PASSCODE`, 64 KB REST body limit, WebSocket payload cap (`16 KB`), per-IP/total socket caps, and per-socket message throttling.
- **Static Headers & Client Caching:** `fastify-static` sets `immutable` 1-year caching for hashed `/assets/*`, 30-day `stale-while-revalidate` for `/art/*` & `/sfx/*`, and `no-cache` for `index.html` & `sw.js`, backed by lazy-loaded game bundles and image `loading="lazy" decoding="async"`.
- **Async Hook:** Live-only mode is presented in the UI to keep game nights focused; backend `mode: 'async'`, `turn_timeout_hours`, and `webhook_url` remain available behind `ALLOW_WEBHOOKS=1` for future Discord/Slack reminders.

---

## 7. Frontend Architecture (`apps/web`)

- **Semantic `@theme` tokens** (`apps/web/src/index.css`): Shared Gallery Slate & Warm Linen palette (`--color-obsidian`, `--color-surface`, `--color-surface-elevated`, `--color-ink`, `--color-champagne`, `--color-linen`, `--color-hairline`).
- **Shared UI primitives** (`apps/web/src/components/ui/`): Reusable `Modal`, `CardLightbox` (with `Escape` and backdrop dismiss), and `PlayerBadge` components consumed across shared chrome and individual game boards.
- **Code Splitting:** Each game board is lazily imported via `React.lazy` in `apps/web/src/games/registry.ts`, keeping the initial lobby payload lightweight.

---

## 8. How to Add a New Game (Step-by-Step)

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
