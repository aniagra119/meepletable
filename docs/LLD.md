# MeepleTable — Low-Level Design (LLD)

This document describes the module boundaries, core game-engine contract, security invariants, persistence model, and extension guide for adding new games to **MeepleTable**.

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

- **`@meepletable/engine`**: Pure TypeScript types, Mulberry32 `SeededRNG`, `GameRegistry`, `GameRunner`, `RoomDetail`/`ServerMessage` wire protocol, and stateless primitives (`drawFromDeck`, `rankScores`, `nextIndex`).
- **`@meepletable/games`**: Pure deterministic rule modules (`setup`, `getActivePlayers`, `validateAction`, `applyAction`, `maskState`, `isGameOver`, `getScores`, `botAction`). Zero I/O, zero network, zero DOM.
- **`@meepletable/server`**: Authoritative host. Owns guest identities, SQLite persistence, room locking, bot stepping, async webhooks, and per-socket state projection.
- **`@meepletable/web`**: Mobile-first SPA/PWA rendering whatever `view` the server sends for each seat.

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

Because `RoomManager` guards every action through `withRoomLock(roomCode, ...)`, simultaneous submissions from multiple WebSocket clients never race or overwrite each other.

---

## 3. Hidden-Information Security Model

All hidden state (opponent hands, draw decks, Decrypto team keywords & 3-digit codes, Skull King secret bids, Dixit card owners before reveal) lives exclusively in server memory + SQLite (`rooms.state_json`).

**Invariant:** Neither REST endpoints nor `WsHub` ever transmit raw `TState`.
When broadcasting a room update in `WsHub.broadcastRoom(roomCode)`:
```ts
for (const sock of set) {
  const detail = this.manager.getRoomDetail(code, sock.playerId); // calls game.maskState(state, sock.playerId)
  this.send(sock.ws, { type: 'room_state', room: detail });
}
```
- Spectators (`viewerId === null`) receive a fully sanitized public view.
- In Decrypto, `chat_messages` are additionally partitioned by `channel` (`'public'` vs `'team:white'` / `'team:black'`), enforced on both REST reads and WebSocket broadcasts.

---

## 4. Deterministic RNG & Undo Invalidation

Randomness flows strictly through `SeededRNG` (Mulberry32). `GameRunner` snapshots `rngState` before every action and stores it alongside `state` in SQLite:
- Same initial seed + identical action sequence = byte-for-byte identical state (verified in `packages/games/src/contract.test.ts`).
- When `applyAction` returns `{ revealedHiddenInfo: true }` (drawing from a deck, revealing simultaneous bids/cards, advancing rounds), `GameRunner` clears `undoStack` automatically under `'until-hidden-reveal'` so players can never undo after peeking at hidden information.

---

## 5. Persistence & Live/Async Concurrency

`apps/server/src/db/schema.ts` uses Node 22's built-in `node:sqlite` (`DatabaseSync` with `WAL` mode):
- `guests`: `id`, `token_hash` (SHA-256 of bearer token), `recovery_code` (6-char uppercase PIN), `name`, `avatar`, `color`.
- `rooms`: `code`, `game_id`, `host_id`, `mode` (`'live' | 'async'`), `status`, `options_json`, `allow_undo`, `turn_timeout_hours`, `webhook_url`, `state_json`, `rng_state`, `version`, `undo_stack_json`, `active_player_ids_json`, `turn_deadline_at`.
- `room_players`: seat order, `is_bot`, `team`.
- `action_log` & `chat_messages`: append-only table history (rewound cleanly on `undo`).

### Live vs Async Behavior
- **Optimistic Concurrency:** Actions include optional `expectedVersion`; stale clients receive a version-mismatch error and immediately sync from the latest `room_state`.
- **Async Notifications:** When `mode === 'async'`, `webhook_url` is set, and `activePlayerIds` changes to include a new human player, `RoomManager` fires an async JSON POST (`{ content, roomCode, gameId, activePlayers }`) compatible with Discord/Slack incoming webhooks.

---

## 6. How to Add a New Game (Step-by-Step)

1. **Create the Rules Plugin:**
   Add `packages/games/src/<your-game>/`:
   - `types.ts` (`TState`, `TAction`, `TView`, `TOptions`)
   - `data.ts` (deck/card/board definitions)
   - `rules.ts` (implement `GameDefinition`)
   - `rules.test.ts` (targeted edge-case unit tests)
   - `index.ts` (re-export)
2. **Register It:**
   Add the new `GameDefinition` to `ALL_GAMES` in `packages/games/src/index.ts`.
3. **Verify Automatically:**
   Run `pnpm --filter @meepletable/games test`. `contract.test.ts` automatically runs determinism, invalid-action, hidden-info masking, and a full bot-driven game-to-completion simulation against your new game!
4. **Build the Mobile Board UI:**
   - Add `apps/web/src/games/<your-game>/Board.tsx` implementing `GameBoardProps<TView>`.
   - Register it in `apps/web/src/games/registry.ts`.
5. **Done:** Lobbies, invite links, Live/Async modes, SQLite persistence, undo, bots, rules modal, and chat work automatically with zero server changes.
