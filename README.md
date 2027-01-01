# 🎲 MeepleTable

[![Live Demo](https://img.shields.io/badge/live-rollnight.duckdns.org-0f766e?logo=amazonaws&logoColor=white)](https://rollnight.duckdns.org)
[![CI & Auto-Deploy](https://github.com/aniagra119/meepletable/actions/workflows/ci.yml/badge.svg)](https://github.com/aniagra119/meepletable/actions/workflows/ci.yml)
![Node.js >= 22](https://img.shields.io/badge/node-%3E%3D22.0.0-339933?logo=node.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)
[![License: MIT](https://img.shields.io/badge/license-MIT-d4b982)](LICENSE)

**A zero-friction, mobile-first online board game arena for friend groups — live at [rollnight.duckdns.org](https://rollnight.duckdns.org).**

> **Try it live:** **[https://rollnight.duckdns.org](https://rollnight.duckdns.org)** — deployed on an Always-Free multi-cloud architecture (**GCP `e2-micro` + Caddy 2 auto-TLS** compute wired via **AWS SSM Hybrid**, **AWS CloudFront + S3 OAC**, **DynamoDB Provisioned**, **EventBridge/Lambda canary & S3 backup verifier**, **CloudWatch/SNS**) via **Zero-SSH immutable GitHub Actions OIDC**. Launch a 1-click Solo Bots match or share a 6-character table link.

No accounts, no passwords, no ads, no SaaS lock-in. Share a 6-character table link with your friends, pick a nickname, and play **live multiplayer** on voice chat or launch a **1-click Solo Bots** match—with all 11 games built on an extensible plugin engine with curated `.webp` artwork, tabletop foley audio (`.mp3`), and strict server-enforced rules.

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
  - **1-Click Solo Bots (Smart Tactical vs Chill AI):** Jump into any of the 11 games immediately with configurable **`chill` / `tactical` bot difficulty** (`BotScheduler` → `GameDefinition.botAction`): trick-aware Skull King bidding & Mermaid/SK/Pirate play, multi-repeat Century deficit planning, bonus/goal-aware Wingspan drafting & food selection, bet-protecting Classic Art plays, exact reverse-scored Faraway picks, merge-seeking Jungo combos, **real 330-word thematic Decrypto clue bank** with zero-cheat history-only interception, clue-affinity Dixit voting/decoys, Splendor gem/noble planning, and zero-cheat Flip 7 / Flip 7 Vengeance bust-risk probability heuristics.
- **Mobile-First PWA:** Designed from 375px phone screens up (`viewport-fit=cover`, thumb-zone controls, swipeable rows, tabbed Wingspan mats, installable via `manifest.json`) with a unified **Gallery Slate & Warm Linen** design system using Tailwind v4 `@theme` tokens, decoupled `phaseBanner.ts` game chrome adapter, and shared `Modal`/`CardLightbox`/`PlayerBadge` primitives.
- **P2P WebRTC Voice Chat (Table / Team / 1-on-1):** Direct browser-to-browser DTLS-SRTP audio mesh (**zero server media egress**) that stays connected across Lobby → Game → Rematch → Switch Game. Supports **Common Table** (`table`), **Private Team Channels** (`team:white`/`team:black`), and **Private 1-on-1 Calls** (`dm:<idA>:<idB>`) with ringing invites/decline, server-enforced channel ACLs & team-switch auto-eviction (`VoiceSignalingService`), active-socket tab ownership, W3C Perfect Negotiation with per-peer FIFO signaling (`WebRtcMeshManager`), `GainNode` `0–150%` mixer with iOS muted-anchor fix + 10 Hz RMS VAD (`VoiceAudioEngine`), Mute (`M`), Deafen, Push-to-Talk (`Space` + touch), and live mic hot-swap (`replaceTrack`).
- **11 Complete Playable Games:** Server-enforced rules validation, strict per-player hidden-information masking, smart bots for solo play or filling seats, curated `.webp` card/board assets, `.mp3` foley audio cues, and **Vitest** (engine/game contracts, bot AI, WebRTC mesh negotiation, server/WebSocket E2E) plus a **Playwright `375×812` mobile CI smoke gate**.
- **Shareable Permanent Match Archives (`/match/:matchId`):** Every finished match is archived asynchronously to **DynamoDB** (Provisioned Always Free tier, concurrent `by-game` GSI queries, 3s abort timeout, in-memory local fallback) so **Copy Match Link** scoreboards survive the SQLite room janitor permanently.
- **Zero-SSH Multi-Cloud Platform & Decoupled Delivery:** Private S3 + **CloudFront (OAC SigV4)** serves **100% of the frontend (`index.html`, `/assets/*`, `/art/*` incl. Classic Art paintings & path-versioned Dixit `cards-v2/`, `/sfx/*`)**; a **GCP Always Free `e2-micro`** VM runs a slim backend-only API/WS/signaling container (`target: server-runner`) behind Caddy 2 edge routing; daily SQLite `.backup` uploads trigger a Python 3.12 **Lambda `PRAGMA integrity_check` verifier**; an EventBridge 5-minute Node.js 22 **canary Lambda** + CloudWatch alarms/SNS alert on downtime or latency spikes; `deploy/infra/` codifies AWS resources in Terraform; and GitHub Actions ships independent **`deploy-web`** (S3+CloudFront, zero WS drop) and **`deploy-server`** (AWS SSM Hybrid) jobs via **immutable OIDC**.
- **Concurrency, Hardening & Performance:** Atomic `BEGIN IMMEDIATE` room+log SQLite WAL transactions with DB-level optimistic `version` CAS and idempotent boot migrations, idle-evicting per-room mutexes (`withLock`), simultaneous-phase version reconciliation, first-frame WS auth, authenticated `GET /api/voice/config` (`no-store`), stealth `404` timing-safe `GET /api/activity`, strict CORS/CSP (`media-src blob: mediastream:`), graceful `SIGTERM` shutdown (`server_restarting` + WAL checkpoint), `GET /api/metrics`, single-read `createBroadcastProjector` WS fan-out, `isAlive` dead-socket reaping, single-hop proxy IP trust (`isTrustedProxyAddress`), conflict-safe lobby profile sync, server-enforced role-scoped authorization (see [docs/LLD.md](docs/LLD.md)), typed `AppError` hierarchy (`400`/`401`/`403`/`404`/`409`), SSRF-guarded `WebhookNotifier`, TTL/FIFO janitor protecting active WebSocket rooms, per-IP HTTP & WS rate limiting (`32 KB` max WS payload, isolated `voice_signal` limiter), lazy-loaded board chunks, Service Worker caching, and Biome linting in CI.

---

## Included Games (11)

| Game | Players | Complexity | Key Implemented Mechanics |
| :--- | :---: | :---: | :--- |
| **Century: Spice Road** | 2–5 | Light | 4 spice tiers, 10-cube caravan cap, 43 merchant cards, market cube placement, 36 point cards, Gold/Silver coins |
| **Splendor** | 2–4 | Light | Exact 90 printed Space Cowboys cards (`40/30/20`), 10 base-game nobles, Renaissance art & poker-chip tokens, `4/5/7` scaled gem piles + Gold wilds, blind reserve masking, 10-token cap, deadlock pass & fewest-cards tiebreaker |
| **Wingspan** | 1–5 | Medium-Heavy | 66 birds, 14 bonus cards, 12 round goals, opening draft, 5-die birdfeeder, 2-for-1 food sub, white/brown/pink powers |
| **Decrypto** | 4–8 (2 teams) | Medium | Secret 4-word team screens, 24 3-digit codes, dual 4-column clue sheets, private team-only chat, interceptions & miscommunications |
| **Faraway** | 2–6 | Light | 68 Regions + 45 Sanctuaries, simultaneous play, ascending-duration draft, exact right-to-left reverse scoring |
| **Classic Art** | 2–5 | Light | 65 curated fine-art cards, `2×` High-Risk / `3×` Double Down opening wager, 2p House deck, final-round hidden discard & 5+ category tracks |
| **Skull King** | 2–8 | Light | 70-card 2021 deck, simultaneous bidding, follow-suit + Specials, Mermaid/SK/Pirate/Tigress hierarchy & 14s bonuses |
| **Jungo** | 2–5 | Light | 72 cards with duals (`1/2..7/8`), fixed un-sortable hand order, take/discard beaten cards, immediate `JUNGO!` drawn combos |
| **Dixit** | 3–8 | Light | Original 84-card surreal gouache `.webp` deck (`cards-v2/`), automatic reshuffle, 3-player 2-decoy rule, secret voting, official all/none/some + uncapped decoy scoring |
| **Flip 7** | 2–8 | Light | 94-card weighted deck (`0–12`), Freeze / Flip Three / Second Chance, `+2..+10` & `×2` modifiers, Flip 7 (`+15`) instant round end, tiebreaker round on ties at 200+ |
| **Flip 7: With a Vengeance** | 2–8 | Light | 108-card `0–13` deck, Zero Curse, Unlucky 7 wipe, Lucky 13 pair-safe, red penalties (`÷2`, `-2..-10`), Steal/Swap/Discard/Flip Four/Just One More on active & stayed players, tiebreaker round on ties at 200+ |

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│  apps/web (React 19 + Vite + Tailwind v4 PWA)                       │
│   ├─ Shared @theme tokens + ui/ (Modal, CardLightbox, PlayerBadge)  │
│   ├─ NamePrompt / HomeView / LobbyView / GameShell / GameOverSheet  │
│   ├─ lib/voice/ (WebRtcMeshManager + VoiceAudioEngine, P2P Audio)   │
│   └─ games/registry.ts ──▶ 11 lazy-loaded mobile-first Board UIs    │
└──────────────────────────┬───────────────────────────┬──────────────┘
                           │ REST (/api/*)             │ WebSocket (/ws)
┌──────────────────────────▼───────────────────────────▼──────────────┐
│  apps/server (Fastify 5 + ws + Node 22 built-in node:sqlite)        │
│   ├─ errors.ts (AppError → 400 / 401 / 403 / 404 / 409)             │
│   ├─ IdentityService · RateLimiter · TTL/FIFO SQLite Janitor        │
│   ├─ RoomManager ──▶ BotScheduler + opt-in WebhookNotifier (SSRF)   │
│   ├─ VoiceSignalingService (table/team/DM ACLs + SDP/ICE bounds)    │
│   └─ WsHub (25s heartbeats + per-socket game.maskState(state, id))  │
└──────────────────────────┬──────────────────────────────────────────┘
                           │ imports
         ┌─────────────────┴─────────────────┐
         ▼                                   ▼
┌─────────────────────┐           ┌───────────────────────────────────┐
│  packages/engine    │◀──────────│  packages/games                   │
│  - GameDefinition   │           │  - 11 isolated pure game plugins  │
│  - GameRunner       │           │  - Modular Wingspan rules split   │
│  - SeededRNG        │           │  - createDefaultRegistry()        │
│  - Primitives       │           │  - contract.test.ts (all 11 games)│
└─────────────────────┘           └───────────────────────────────────┘
```

See [docs/LLD.md](docs/LLD.md) for the full Low-Level & High-Level Design (including P2P WebRTC voice chat, server service decomposition, error hierarchy, hardening, caching, and step-by-step extension guide), [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for the multi-cloud GCP `e2-micro` + AWS CloudFront/SSM Hybrid + Caddy TLS + GitHub Actions CI/CD runbook, and [docs/GAMES.md](docs/GAMES.md) for rules notes.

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

See **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)** for the full production runbook covering GCP Always Free `e2-micro`, AWS CloudFront/S3/DynamoDB/Lambda/SSM Hybrid, DuckDNS, Caddy 2 automatic HTTPS, GitHub Actions OIDC, backups, and disaster recovery.

```mermaid
flowchart LR
    PUSH["Push / PR to main"] --> VERIFY["GitHub Actions: verify<br/>(build, typecheck, Biome lint, Vitest)"]
    PUSH --> MOBILE["GitHub Actions: mobile-ui<br/>(Playwright 375x812 Chromium)"]
    VERIFY -->|"main / workflow_dispatch"| OIDC["OIDC AssumeRole<br/>(Zero SSH / Zero AWS Keys)"]
    MOBILE -->|"main / workflow_dispatch"| OIDC
    OIDC --> CDN["S3 Assets Sync<br/>+ CloudFront OAC CDN"]
    OIDC --> SSM["SSM Hybrid SendCommand → GCP VM<br/>Hot SQLite .backup → S3<br/>(triggers Lambda verifier)"]
    SSM --> DEPLOY["Docker Compose + Caddy 2<br/>(awslogs → CloudWatch Logs)<br/>+ DynamoDB Cold Archive"]
    DEPLOY --> HEALTH["GET /api/health<br/>(ok:true, gamesCount:11)"]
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

### 5. Cloud VM + Caddy Auto-TLS (Persistent SQLite + Automatic HTTPS)

Uses [deploy/docker-compose.aws.yml](deploy/docker-compose.aws.yml) + Caddy (`deploy/Caddyfile`) with automatic TLS and SQLite persisted at `/opt/meepletable/data/meepletable.sqlite` (production runs on **GCP Always Free `e2-micro`** managed via **AWS SSM Hybrid**).

### 6. CI/CD & Decoupled Zero-SSH Auto-Deploy (GitHub Actions OIDC)

- **Pull Requests & Pushes to `main`:** `.github/workflows/ci.yml` (Node 24 actions) runs two parallel gates — `verify` (`pnpm build`, `pnpm typecheck`, `pnpm lint`, and the full Vitest suite across engine, games, server, and web) and `mobile-ui` (**Playwright `375×812` Chromium** smoke & 3D card containment checks with `~/.cache/ms-playwright` caching).
- **Decoupled Deploys (`main` + `workflow_dispatch`):** After both gates pass, a `changes` job triggers parallel **`deploy-web`** (builds `apps/web` with `VITE_CDN_URL`, syncs `/assets/*`, `/art/*`, `/sfx/*` + `no-cache` shell to S3, invalidates CloudFront — **zero backend restart or WS drop**) and/or **`deploy-server`** (prebuilds slim `dist/` on the runner, uploads runtime tarball to S3, batches `/meepletable/*` SSM parameter reads, and runs **`ssm:SendCommand`** via `bash` over **AWS SSM Hybrid** with `deploy/Dockerfile.runtime` — zero `tsc` on the 1 GB VM, snapshots SQLite to S3, reloads Caddy, verifies `/api/health`, and auto-rollbacks on failure). Full AWS Terraform IaC lives in [`deploy/infra/`](deploy/infra/).
- **Automated Maintenance:** `.github/dependabot.yml` checks `npm` and `github-actions` updates weekly, while `/etc/cron.d/meepletable-backup` (daily hot backup to S3) and `/etc/cron.d/meepletable-docker-prune` (weekly image cleanup) keep the VM lean.

### 7. Self-Hosted Docker / Docker Compose

```bash
docker compose up --build -d
```

Environment variables:
- `PORT` (default `3001`)
- `DB_PATH` (default `./data/meepletable.sqlite`; mount a persistent volume at `/app/data`)
- `PUBLIC_BASE_URL` (optional public base URL used for generated invite/webhook links)
- `VOICE_ICE_SERVERS_JSON` (optional JSON array of `RTCIceServer` entries for TURN relay; served auth-only with `Cache-Control: no-store`)
- `ADMIN_ACTIVITY_KEY` (optional admin secret enabling private `GET /api/activity` with stealth `404` when unset/wrong)
- `ALLOW_WEBHOOKS` (default off; set `1` to enable opt-in HTTPS-only async turn webhooks)
- `ROOM_CREATE_PASSCODE` (optional shared passcode required to open new tables)

---

## Attribution & Disclaimer

This is a **non-commercial, personal, and educational** project. Original tabletop game rules, titles, and trademarks belong to their respective publishers and designers. See [CREDITS.md](CREDITS.md) for publisher disclaimers and artwork/media source credits.

## License

[MIT](LICENSE)
