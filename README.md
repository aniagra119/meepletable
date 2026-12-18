# 🎲 MeepleTable

**A private, zero-friction, mobile-first online board game arena for friend groups.**

No accounts, no passwords, no ads, no SaaS lock-in. Share a 6-character table link with your friends, pick a nickname, and play **live multiplayer** on voice chat or launch a **1-click Solo Bots** match—with all 8 games built on an extensible plugin engine with custom illustrated artwork (`.webp`) and tabletop foley audio (`.mp3`).

---

## Highlights

- **Zero-Friction Onboarding:** Open an invite link → type a display name + pick an avatar → sit at the table immediately. Sessions persist via bearer token + a 6-character **Recovery PIN** to resume on another phone or browser.
- **1-Click Solo Bots & Real-Time Tables:**
  - **Live WebSocket Sync:** 25s client/server keepalive heartbeats, live presence indicators, table & private-team chat, reversible **Undo** (automatically locked once hidden information is revealed), and instant **Rematch**.
  - **1-Click Solo Bots:** Jump into any of the 8 games immediately with automated bot seats, configurable table options, and SQLite state persistence.
- **Mobile-First PWA:** Designed from 375px phone screens up (`viewport-fit=cover`, thumb-zone controls, swipeable rows, tabbed Wingspan mats, installable via `manifest.json`).
- **8 Complete Playable Games:** Server-enforced rules validation, strict per-player hidden-information masking, bots for solo play or filling seats, custom illustrated `.webp` card/board assets, `.mp3` foley audio cues, and automated full-game WebSocket E2E tests.

---

## Included Games (8)

| Game | Players | Complexity | Key Implemented Mechanics |
| :--- | :---: | :---: | :--- |
| **Century: Spice Road** | 2–5 | Light | 4 spice tiers, 10-cube caravan cap, 43 merchant cards, market cube placement, 36 point cards, Gold/Silver coins |
| **Wingspan** | 1–5 | Medium-Heavy | 66 birds, 14 bonus cards, 12 round goals, opening draft, 5-die birdfeeder, 2-for-1 food sub, white/brown/pink powers |
| **Decrypto** | 4–8 (2 teams) | Medium | Secret 4-word team screens, 24 3-digit codes, dual 4-column clue sheets, private team-only chat, interceptions & miscommunications |
| **Faraway** | 2–6 | Light | 68 Regions + 45 Sanctuaries, simultaneous play, ascending-duration draft, exact right-to-left reverse scoring |
| **Classic Art** | 2–5 | Light | 65 cards (11+2 per exhibition), 2× High-Risk bets, exclusive betting tracks, chip forfeiture & ≤1 chip catch-up refund |
| **Skull King** | 2–8 | Light | 70-card 2021 deck, simultaneous bidding, follow-suit + Specials, Mermaid/SK/Pirate/Tigress hierarchy & 14s bonuses |
| **Jungo** | 2–5 | Light | 72 cards with duals (`1/2..7/8`), fixed un-sortable hand order, take/discard beaten cards, immediate `JUNGO!` drawn combos |
| **Dixit** | 3–8 | Light | Custom `.webp` illustrated dreamscape cards, 3-player 2-decoy rule, secret voting, official all/none/some + decoy scoring |

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│  apps/web (React 19 + Vite + Tailwind v4 PWA)                       │
│   ├─ NamePrompt / HomeView / LobbyView / GameShell / GameOverSheet  │
│   └─ games/registry.ts ──▶ 8 custom mobile-first Board UIs          │
└──────────────────────────┬───────────────────────────┬──────────────┘
                           │ REST (/api/*)             │ WebSocket (/ws)
┌──────────────────────────▼───────────────────────────▼──────────────┐
│  apps/server (Fastify 5 + ws + Node 22 built-in node:sqlite)        │
│   ├─ IdentityService (zero-login guest tokens + 6-char Recovery PIN)│
│   ├─ RoomManager (per-room lock, bot scheduling, rematch, SQLite)   │
│   └─ WsHub (25s heartbeats + per-socket game.maskState(state, id))  │
└──────────────────────────┬──────────────────────────────────────────┘
                           │ imports
         ┌─────────────────┴─────────────────┐
         ▼                                   ▼
┌─────────────────────┐           ┌───────────────────────────────────┐
│  packages/engine    │◀──────────│  packages/games                   │
│  - GameDefinition   │           │  - 8 isolated game plugins        │
│  - GameRunner       │           │  - createDefaultRegistry()        │
│  - SeededRNG        │           │  - contract.test.ts (all 8 games) │
│  - GameRegistry     │           └───────────────────────────────────┘
└─────────────────────┘
```

See [docs/LLD.md](docs/LLD.md) for the full Low-Level Design and step-by-step guide to adding new games, and [docs/GAMES.md](docs/GAMES.md) for rules notes.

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

### Run Tests & Typechecks

```bash
pnpm typecheck
pnpm test
```

---

## Deploy & Host (Share with Friends)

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

Uses [deploy/docker-compose.aws.yml](deploy/docker-compose.aws.yml) + Caddy (`deploy/Caddyfile`) with automatic TLS via `sslip.io` (or a custom domain) and SQLite persisted on EBS at `/opt/meepletable/data/meepletable.sqlite`:

```bash
./deploy/aws-deploy.sh <EC2_PUBLIC_IP> ~/.ssh/meepletable-key.pem
```

### 6. CI/CD & Auto-Deploy (GitHub Actions)

- **Pull Requests & Pushes to `main`:** `.github/workflows/ci.yml` runs `pnpm build`, `pnpm typecheck`, and all 78 workspace tests (`verify` job).
- **Auto-Deploy (`main` + manual `workflow_dispatch`):** After `verify` passes, the `deploy` job automatically snapshots a hot SQLite backup (`pre-deploy-<sha>.sqlite` in `/opt/meepletable/backups`), tags the previous Docker image for rollback, streams `HEAD` over SSH into `/opt/meepletable/app`, rebuilds the stack, verifies `GET /api/health` (`"ok":true` & `"gamesCount":8`), and automatically rolls back if health checks fail.
- **Automated Maintenance:** `.github/dependabot.yml` checks `npm` and `github-actions` updates weekly, while `/etc/cron.d/meepletable-backup` (daily) and `/etc/cron.d/meepletable-docker-prune` (weekly) back up SQLite and prune stale Docker images on EC2.

### 7. Self-Hosted Docker / Docker Compose

```bash
docker compose up --build -d
```

Environment variables:
- `PORT` (default `3001`)
- `DB_PATH` (default `./data/meepletable.sqlite`; mount a persistent volume at `/app/data`)
- `PUBLIC_BASE_URL` (optional public base URL used for generated invite/webhook links)

---

## License

[MIT](LICENSE)
