# MeepleTable — Low-Level Design (LLD) & High-Level Design (HLD)

This document describes the module boundaries, core game-engine contract, security invariants, P2P WebRTC voice architecture, persistence model, frontend architecture, and extension guide for adding new games to **MeepleTable**.

---

## 1. Package Dependency Graph

Strict unidirectional dependencies prevent server/database code from leaking into game rules or browser bundles:

```
packages/engine   (zero runtime dependencies)
       ▲
       ├────────────────────────┐
       │                        │
packages/games             apps/web
(11 pure game plugins)     (React + Vite PWA)
       ▲
       │
apps/server
(Fastify + ws + node:sqlite)
```

- **`@meepletable/engine`**: Pure TypeScript types, Mulberry32 `SeededRNG`, `GameRegistry`, `GameRunner`, `RoomDetail`/`ServerMessage` wire protocol (incl. `makeVoiceDmChannel`, `VoicePeerState`, `VoiceSignalPayload`), and stateless primitives (`drawFromDeck`, `drawWithReshuffle`, `findPlayer`, `pendingPlayers`, `rankScores`, `nextIndex`).
- **`@meepletable/games`**: Pure deterministic rule modules (`setup`, `getActivePlayers`, `validateAction`, `applyAction`, `maskState`, `isGameOver`, `getScores`, `botAction`). Zero I/O, zero network, zero DOM. Complex games are decomposed internally (for example, Wingspan splits into `helpers.ts`, `scoring.ts`, `powers.ts`, `bot.ts`, and `rules.ts`).
- **`@meepletable/server`**: Authoritative host. Owns guest identities, SQLite persistence, typed domain errors, room locking, `BotScheduler`, `VoiceSignalingService`, `WebhookNotifier`, `MatchArchiveService`, rate limiting, TTL/FIFO cleanup, and per-socket state projection.
- **`@meepletable/web`**: Mobile-first SPA/PWA with route-level lazy board loading (`apps/web/src/games/registry.ts`), decoupled WebRTC voice modules (`lib/voice/WebRtcMeshManager.ts`, `lib/voice/VoiceAudioEngine.ts`), semantic Tailwind v4 `@theme` tokens (`Gallery Slate & Warm Linen`), shared UI primitives (`Modal`, `CardLightbox`, `PlayerBadge`), and Service Worker caching (`sw.js`).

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

`apps/server/src/` separates transport, orchestration, voice signaling, scheduling, and notifications:

- **`errors.ts`**: Typed `AppError` hierarchy mapped directly to HTTP status codes in `routes/api.ts` (`handleRouteError`) and Fastify's `setErrorHandler`:
  - `ValidationError` → `400 VALIDATION_ERROR`
  - `UnauthorizedError` → `401 UNAUTHORIZED`
  - `ForbiddenError` → `403 FORBIDDEN`
  - `NotFoundError` → `404 NOT_FOUND`
  - `ConflictError` → `409 CONFLICT` (e.g., duplicate avatar/color in a room, game already started, table full, stale optimistic version)
