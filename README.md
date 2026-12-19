# 🎲 MeepleTable

[![Live Demo](https://img.shields.io/badge/live-rollnight.duckdns.org-0f766e?logo=amazonaws&logoColor=white)](https://rollnight.duckdns.org)
[![CI & Auto-Deploy](https://github.com/aniagra119/meepletable/actions/workflows/ci.yml/badge.svg)](https://github.com/aniagra119/meepletable/actions/workflows/ci.yml)
![Node.js >= 22](https://img.shields.io/badge/node-%3E%3D22.0.0-339933?logo=node.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)
[![License: MIT](https://img.shields.io/badge/license-MIT-d4b982)](LICENSE)

**A zero-friction, mobile-first online board game arena for friend groups — live at [rollnight.duckdns.org](https://rollnight.duckdns.org).**

> **Try it live:** **[https://rollnight.duckdns.org](https://rollnight.duckdns.org)** — deployed on AWS EC2 + DuckDNS + Caddy 2 auto-TLS via GitHub Actions CI/CD. Launch a 1-click Solo Bots match or share a 6-character table link.

No accounts, no passwords, no ads, no SaaS lock-in. Share a 6-character table link with your friends, pick a nickname, and play **live multiplayer** on voice chat or launch a **1-click Solo Bots** match—with all 8 games built on an extensible plugin engine with curated `.webp` artwork, tabletop foley audio (`.mp3`), and strict server-enforced rules.

---

## Screenshots

![MeepleTable Lobby & Game Shelf](docs/screenshots/lobby.webp)

| Classic Art | Wingspan |
| :---: | :---: |
| ![Classic Art museum gallery board](docs/screenshots/classic-art.webp) | ![Wingspan opening sanctuary draft](docs/screenshots/wingspan.webp) |

| Century: Spice Road | Decrypto |
| :---: | :---: |
| ![Century: Spice Road caravan table](docs/screenshots/century.webp) | ![Decrypto secret cipher console](docs/screenshots/decrypto.webp) |

---

## Highlights

- **Zero-Friction Onboarding:** Open an invite link → type a display name + pick an avatar/color (uniquely enforced per room across lobby, bots, start, and rematch) → sit at the table immediately. Sessions persist via bearer token + a 6-character **Recovery PIN**.
- **1-Click Solo Bots & Real-Time Tables:**
  - **Live WebSocket Sync & Social Play:** First-frame WS `auth` (no query-string token leakage), 25s client/server keepalive heartbeats, jittered mobile reconnect (`visibilitychange` + `online`) with automatic `409` resync, floating quick **Reactions**, **Turn Nudge** (with cooldown), table & private-team chat, reversible **Undo** (automatically locked once hidden information is revealed), **Shareable Scoreboard**, **Switch Game (Keep Crew)** with **Tonight's Crown** multi-game standings, and instant **Rematch**.
  - **Disconnect Recovery, Vote-Out & Cleanup:** Friends can **vote out** AFK/disconnected players to a bot (majority quorum + 2-player online abuse guard), **step out** to a bot themselves, assign a **host bot stand-in**, **reclaim** their seat on return, **claim host** if the host goes offline, or **manually close/leave tables** (`DELETE /api/rooms/:code` + 2-click UI confirm on Shelf/Lobby/Table/Game Over). Host leaving a lobby promotes the next human (or auto-closes if empty), empty tables pause bots immediately, and a 5-minute SQLite janitor sweeps abandoned lobbies (`30m`), zero-human games (`10m`), empty live games (`2h`), and finished tables (`24h`).
  - **1-Click Solo Bots (Smart Tactical vs Chill AI):** Jump into any of the 8 games immediately with configurable **`chill` / `tactical` bot difficulty** (`BotScheduler` → `GameDefinition.botAction`): trick-aware Skull King bidding & Mermaid/SK/Pirate play, multi-repeat Century deficit planning, bonus/goal-aware Wingspan drafting & food selection, bet-protecting Classic Art plays, exact reverse-scored Faraway picks, merge-seeking Jungo combos, **real 330-word thematic Decrypto clue bank** with zero-cheat history-only interception, and clue-affinity Dixit voting/decoys.
- **Mobile-First PWA:** Designed from 375px phone screens up (`viewport-fit=cover`, thumb-zone controls, swipeable rows, tabbed Wingspan mats, installable via `manifest.json`) with a unified **Gallery Slate & Warm Linen** design system using Tailwind v4 `@theme` tokens, decoupled `phaseBanner.ts` game chrome adapter, and shared `Modal`/`CardLightbox`/`PlayerBadge` primitives.
- **8 Complete Playable Games:** Server-enforced rules validation, strict per-player hidden-information masking, smart bots for solo play or filling seats, curated `.webp` card/board assets, `.mp3` foley audio cues, and **106** Vitest tests (`4` engine + `79` game rules/contracts/bot AI + `23` server/WebSocket E2E) plus a **Playwright `375×812` mobile CI smoke gate**.
- **Concurrency, Hardening & Performance:** Atomic `BEGIN IMMEDIATE` room+log SQLite WAL transactions with DB-level optimistic `version` CAS and idempotent boot migrations, idle-evicting per-room mutexes (`withLock`), simultaneous-phase version reconciliation, first-frame WS auth, strict CORS/CSP, graceful `SIGTERM` shutdown (`server_restarting` + WAL checkpoint), `GET /api/metrics`, single-read `createBroadcastProjector` WS fan-out, `isAlive` dead-socket reaping, single-hop proxy IP trust (`isTrustedProxyAddress`), conflict-safe lobby profile sync, server-enforced role-scoped authorization (host / last-mover / round-controller / quorum — see [docs/LLD.md](docs/LLD.md)), typed `AppError` hierarchy (`400`/`401`/`403`/`404`/`409`), SSRF-guarded `WebhookNotifier`, TTL/FIFO janitor protecting active WebSocket rooms, per-IP HTTP & WS rate limiting, lazy-loaded board chunks, Service Worker caching, and Biome linting in CI.

---

## Included Games (8)

| Game | Players | Complexity | Key Implemented Mechanics |
| :--- | :---: | :---: | :--- |
| **Century: Spice Road** | 2–5 | Light | 4 spice tiers, 10-cube caravan cap, 43 merchant cards, market cube placement, 36 point cards, Gold/Silver coins |
| **Wingspan** | 1–5 | Medium-Heavy | 66 birds, 14 bonus cards, 12 round goals, opening draft, 5-die birdfeeder, 2-for-1 food sub, white/brown/pink powers |
| **Decrypto** | 4–8 (2 teams) | Medium | Secret 4-word team screens, 24 3-digit codes, dual 4-column clue sheets, private team-only chat, interceptions & miscommunications |
| **Faraway** | 2–6 | Light | 68 Regions + 45 Sanctuaries, simultaneous play, ascending-duration draft, exact right-to-left reverse scoring |
| **Classic Art** | 2–5 | Light | 65 curated fine-art cards, `3×` Triple opening bet, final-round hidden discard, exclusive betting tracks & ≤1 chip catch-up refund |
| **Skull King** | 2–8 | Light | 70-card 2021 deck, simultaneous bidding, follow-suit + Specials, Mermaid/SK/Pirate/Tigress hierarchy & 14s bonuses |
| **Jungo** | 2–5 | Light | 72 cards with duals (`1/2..7/8`), fixed un-sortable hand order, take/discard beaten cards, immediate `JUNGO!` drawn combos |
| **Dixit** | 3–8 | Light | Custom `.webp` illustrated dreamscape cards, 3-player 2-decoy rule, secret voting, official all/none/some + decoy scoring |

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│  apps/web (React 19 + Vite + Tailwind v4 PWA)                       │
│   ├─ Shared @theme tokens + ui/ (Modal, CardLightbox, PlayerBadge)  │
│   ├─ NamePrompt / HomeView / LobbyView / GameShell / GameOverSheet  │
│   └─ games/registry.ts ──▶ 8 lazy-loaded mobile-first Board UIs     │
└──────────────────────────┬───────────────────────────┬──────────────┘
                           │ REST (/api/*)             │ WebSocket (/ws)
┌──────────────────────────▼───────────────────────────▼──────────────┐
│  apps/server (Fastify 5 + ws + Node 22 built-in node:sqlite)        │
│   ├─ errors.ts (AppError → 400 / 401 / 403 / 404 / 409)             │
│   ├─ IdentityService · RateLimiter · TTL/FIFO SQLite Janitor        │
│   ├─ RoomManager ──▶ BotScheduler + opt-in WebhookNotifier (SSRF)   │
│   └─ WsHub (25s heartbeats + per-socket game.maskState(state, id))  │
└──────────────────────────┬──────────────────────────────────────────┘
                           │ imports
         ┌─────────────────┴─────────────────┐
         ▼                                   ▼
┌─────────────────────┐           ┌───────────────────────────────────┐
│  packages/engine    │◀──────────│  packages/games                   │
│  - GameDefinition   │           │  - 8 isolated pure game plugins   │
│  - GameRunner       │           │  - Modular Wingspan rules split   │
│  - SeededRNG        │           │  - createDefaultRegistry()        │
│  - Primitives       │           │  - contract.test.ts (all 8 games) │
└─────────────────────┘           └───────────────────────────────────┘
```

See [docs/LLD.md](docs/LLD.md) for the full Low-Level Design (including server service decomposition, error hierarchy, hardening, caching, and step-by-step extension guide), [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for the AWS EC2 + DuckDNS + Caddy TLS + GitHub Actions CI/CD runbook, and [docs/GAMES.md](docs/GAMES.md) for rules notes.

---

## Quickstart (Local Development)

**Prerequisites:** Node.js `>= 22.0.0` (uses built-in `node:sqlite`) and `pnpm`.

```bash
pnpm install
pnpm dev
```

- Frontend dev server: `http://localhost:5173` (proxies `/api` and `/ws` to `:3001`)
- Backend API + WebSocket server: `http://localhost:3001`

### Production Build & Start

```bash
pnpm build
NODE_ENV=production PORT=4318 DB_PATH=./data/meepletable.sqlite pnpm start
```

### Run Typechecks, Lint & Tests

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm test:mobile
```

---

## Deploy & Host (Share with Friends)

See **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)** for the full production runbook covering AWS EC2, DuckDNS, Caddy 2 automatic HTTPS, GitHub Actions secrets/variables, backups, and disaster recovery.

```mermaid
flowchart LR
    PUSH["Push / PR to main"] --> VERIFY["GitHub Actions: verify<br/>(build, typecheck, Biome lint, 106 tests)"]
    PUSH --> MOBILE["GitHub Actions: mobile-ui<br/>(Playwright 375x812 Chromium)"]
    VERIFY -->|"main / workflow_dispatch"| BACKUP["SSH + Hot SQLite .backup<br/>& Tag :previous Image"]
    MOBILE -->|"main / workflow_dispatch"| BACKUP
    BACKUP --> DEPLOY["AWS EC2 Docker Compose<br/>(Fastify 5 + WS + EBS SQLite)"]
    DEPLOY --> CADDY["Caddy 2 Auto-TLS + DuckDNS<br/>(rollnight.duckdns.org)"]
    CADDY --> HEALTH["GET /api/health<br/>(ok:true, gamesCount:8)"]
    HEALTH -->|"Fail"| ROLLBACK["Auto-Rollback to :previous"]
```

### 1. Instant HTTPS Share via `ngrok` (Zero Cloud Setup)

Run MeepleTable locally and expose it immediately over HTTPS + WSS:

```bash
pnpm build
NODE_ENV=production PORT=4318 DB_PATH=./data/meepletable.sqlite pnpm start
# In another terminal:
ngrok http 4318
```

Send your friends the printed `https://...` forwarding URL (or `/room/<CODE>` invite link).

### 2. Render Blueprint (`render.yaml`, Always-On Cloud)

1. Push this repo to GitHub.
2. In Render, click **New → Blueprint** and select the repo — `render.yaml` configures Docker build, `NODE_ENV=production`, `PORT=3001`, and `/api/health`.
3. Uncomment the `disk:` block in `render.yaml` if running on a Starter+ plan to persist SQLite across redeploys.

### 3. Fly.io (`fly.toml`, Persistent SQLite Volume)

```bash
fly launch --copy-config
fly volumes create meepletable_data --size 1 --region sin
fly deploy
```

### 4. Railway (`railway.json`)

Connect the GitHub repository in Railway; `railway.json` automatically builds with `Dockerfile` and wires `/api/health`.

### 5. AWS EC2 (Persistent SQLite + Automatic HTTPS)

Uses [deploy/docker-compose.aws.yml](deploy/docker-compose.aws.yml) + Caddy (`deploy/Caddyfile`) with automatic TLS and SQLite persisted on EBS at `/opt/meepletable/data/meepletable.sqlite`:

```bash
./deploy/aws-deploy.sh <EC2_PUBLIC_IP> ~/.ssh/meepletable-key.pem
```

### 6. CI/CD & Auto-Deploy (GitHub Actions)

- **Pull Requests & Pushes to `main`:** `.github/workflows/ci.yml` runs two parallel gates — `verify` (`pnpm build`, `pnpm typecheck`, `pnpm lint`, and all **106** Vitest tests) and `mobile-ui` (**Playwright `375×812` Chromium** smoke & 3D card containment checks).
- **Auto-Deploy (`main` + manual `workflow_dispatch`):** After both `verify` and `mobile-ui` pass, the `deploy` job automatically snapshots a hot SQLite backup (`pre-deploy-<sha>.sqlite` in `/opt/meepletable/backups`), tags the previous Docker image for rollback, streams `HEAD` over SSH into `/opt/meepletable/app`, rebuilds the stack, verifies `GET /api/health` (`"ok":true` & `"gamesCount":8`), and automatically rolls back if health checks fail. Runtime metrics are exposed at `GET /api/metrics`. Deployment URL is configured via the repository variable `DEPLOY_URL`.
- **Automated Maintenance:** `.github/dependabot.yml` checks `npm` and `github-actions` updates weekly, while `/etc/cron.d/meepletable-backup` (daily) and `/etc/cron.d/meepletable-docker-prune` (weekly) back up SQLite and prune stale Docker images on EC2.

### 7. Self-Hosted Docker / Docker Compose

```bash
docker compose up --build -d
```

Environment variables:
- `PORT` (default `3001`)
- `DB_PATH` (default `./data/meepletable.sqlite`; mount a persistent volume at `/app/data`)
- `PUBLIC_BASE_URL` (optional public base URL used for generated invite/webhook links)
- `ALLOW_WEBHOOKS` (default off; set `1` to enable opt-in HTTPS-only async turn webhooks)
- `ROOM_CREATE_PASSCODE` (optional shared passcode required to open new tables)

---

## Attribution & Disclaimer

This is a **non-commercial, personal, and educational** project. Original tabletop game rules, titles, and trademarks belong to their respective publishers and designers. See [CREDITS.md](CREDITS.md) for publisher disclaimers and artwork/media source credits.

## License

[MIT](LICENSE)
