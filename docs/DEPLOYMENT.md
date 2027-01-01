# MeepleTable — Production Deployment, Multi-Cloud Architecture & CI/CD Guide

This guide documents the live **~₹1/mo (`~\$0.01/mo`) Always-Free Multi-Cloud architecture** powering MeepleTable at **[rollnight.duckdns.org](https://rollnight.duckdns.org)**: **GCP Always Free `e2-micro` (`us-west1-b`)** compute + **AWS Always Free** edge/data/observability (`ap-south-1`: **CloudFront + S3 OAC**, **DynamoDB Provisioned**, **S3 + Lambda SQLite integrity verifier**, **CloudWatch Logs / Alarms / EventBridge synthetic canary / SNS**, and **Zero-SSH GitHub Actions OIDC + AWS SSM Hybrid**) — moving compute off AWS EC2 saves **~₹1,360/mo** after the 12-month EC2 Free Tier expires while keeping AWS's 1 TB/mo Always-Free CDN.

---

## 1. End-to-End Multi-Cloud Architecture

```mermaid
flowchart TB
    USER["Player Browser / Mobile PWA"] -->|"HTTPS /assets/*, /art/*, /sfx/*"| CF["CloudFront CDN (OAC SigV4)<br/>d3oz0x0nryfxe9.cloudfront.net"]
    CF --> S3A["S3 Private Assets Bucket<br/>(SPA shell + immutable bundles & media)"]
    USER <-->|"WebRTC DTLS-SRTP P2P Audio<br/>(STUN/TURN, 0 Server Egress)"| PEER["Other Players' Browsers"]
    USER -->|"HTTPS & WSS /api/*, /ws, /"| CADDY["GCP e2-micro + Caddy 2 Edge Router<br/>rollnight.duckdns.org (80/443 only)"]
    CADDY -->|"Proxy / & /sw.js"| CF
    CADDY -->|"Proxy /api/* & /ws"| APP["Fastify 5 + WebSocket Container<br/>(server-runner, API/WS + Voice Signaling)"]
    APP -->|"Hot live state (WAL + CAS)"| SQLITE["Persistent Disk SQLite Database<br/>/opt/meepletable/data/meepletable.sqlite"]
    APP -.->|"Cold GAME_OVER archive (3s timeout)"| DDB["DynamoDB meepletable-matches<br/>(Provisioned 5R/5W + GSI by-game 5R/5W)"]
    APP -->|"awslogs (non-blocking, 7d TTL)"| CWL["CloudWatch Logs<br/>/meepletable/app & /meepletable/caddy"]
    CADDY -->|"awslogs JSON (non-blocking, 7d TTL)"| CWL
    CRON["Daily cron sqlite3 .backup"] --> S3B["S3 Private Backups Bucket<br/>(14d backups / 3d releases lifecycle)"]
    S3B -->|"s3:ObjectCreated:*"| LBV["Lambda backup-verifier (Py 3.12)<br/>PRAGMA integrity_check"]
    EB["EventBridge rate(5m)"] --> LCAN["Lambda canary (Node 22)<br/>/api/health + /api/metrics"]
    LCAN -->|"HTTPS probe"| CADDY
    LCAN --> CWA["CloudWatch Alarms<br/>CanaryDown · HighLatency"]
    CWA --> SNS["SNS meepletable-alerts<br/>(Dedicated Gmail alias + label)"]
    GHA["GitHub Actions (main push)"] -->|"OIDC AssumeRoleWithWebIdentity"| S3A
    GHA -->|"Slim server dist/ tarball"| S3B
    GHA -->|"AWS SSM Hybrid SendCommand (No SSH port 22)"| APP
```

---

## 2. Decoupled Zero-SSH CI/CD Pipelines (GitHub Actions OIDC + S3/CF + SSM Hybrid)

Every pull request and push to `main` runs two parallel quality gates:
- **`verify`:** `pnpm install --frozen-lockfile`, `pnpm build`, `pnpm typecheck`, `pnpm lint` (Biome), and `pnpm test` (Vitest across engine, games, server, and web WebRTC mesh suites).
- **`mobile-ui`:** Playwright `375×812` Chromium smoke & 3D card containment checks (`pnpm test:mobile`), caching `~/.cache/ms-playwright` across pushes.

On pushes to `main` (or manual `workflow_dispatch`), a lightweight `changes` job routes deployment to **two parallel, independent OIDC jobs** (`meepletable-github-deploy`, **zero AWS keys and zero SSH keys**):

1. **`deploy-web` (Frontend → S3 + CloudFront, Zero Backend Restart):**
   - Triggered by changes under `apps/web/**`, `packages/engine/**`, or lockfile/workflow changes.
   - Builds `@meepletable/web` with `VITE_CDN_URL=https://d3oz0x0nryfxe9.cloudfront.net` (rewriting Vite `base`, `/art/*` including Classic Art paintings via domain `artSlug` and path-versioned Dixit `cards-v2/`, and `/sfx/*` straight to CloudFront).
   - Uploads immutable `/assets/*`, `/art/*`, and `/sfx/*` first (`Cache-Control: public, max-age=31536000, immutable`), then uploads mutable shell files (`index.html`, `sw.js`, `manifest.json`, `icon.svg`) with `no-cache, must-revalidate`, and invalidates `/index.html`, `/sw.js`, and `/manifest.json`.
   - **Frontend-only edits ship with zero container rebuild and zero WebSocket disconnects.**
2. **`deploy-server` (Backend → Prebuilt `dist/` + `Dockerfile.runtime` via SSM Hybrid):**
   - Triggered by changes under `apps/server/**`, `packages/**`, `Dockerfile`, `deploy/Dockerfile.runtime`, `deploy/Caddyfile`, `deploy/docker-compose.aws.yml`, or lockfile/workflow changes (runs in parallel with `deploy-web`).
   - Compiles `@meepletable/engine`, `@meepletable/games`, and `@meepletable/server` on the GitHub Actions runner, packages only the slim runtime `dist/` + `package.json` manifests to `s3://<backup_bucket>/releases/server-<sha>.tar.gz` (3-day lifecycle), and invokes `AWS-RunShellScript` (`bash`) via **AWS Systems Manager Hybrid (`ssm:SendCommand`)** on the managed GCP `e2-micro` instance (`mi-*`).
   - Snapshots SQLite via `sqlite3 .backup` to S3 (automatically triggering `meepletable-backup-verifier`), tags `:previous`, fetches all `/meepletable/*` SSM parameters in one batched call, swaps in `deploy/Dockerfile.runtime` (cached `node:22-alpine` + `pnpm install --prod`, zero `tsc` on the 1 GB VM!), reloads Caddy, and polls `/api/health`. Any failure rolls back to `:previous`.

On `SIGTERM`, the container broadcasts `server_restarting` over WebSockets and executes `PRAGMA wal_checkpoint(PASSIVE)` before shutdown.

---

## 3. Always-Free Multi-Cloud Cost Breakdown

| Service | Configuration | Free-Tier Allowance | Monthly Cost |
| :--- | :--- | :--- | :---: |
| **Compute VM + Disk + IPv4** | GCP `e2-micro` (`us-west1-b`), 20 GB `pd-standard`, ephemeral IPv4 | **Always Free forever** (1 VM, 30 GB HDD, 1 GB egress/mo) | **\$0** |
| **CloudFront + S3 (OAC)** | Global CDN for `/assets/*`, `/art/*`, `/sfx/*`, SigV4 private origin | **Always Free:** 1 TB egress + 10M req/mo | **\$0** |
| **S3 Backups, Releases & Origin** | Lifecycle: `backups/` 14d, `releases/` 3d (~22 MB total) | Pay-as-you-go (<\$0.01/mo after 12m free tier) | **~\$0.01** |
| **DynamoDB (`meepletable-matches`)** | **Provisioned Mode** (`5 RCU / 5 WCU` table + `5 RCU / 5 WCU` GSI `by-game`) | **Always Free:** 25 RCU / 25 WCU, 25 GB | **\$0** |
| **Lambda × 2** | `canary` (Node 22, 128 MB, 5m) + `backup-verifier` (Py 3.12, 256 MB, S3 event) | **Always Free:** 1M req + 400k GB-sec/mo | **\$0** |
| **EventBridge + CloudWatch Alarms** | 1 scheduled rule (`rate(5m)`) + alarms | **Always Free:** 10 alarms, 5 GB logs/mo | **\$0** |
| **CloudWatch Logs** | 4 log groups, **strictly 7-day retention** | **Always Free:** 5 GB ingestion + storage | **\$0** |
| **SNS (`meepletable-alerts`)** | Email alerts routed to dedicated Gmail alias/label | **Always Free:** 1,000 email notifications/mo | **\$0** |
| **IAM OIDC + SSM Hybrid + Params** | Zero-SSH deploy + `/meepletable/*` Standard params | **Always Free:** Standard tier params & Run Command | **\$0** |
| **WebRTC Voice STUN** | Google + Cloudflare public STUN (optional TURN via env) | Free public STUN; 0 server audio bandwidth | **\$0** |

---

## 4. Architectural Decision Records (ADRs)

| Decision | Choice | Rejected Alternative | Rationale |
| :--- | :--- | :--- | :--- |
| **Compute Placement** | **GCP Always Free `e2-micro` + AWS SSM Hybrid** | Staying on AWS EC2 after 12m Free Tier | Avoids ~₹1,360/mo post-free-tier compute bills while retaining AWS CloudFront/S3/DynamoDB/Lambda/SSM tooling unchanged. |
| **Repo Topology** | **Keep monorepo** (`apps/web`, `apps/server`, `packages/engine`) | Split into frontend + backend repos | Shared TypeScript wire types (`RoomDetail`, `ServerMessage`, `ArchivedMatch`, `VoiceSignalPayload`) catch drift at compile time; delivery is decoupled at the **infra layer** (S3/CloudFront for assets, GCP VM/SSM for compute). |
| **Frontend Asset Delivery** | **CloudFront + private S3 (OAC)** | AWS Amplify Hosting | CloudFront is **Always Free forever** (1 TB/mo egress) with zero vendor lock-in and SigV4 private origin protection; Amplify's free build/bandwidth tier expires after 12 months. |
| **Asset Cache Busting** | **Immutable path versioning** (`cards-v2/`) | Query-string cache busting (`?v=2`) | CloudFront `CachingOptimized` ignores query strings, so path versioning guarantees zero stale/mixed art across edge POPs without manual invalidations. |
| **Match Persistence** | **SQLite WAL (hot) + DynamoDB Provisioned (cold)** | On-Demand DynamoDB or RDS | Hot gameplay stays sub-millisecond with atomic SQLite `BEGIN IMMEDIATE` + version CAS; permanent `/match/:matchId` scoreboards survive room janitor cleanup in DynamoDB Provisioned mode (`10/25` Always Free capacity units). Non-blocking 3s write timeout keeps gameplay resilient if DynamoDB is unreachable. |
| **Voice Chat Topology** | **P2P WebRTC Full Mesh + Public STUN** (env TURN hook) | Server-relayed SFU (LiveKit / mediasoup) | For ≤8-player tabletop rooms, direct DTLS-SRTP P2P mesh keeps media bandwidth completely off the `e2-micro` (0 egress cost, ~280 kbps peak client uplink). `GET /api/voice/config` is guest-authenticated (`Cache-Control: no-store`) so dropping TURN creds into `VOICE_ICE_SERVERS_JSON` needs zero code changes. |
| **Deployment & Host Access** | **GitHub OIDC + AWS SSM Hybrid** | Long-lived IAM keys + public SSH | Eliminates static cloud secrets in GitHub and closes the public SSH attack surface; inbound firewall permits only `80/tcp`, `443/tcp`, and `443/udp`. |

---

## 5. Runtime Layout & Firewall Policy

### Host Runtime Layout (GCP `e2-micro`)

| Path / Service | Purpose |
| :--- | :--- |
| `/opt/meepletable/app` | Extracted slim prebuilt `dist/` tarball from S3 + `deploy/Dockerfile.runtime` + `deploy/.env` (`chmod 600`) |
| `/opt/meepletable/data/meepletable.sqlite` | Persistent disk SQLite database (`WAL` mode) mounted at `/app/data` |
| `/opt/meepletable/backups/` | Rolling local hot SQLite snapshots (`pre-deploy-<sha>.sqlite`, last 10 retained) |
| `meepletable` container | Slim `server-runner` image (Node.js 22 + Fastify 5 + `ws` API/WS + voice signaling only, no static web bundle) on internal port `3001` (`awslogs` → `/meepletable/app`) |
| `caddy` container | Caddy 2 (`caddy:2-alpine`) auto-TLS + edge router (`/api/*` & `/ws` → backend, `/` & PWA metadata → CloudFront OAC, CSP `media-src` incl. `blob: mediastream:`) + JSON stdout (`awslogs` → `/meepletable/caddy`) |

### Inbound Firewall Rules (GCP VPC)

| Port / Protocol | Source | Purpose |
| :--- | :--- | :--- |
| `80/tcp` | `0.0.0.0/0` | HTTP → HTTPS redirect & Let's Encrypt ACME challenge |
| `443/tcp` | `0.0.0.0/0` | HTTPS & secure WebSockets (`wss://`) |
| `443/udp` | `0.0.0.0/0` | HTTP/3 (QUIC) |

> Administration and CI/CD run exclusively through **AWS Systems Manager Hybrid (`aws ssm start-session` / `ssm:SendCommand`)** using the registered managed instance (`mi-*`, `meepletable-ssm-hybrid` role).

---

## 6. Backups, Integrity Verification & Disaster Recovery

- **Pre-Deploy & Daily Hot SQLite Backups:** `/etc/cron.d/meepletable-backup` (daily) and the SSM deploy script run `sqlite3 .backup` safely while SQLite runs in `WAL` mode, upload the snapshot to `s3://meepletable-backups-058264095790/backups/`, and expire remote backups after 14 days.
- **Automated Integrity Verification (`deploy/lambdas/backup-verifier/`):** Every `s3:ObjectCreated:*` event under `backups/*.sqlite` triggers `meepletable-backup-verifier` (Python 3.12), which downloads the snapshot to `/tmp`, runs `PRAGMA integrity_check`, counts rows in `guests` and `rooms`, and logs a structured JSON audit record to `/aws/lambda/meepletable-backup-verifier`.
- **Synthetic Canary & Alerts (`deploy/lambdas/canary/`):** Every 5 minutes, EventBridge invokes `meepletable-canary` (Node.js 22), checking `/api/health` and `/api/metrics`. CloudWatch alarms (`MeepleTable-CanaryDown`, `MeepleTable-HighLatency`) publish to SNS `meepletable-alerts`, routed to a dedicated Gmail plus-address & label so alerts never clutter the primary inbox.
- **Restore Procedure (via SSM Session Manager):**
  ```bash
  cd /opt/meepletable/app
  docker compose -f deploy/docker-compose.aws.yml stop meepletable
  aws s3 cp s3://meepletable-backups-058264095790/backups/<snapshot>.sqlite /opt/meepletable/data/meepletable.sqlite
  rm -f /opt/meepletable/data/meepletable.sqlite-wal /opt/meepletable/data/meepletable.sqlite-shm
  docker compose -f deploy/docker-compose.aws.yml start meepletable
  curl -fsS https://rollnight.duckdns.org/api/health
  ```

---

## 7. Environment Variables & Terraform IaC

| Variable | Default | Description |
| :--- | :--- | :--- |
| `NODE_ENV` | — | Set to `production` in Docker/cloud deployments |
| `PORT` | `3001` | Internal HTTP & WebSocket listen port |
| `DB_PATH` | `./data/meepletable.sqlite` | Path to the persistent SQLite file |
| `PUBLIC_BASE_URL` | — | Canonical HTTPS URL (`https://rollnight.duckdns.org`) |
| `CDN_ORIGIN` | — | Optional CloudFront origin added to CSP `img-src` / `media-src` |
| `VITE_CDN_URL` | — | Build-time Vite prefix rewriting `/art/*` & `/sfx/*` to CloudFront |
| `MATCH_ARCHIVE_TABLE` | — | Optional DynamoDB table name (`meepletable-matches`) for cold archive |
| `AWS_REGION` | `ap-south-1` | AWS region for SDK clients |
| `VOICE_ICE_SERVERS_JSON` | public STUN | Optional JSON array of `RTCIceServer` entries (e.g., TURN relay credentials); served only to authenticated guests with `Cache-Control: no-store` |
| `ADMIN_ACTIVITY_KEY` | — | Optional secret enabling `GET /api/activity` (`x-admin-key` SHA-256 + `timingSafeEqual`; returns stealth `404` when unset/wrong) |
| `ALLOW_WEBHOOKS` | off | Set `1` to enable opt-in HTTPS-only async turn webhooks (SSRF-guarded) |
| `ROOM_CREATE_PASSCODE` | — | Optional shared passcode required to create new rooms |

See [`deploy/infra/README.md`](../deploy/infra/README.md) for the complete Terraform definitions and `terraform import` commands matching the live AWS account resources.

---

## 8. Alternative Hosting Blueprints

| Target | Config File | Notes |
| :--- | :--- | :--- |
| **Local / Self-Hosted Docker** | `docker-compose.yml` | Mount a persistent volume at `/app/data` |
| **Render** | `render.yaml` | Blueprint Docker build; uncomment `disk:` on Starter+ for persistent SQLite |
| **Fly.io** | `fly.toml` | Attach a `meepletable_data` volume (`fly volumes create`) |
| **Railway** | `railway.json` | Builds with `Dockerfile` and wires `/api/health` |