- **`services/roomManager.ts`**: Lobby/seat CRUD (including per-room unique avatar & color enforcement), action dispatch, undo, rematch, switch-game keep-crew (retaining non-kicked humans + Tonight's Crown standings), vote-out to bot (`castKickVote`/`cancelKickVote`), self step-out, host bot stand-in, seat reclaim, and host transfer / offline host claim.
- **`services/wsHub.ts`**: Socket transport layer (`noServer` WebSocket upgrade, first-frame `auth`, 25s ping/pong liveness reaping, per-IP/total socket caps, rate limiting, room broadcast fan-out, and ephemeral `reaction`/`nudge` events).
- **`services/voiceSignaling.ts`**: Dedicated WebRTC voice presence, channel ACLs (`table`, `team:white`/`team:black`, canonical sorted `dm:<idA>:<idB>`), SDP/ICE schema & size validation, active-socket ownership checks (preventing stale tabs from mutating/evicting newer tabs), invite cooldown pruning, and room reconciliation on team switches or kicks.
- **`services/botScheduler.ts`**: Manages per-room bot timers, sync bot stepping for deterministic tests (`botDelayMs: 0`), `chill` (≥1100ms paced, lighter exploration) vs `tactical` (default, zero-cheat domain-specific heuristics passed into `GameDefinition.botAction(..., difficulty)`) bot difficulty, Tonight's Crown `sessionStandings` updates on game completion, cancellation on undo/rematch/switch-game, and clean shutdown via `clearAll()`.
- **`services/webhookNotifier.ts`**: Opt-in async turn notification hook (`ALLOW_WEBHOOKS=1`) with strict SSRF validation (HTTPS-only, blocks credentials, localhost, `.local`/`.internal`, IPv6 literals, and RFC1918/link-local/loopback IPv4 ranges).
- **`services/matchArchive.ts`**: Cold permanent scoreboard archive backed by **DynamoDB Provisioned Mode** (`meepletable-matches`, GSI `by-game`) with concurrent per-game GSI queries (no `Scan` IAM needed), a bounded 3-second abort timeout, non-blocking fire-and-forget writes on `GAME_OVER` (both human and bot finishing turns), and a bounded 200-entry in-memory fallback for local dev/tests. Served at `GET /api/matches/:matchId` and `GET /api/matches/recent?gameId=`.
- **Private Admin Activity Endpoint (`GET /api/activity`):** Protected by SHA-256 + `crypto.timingSafeEqual` verification of `x-admin-key` against `ADMIN_ACTIVITY_KEY` (returns stealth `404` when missing, invalid, or unconfigured). Returns sanitized player/table/match snapshots with zero `tokenHash`, `recoveryCode`, or room `code` exposure.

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
| `NEXT_ROUND` / `START_NEXT_ROUND` | **Designated round-controller per game** (Decrypto: Round Master / seat 0; Dixit: Storyteller; Skull King: Round Starter; Classic Art: season starter; Flip 7 / Flip 7 Vengeance: round starter; Jungo: current `turnIndex` player) | Per-game `validateAction()` |
| `GET /api/activity` | **Admin secret holder** (`x-admin-key` SHA-256 + `timingSafeEqual`) | `routes/api.ts` (stealth `404`) |
| Spectators (`viewerId === null`) | **Read-only** sanitized public view (`maskState(state, null)`) | `WsHub` + REST routes |

### Bot Cancellation & Conflict-Safe Profile Sync

- **Bot timer safety:** `undoAction()`, `rematch()`, and `switchGame()` explicitly call `this.bots.cancel(room.code)` inside `withLock()` before rewinding or re-initializing state so a stale bot tick never lands on the new state.
- **Disconnect recovery & vote-out:** Seated humans can self step-out (`POST /api/rooms/:code/step-out`), hosts can assign a bot stand-in (`POST /api/rooms/:code/stand-in`), displaced players can reclaim their seat anytime (`POST /api/rooms/:code/reclaim`), and tables can vote out AFK/disconnected players (`POST`/`DELETE /api/rooms/:code/vote-kick`) with majority quorum and a 2-player online abuse guard. Offline hosts can be transferred/claimed via `POST /api/rooms/:code/host`, and bot-controlled seats are explicitly blocked from human `dispatchAction` calls.
- **Conflict-safe lobby sync:** `PATCH /api/guest/me` updates only the `guests` table first, then calls `RoomManager.syncGuestProfile()` which re-reads each `'lobby'` room inside `withLock()` and applies avatar/color updates only if they do not collide with another seated player.

### Single-Node Design Choice & Horizontal Scaling Path

MeepleTable deliberately runs as a single Node.js 22 process + persistent disk-backed SQLite (`WAL` mode) on a **GCP Always Free `e2-micro`** VM (managed via **AWS SSM Hybrid**) for near-zero monthly cost and sub-millisecond in-process serialization. Scaling horizontally across multiple replicas requires replacing `withLock()` with distributed locks (e.g., Redis `SET NX EX` / fencing tokens) + Pub/Sub WS fan-out and migrating storage to PostgreSQL while retaining the exact same `WHERE code = ? AND version = ?` CAS contract.

---

## 6. P2P WebRTC Voice Chat (LLD & HLD)

Voice is split cleanly into a **Control Plane** (authenticated WSS signaling through `WsHub` → `VoiceSignalingService`) and a **Media Plane** (direct browser-to-browser **DTLS-SRTP** full mesh, **zero server media egress**).

### Client SRP Module Decomposition (`apps/web/src/lib/`)

1. **`voice/WebRtcMeshManager.ts`** (zero React imports, DI `createPeerConnection` factory for headless Vitest testing):
   - **Deterministic locale-independent politeness:** UTF-16 code-unit comparison (`localId < remoteId`), strictly antisymmetric across all OS/browser locales so two peers never disagree during offer glare.
   - **Single-path W3C Perfect Negotiation:** Driven solely by `pc.onnegotiationneeded` (impolite peer drives initial offer; no duplicate manual offer path).
   - **Per-peer FIFO `signalQueue`:** Serializes every incoming `offer`, `answer`, and `ice` signal per peer so `setRemoteDescription` and `addIceCandidate` never interleave.
   - **Trickle ICE buffering & recovery:** Queues early ICE candidates until `remoteDescription` is applied, flushes in arrival order, and calls `restartIce()` after `3s` in `disconnected` or on `failed` (with polite backoff).
2. **`voice/VoiceAudioEngine.ts`**:
   - Owns `AudioContext`, local mic `AnalyserNode` (never wired to `ctx.destination`), and per-peer `GainNode` mixer (`0–150%` volume + local mute) + 10 Hz RMS VAD speaking detector.
   - **iOS Safari double-audio guard:** When a remote stream is routed through `GainNode → ctx.destination`, the backing `<audio>` element stays unconditionally `muted = true` (preventing double playback on iOS where `HTMLAudioElement.volume` is read-only at `1.0`) while still calling `.play()` to keep Chromium WebRTC decoding active.
3. **`useVoiceChat.ts`** (thin React adapter):
   - Mounted at room level in `App.tsx` so voice persists seamlessly across **Lobby → Game → Rematch → Switch Game**.
   - Coordinates `getUserMedia`, authenticated `GET /api/voice/config`, mic device hot-swap (`replaceTrack`), Mute (`M`), Deafen, Push-to-Talk (`Space` + touch), 1-on-1 invites, and WS reconnect re-join.

### Signaling & Perfect Negotiation Sequence

```mermaid
sequenceDiagram
    participant A as Peer A (impolite: idA > idB)
    participant WS as WsHub + VoiceSignalingService
    participant B as Peer B (polite: idB < idA)

    A->>WS: REST GET /api/voice/config (Bearer token)
    WS-->>A: 200 ICE STUN/TURN (Cache-Control: no-store)
    A->>WS: WSS voice_join { channel: "dm:idB:idA" }
    B->>WS: WSS voice_join { channel: "dm:idB:idA" }
    WS-->>A: voice_state (both peers in dm:idB:idA)
    WS-->>B: voice_state (both peers in dm:idB:idA)
    Note over A,B: A calls addTrack() -> onnegotiationneeded
    A->>WS: voice_signal { offer } (validated <= 24KB SDP)
    WS->>WS: Check active socket, channel ACL, same channel
    WS-->>B: voice_signal { from: A, offer }
    B->>B: FIFO signalQueue -> setRemoteDescription -> flush queued ICE
    B->>WS: voice_signal { answer }
    WS-->>A: voice_signal { from: B, answer }
    A<-->>B: Direct DTLS-SRTP Audio (P2P, 0 server egress)
```

### Channel Authorization, Isolation & Hardening

| Channel | Allowed Actors | Server Enforcement (`VoiceSignalingService`) |
| :--- | :--- | :--- |
| **`table`** | Any seated non-bot, non-kicked human | Joins table-wide mesh |
| **`team:white` / `team:black`** | Seated humans on matching `seat.team` | Team mismatch rejected; switching teams in Lobby auto-evicts back to `table` inside `WsHub.broadcastRoom()` (guarded by `voice.hasPeers(code)` for zero extra SQLite reads when voice is unused) |
| **`dm:<idA>:<idB>`** | Strictly the two seated humans with canonical sorted IDs (`idA < idB`) | Third parties rejected on join & signal relay; `voice_invite` enforces `3s` per-pair cooldown & prunes keys on `clearRoom()` / threshold; `voice_invite_response` validates both humans are seated |

- **Active-socket ownership:** If a player opens voice in a second tab, only the newest `SocketMeta` owns the voice entry; stale tabs cannot update mute, send signals, or evict the active tab on close.
- **Bounds & rate limiting:** `32 KB` WS max payload, runtime `isValidVoiceSignalPayload()` bounds (`24 KB` SDP, `4 KB` ICE candidate JSON), dedicated per-socket `voice_signal` sliding-window limit (`200 / 10s`, isolated from the `40 / 10s` game-action limiter), and authenticated `GET /api/voice/config` (`401` without guest token, `Cache-Control: no-store`) so future TURN credentials are never publicly exposed.
- **CSP:** `media-src` includes `blob: mediastream:` in both Fastify (`app.ts`) and Caddy (`deploy/Caddyfile`).

### Honest HLD Trade-Offs & Scale Path

| Decision | Choice | Trade-Off & Ceiling | Evolution Path |
| :--- | :--- | :--- | :--- |
| **Media Topology** | **P2P Full Mesh** | $O(N^2)$ peer connections, $O(N)$ client uplink ($\le 280\text{ kbps}$ Opus at $N = 8$ max seats). **Zero server media cost** on `e2-micro`. Ceiling is ~8–10 simultaneous speakers. | Migrate to an **SFU** (e.g., LiveKit / mediasoup) if room capacity expands beyond 10 concurrent voice peers. |
| **NAT Traversal** | **Public STUN** (Google + Cloudflare) + env-driven TURN (`VOICE_ICE_SERVERS_JSON`) | Zero cost for most home/mobile NATs; strict symmetric NAT / corporate Wi-Fi requires a TURN relay. | Drop TURN credentials into `VOICE_ICE_SERVERS_JSON` with zero code changes (endpoint already auth-gated & `no-store`). |
| **Signaling State** | **In-memory `VoiceSignalingService`** inside single `WsHub` | Sub-millisecond fan-out with zero Redis spend. | Move presence to Redis Hash + Pub/Sub channel fan-out when running multiple backend replicas behind a load balancer. |

---

## 7. Deterministic RNG & Undo Invalidation

Randomness flows strictly through `SeededRNG` (Mulberry32). `GameRunner` snapshots `rngState` before every action and stores it alongside `state` in SQLite:
- Same initial seed + identical action sequence = byte-for-byte identical state (verified in `packages/games/src/contract.test.ts`).
- When `applyAction` returns `{ revealedHiddenInfo: true }` (drawing from a deck, revealing simultaneous bids/cards, advancing rounds), `GameRunner` clears `undoStack` automatically under `'until-hidden-reveal'` so players can never undo after peeking at hidden information.

---

## 8. Persistence, Production Hardening & Caching

- **SQLite (`node:sqlite`, `WAL` mode, `busy_timeout = 5000`):** Tables for `guests` (SHA-256 token hash + 6-char recovery PIN), `rooms` (including `bot_difficulty`, `kick_vote_json`, `session_standings_json`), `room_players` (including `bot_takeover`, `kicked`, `original_name`), `action_log`, and `chat_messages`. Schema upgrades run via idempotent `PRAGMA table_info` + `ALTER TABLE ADD COLUMN` migrations on boot for zero-downtime upgrades. Every room mutation and its corresponding `action_log` append/replace commit atomically inside a single `BEGIN IMMEDIATE` transaction guarded by a DB-level optimistic `version` compare-and-swap (`WHERE code = ? AND version = ?`).
- **TTL, Abandoned-Room & FIFO Janitor (`Repository.pruneData`):** Runs on boot and every **5 minutes** while protecting rooms with active WebSocket connections. Removes unprotected lobbies after **30m**, zero-human playing rooms (all seats `is_bot = 1 OR kicked = 1`) after **10m**, live playing rooms after **2h**, async playing rooms after **14d**, and finished rooms after **24h**; enforces a FIFO room cap and prunes orphaned guests. Empty rooms with zero WS sockets immediately pause `BotScheduler`, clear `lastNudgeByRoom` / voice invite cooldowns, and manual `DELETE /api/rooms/:code` broadcasts `room_closed` and terminates room sockets with close code `4000`.
- **WebSocket Auth, Liveness, Social Events & Proxy IP Hygiene (`WsHub`):** Guest tokens authenticate via a **first-frame `{ type: 'auth', token }` message** (never in the WS query string, keeping tokens out of proxy/access logs). Tracks `isAlive` per socket across 25s `ping`/`pong` heartbeats and terminates unresponsive half-open connections so `MAX_TOTAL_SOCKETS` (`120`) cannot leak. Enforces `32 KB` max message payload (sized for WebRTC SDP), `16` sockets per IP, and per-socket sliding-window throttling (`40` game msgs / 10s; `200` `voice_signal` msgs / 10s). Ephemeral WS `reaction` (allowlist, `1.5s` per-socket cooldown) and `nudge` (active-player check, `25s` per-room cooldown) events broadcast without touching SQLite. `extractClientIp` and Fastify's `trustProxy` predicate (`hop === 0 && isTrustedProxyAddress(address)`) trust only a single loopback/RFC1918 proxy hop (rightmost `X-Forwarded-For`), preventing spoofed leftmost headers from bypassing rate limits.
- **Graceful Shutdown, Observability & Security Headers:** On `SIGTERM`/close, Fastify broadcasts `server_restarting` to all connected clients, runs `PRAGMA wal_checkpoint(PASSIVE)`, and closes the rate limiter cleanly. Strict CORS allows no-origin, `localhost`, and `PUBLIC_BASE_URL`, paired with a `Content-Security-Policy` header (`media-src` allows `blob: mediastream:`) and lightweight `GET /api/metrics` (`uptimeSec`, `activeRooms`, `connectedSockets`, `activeLocks`, `gamesCount`).
- **Mobile Reconnect & Resync (`useRoomSocket.ts`):** Uses jittered exponential reconnect backoff, a 6s `pongTimeout` on every 25s ping to detect half-open zombie sockets, a 2.5s action watchdog with CAS-safe REST `dispatchAction` fallback, `visibilitychange` + `online` probe/reconnect triggers for mobile tab switches, automatic `api.getRoom` state resync on WS `CONFLICT` errors, and ref-based `setVoiceSignalHandler` dispatch to avoid React re-render churn during WebRTC SDP/ICE bursts.
- **Usage & Cost Guards:** Per-IP sliding-window HTTP rate limits (`guest`, `rooms`, `api`, `media`), optional `ROOM_CREATE_PASSCODE`, 64 KB REST body limit, WebSocket payload cap (`32 KB`), per-IP/total socket caps, and per-socket message throttling.
- **Static Headers, CDN Path Versioning & Client Caching:** At build time, `VITE_CDN_URL` sets Vite's `base` and rewrites `/art/*` (including Classic Art paintings resolved in `ClassicArtCards.tsx` from domain `artSlug`, keeping presentation paths out of `@meepletable/games`) and `/sfx/*` URLs to **CloudFront + private S3 (OAC SigV4)** (`immutable` 1-year edge cache). Because CloudFront `CachingOptimized` ignores query strings, updated media sets use **immutable path versioning** (e.g., Dixit 84-card surreal gouache deck under `cards-v2/`). On the **GCP `e2-micro`** host, Caddy routes `/api/*` and `/ws` to the slim `server-runner` API/WS container and proxies `/`, `/sw.js`, `/manifest.json`, and `/icon.svg` from CloudFront so browsers load 100% of JS/CSS/media from the edge while keeping the clean same-origin URL. For self-hosted all-in-one Docker builds, `fastify-static` sets `immutable` 1-year caching for `/assets/*`, 30-day `stale-while-revalidate` for `/art/*` & `/sfx/*`, and `no-cache` for `index.html` & `sw.js`, backed by lazy-loaded game bundles and image `loading="lazy" decoding="async"`.
- **Shareable Match Records (`/match/:matchId`):** Completed matches persist outside the SQLite room janitor lifecycle via `MatchArchiveService`, exposing standalone permanent scoreboard URLs (`MatchArchiveView.tsx` + **Copy Match Link** on `GameOverSheet`).
- **Async Hook:** Live-only mode is presented in the UI to keep game nights focused; backend `mode: 'async'`, `turn_timeout_hours`, and `webhook_url` remain available behind `ALLOW_WEBHOOKS=1` for future Discord/Slack reminders.

---

## 9. Frontend Architecture (`apps/web`)

- **Semantic `@theme` tokens** (`apps/web/src/index.css`): Shared Gallery Slate & Warm Linen palette (`--color-obsidian`, `--color-surface`, `--color-surface-elevated`, `--color-ink`, `--color-champagne`, `--color-linen`, `--color-hairline`).
- **Shared UI primitives** (`apps/web/src/components/ui/`): Reusable `Modal`, `CardLightbox` (with `Escape` and backdrop dismiss), and `PlayerBadge` components consumed across shared chrome and individual game boards.
- **Voice UI Chrome** (`apps/web/src/components/VoiceControls.tsx`): `VoiceHeaderBar` (compact header button in Lobby & GameShell), `VoiceInviteToast` (ringing 1-on-1 accept/decline), and `VoiceMixerModal` (channel switcher, private team channel, 1-on-1 call triggers, per-peer volume slider & local mute, mic selector, Mute/Deafen/PTT/Leave).
- **Code Splitting & Phase Banner Adapter:** Each game board is lazily imported via `React.lazy` in `apps/web/src/games/registry.ts`, keeping the initial lobby payload lightweight. Turn/phase banners are decoupled from `GameShell.tsx` via `apps/web/src/games/phaseBanner.ts` (`resolveGamePhaseBanner`), keeping shared chrome agnostic of individual game phase strings.
- **Mobile CI Gate (`e2e/mobile-smoke.spec.ts`):** Playwright tests a real `375×812` Chromium viewport on every PR/push (parallel `mobile-ui` CI job, caching `~/.cache/ms-playwright`), verifying guest onboarding, 1-click Solo Bots launches across Skull King, Century: Spice Road, Wingspan, Classic Art, Splendor, Flip 7, and Flip 7: With a Vengeance, zero uncaught `pageerror`s, no horizontal overflow (`scrollWidth <= 376`), and strict 3D card back containment inside `.card-3d-scene`.

---

## 10. How to Add a New Game (Step-by-Step)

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
5. **Done:** Lobbies, invite links, SQLite persistence, undo, bots, voice chat, rules modal, and chat work automatically with zero server changes.
