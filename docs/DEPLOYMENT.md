# MeepleTable — Production Deployment, AWS Architecture & CI/CD Guide

This guide documents the live **\$0/month AWS Free-Tier platform architecture** powering MeepleTable at **[rollnight.duckdns.org](https://rollnight.duckdns.org)** (`ap-south-1`): **CloudFront + S3 (OAC)** static asset CDN, **EC2 + DuckDNS + Caddy 2 (Auto-TLS)** compute/edge, **SQLite WAL (hot) + DynamoDB Provisioned (cold)** dual-tier storage, **S3 + event-driven Lambda SQLite integrity verification**, **CloudWatch Logs / Alarms / EventBridge synthetic canary / SNS**, and **Zero-SSH GitHub Actions OIDC + SSM** delivery — all codified in Terraform under [`deploy/infra/`](../deploy/infra/).

---

## 1. End-to-End AWS Architecture

```mermaid
flowchart TB
    USER["Player Browser / Mobile PWA"] -->|"HTTPS /art/* & /sfx/*"| CF["CloudFront CDN (OAC SigV4)<br/>d3oz0x0nryfxe9.cloudfront.net"]
    CF --> S3A["S3 Private Assets Bucket<br/>(immutable 1y cache)"]
    USER -->|"HTTPS & WSS /api/* /ws"| CADDY["EC2 + Caddy 2 Auto-TLS<br/>rollnight.duckdns.org (80/443 only)"]
    CADDY --> APP["Fastify 5 + WebSocket Container<br/>(Node.js 22, non-root)"]
    APP -->|"Hot live state (WAL + CAS)"| SQLITE["EBS SQLite Database<br/>/opt/meepletable/data/meepletable.sqlite"]
    APP -.->|"Cold GAME_OVER archive (3s timeout)"| DDB["DynamoDB meepletable-matches<br/>(Provisioned 5R/5W + GSI by-game 5R/5W)"]
    APP -->|"awslogs (non-blocking, 7d TTL)"| CWL["CloudWatch Logs<br/>/meepletable/app & /meepletable/caddy"]
    CADDY -->|"awslogs JSON (non-blocking, 7d TTL)"| CWL
    EC2CRON["Daily cron sqlite3 .backup"] --> S3B["S3 Private Backups Bucket<br/>(14d backups / 3d releases lifecycle)"]
    S3B -->|"s3:ObjectCreated:*"| LBV["Lambda backup-verifier (Py 3.12)<br/>PRAGMA integrity_check"]
    EB["EventBridge rate(5m)"] --> LCAN["Lambda canary (Node 22)<br/>/api/health + /api/metrics"]
    LCAN -->|"HTTPS probe"| CADDY
    LCAN --> CWA["CloudWatch Alarms (3)<br/>CanaryDown · HighLatency · EC2Status"]
    CWA --> SNS["SNS meepletable-alerts<br/>(Dedicated Gmail alias + label)"]
    GHA["GitHub Actions (main push)"] -->|"OIDC AssumeRoleWithWebIdentity"| S3A
    GHA -->|"Release tarball"| S3B
    GHA -->|"SSM SendCommand (No SSH port 22)"| APP
```

---

## 2. Zero-SSH CI/CD Pipeline (GitHub Actions OIDC + SSM)

Every pull request and push to `main` runs two parallel quality gates:
- **`verify`:** `pnpm install --frozen-lockfile`, `pnpm build`, `pnpm typecheck`, `pnpm lint` (Biome), and `pnpm test` (Vitest engine, game contracts, bot AI, match archive, and server/WS E2E suite).
- **`mobile-ui`:** Playwright `375×812` Chromium smoke & 3D card containment checks (`pnpm test:mobile`).

On pushes to `main` (or manual `workflow_dispatch`), once **both** gates pass, the `deploy` job runs under `concurrency.group: deploy-production` (`cancel-in-progress: false`) against the `production` GitHub Environment:

1. **GitHub OIDC Auth:** Calls `aws-actions/configure-aws-credentials@v4` to assume `meepletable-github-deploy` via `sts:AssumeRoleWithWebIdentity` — **zero long-lived AWS access keys and zero SSH keys stored in GitHub**.
2. **CDN Asset Sync:** Reads `cdn_url`, `assets_bucket`, and `backup_bucket` from SSM Parameter Store (`/meepletable/*`), syncs `apps/web/public/art` and `apps/web/public/sfx` to S3 with `Cache-Control: public, max-age=31536000, immutable`, and passes `VITE_CDN_URL` into the Docker build.
3. **Artifact Handoff & SSM Deploy:** Packages `git archive HEAD` to `s3://<backup_bucket>/releases/meepletable-<sha>.tar.gz` (auto-expired after 3 days) and executes `AWS-RunShellScript` via **AWS Systems Manager (`ssm:SendCommand`)** on EC2.
4. **Hot Backup, Rebuild & Auto-Rollback:** EC2 takes a hot `sqlite3 .backup`, uploads it to S3 (automatically triggering `meepletable-backup-verifier`!), tags the running image `:previous`, rebuilds Docker Compose with `awslogs` shipping enabled, and polls `GET https://rollnight.duckdns.org/api/health` for 60 seconds. Any failure rolls back to `:previous` (`up -d --no-build`) and fails the workflow.
5. **Post-Deploy Verification:** Invalidates CloudFront `/art/*` cache only when needed (immutable filenames keep cache hits high). On `SIGTERM`, the container broadcasts `server_restarting` over WebSockets and executes `PRAGMA wal_checkpoint(PASSIVE)` before shutdown.

---

## 3. AWS Free-Tier Cost Breakdown

| Service | Configuration | Free-Tier Allowance | Monthly Cost |
| :--- | :--- | :--- | :---: |
| **EC2 + EBS** | Single Ubuntu node + EBS gp3 SQLite volume | 12-mo free tier (or low baseline thereafter) | **\$0** (Free Tier) |
| **CloudFront + S3 (OAC)** | Global CDN for `/art/*` & `/sfx/*`, SigV4 private origin | **Always Free:** 1 TB egress + 10M req/mo | **\$0** |
| **S3 Backups & Releases** | Lifecycle: `backups/` 14d, `releases/` 3d | **Always Free** / negligible (<50 MB total) | **\$0** |
| **DynamoDB (`meepletable-matches`)** | **Provisioned Mode** (`5 RCU / 5 WCU` table + `5 RCU / 5 WCU` GSI `by-game`) | **Always Free:** 25 RCU / 25 WCU, 25 GB | **\$0** |
| **Lambda × 2** | `canary` (Node 22, 128 MB, 5m) + `backup-verifier` (Py 3.12, 256 MB, S3 event) | **Always Free:** 1M req + 400k GB-sec/mo | **\$0** |
| **EventBridge + CloudWatch Alarms** | 1 scheduled rule (`rate(5m)`) + 3 alarms | **Always Free:** 10 alarms, 5 GB logs/mo | **\$0** |
| **CloudWatch Logs** | 4 log groups, **strictly 7-day retention** | **Always Free:** 5 GB ingestion + storage | **\$0** |
| **SNS (`meepletable-alerts`)** | Email alerts routed to dedicated Gmail alias/label | **Always Free:** 1,000 email notifications/mo | **\$0** |
| **IAM OIDC + SSM Agent + Params** | Zero-SSH deploy + `/meepletable/*` Standard params | **Always Free:** Standard tier params & Run Command | **\$0** |

---

## 4. Architectural Decision Records (ADRs)

| Decision | Choice | Rejected Alternative | Rationale |
| :--- | :--- | :--- | :--- |
| **Repo Topology** | **Keep monorepo** (`apps/web`, `apps/server`, `packages/engine`) | Split into frontend + backend repos | Shared TypeScript wire types (`RoomDetail`, `ServerMessage`, `ArchivedMatch`) catch drift at compile time; delivery is decoupled at the **infra layer** (S3/CloudFront for assets, EC2/SSM for compute). |
| **Frontend Asset Delivery** | **CloudFront + private S3 (OAC)** | AWS Amplify Hosting | CloudFront is **Always Free forever** (1 TB/mo egress) with zero vendor lock-in and SigV4 private origin protection; Amplify's free build/bandwidth tier expires after 12 months. |
| **Match Persistence** | **SQLite WAL (hot) + DynamoDB Provisioned (cold)** | On-Demand DynamoDB or RDS | Hot gameplay stays sub-millisecond with atomic SQLite `BEGIN IMMEDIATE` + version CAS; permanent `/match/:matchId` scoreboards survive room janitor cleanup in DynamoDB Provisioned mode (`10/25` Always Free capacity units). Non-blocking 3s write timeout keeps gameplay resilient if DynamoDB is unreachable. |
| **Deployment & Host Access** | **GitHub OIDC + SSM (`22/tcp` revoked)** | Long-lived IAM keys + public SSH | Eliminates static cloud secrets in GitHub and closes the SSH attack surface completely (`sg-09939135715e232d6` allows only `80/tcp`, `443/tcp`, `443/udp`). |

---

## 5. Runtime Layout & Security Group

### EC2 Runtime Layout

| Path / Service | Purpose |
| :--- | :--- |
| `/opt/meepletable/app` | Extracted release tarball from S3 + `deploy/.env` |
| `/opt/meepletable/data/meepletable.sqlite` | Persistent EBS SQLite database (`WAL` mode) mounted at `/app/data` |
| `/opt/meepletable/backups/` | Rolling local hot SQLite snapshots (`pre-deploy-<sha>.sqlite`, last 10 retained) |
| `meepletable` container | Node.js 22 + Fastify 5 + `ws` on internal port `3001` (`awslogs` → `/meepletable/app`) |
| `caddy` container | Caddy 2 (`caddy:2-alpine`) auto-TLS + JSON stdout (`awslogs` → `/meepletable/caddy`) |

### Security Group Inbound Rules (`sg-09939135715e232d6`)

| Port / Protocol | Source | Purpose |
| :--- | :--- | :--- |
| `80/tcp` | `0.0.0.0/0` | HTTP → HTTPS redirect & Let's Encrypt ACME challenge |
| `443/tcp` | `0.0.0.0/0` | HTTPS & secure WebSockets (`wss://`) |
| `443/udp` | `0.0.0.0/0` | HTTP/3 (QUIC) |

> **Port `22/tcp` (SSH) is closed.** Administration and CI/CD run exclusively through **AWS Systems Manager (`aws ssm start-session` / `ssm:SendCommand`)** over the EC2 IAM instance profile (`meepletable-ec2-profile`).

---

## 6. Backups, Integrity Verification & Disaster Recovery

- **Pre-Deploy & Daily Hot SQLite Backups:** `/etc/cron.d/meepletable-backup` (daily) and the SSM deploy script run `sqlite3 .backup` safely while SQLite runs in `WAL` mode, upload the snapshot to `s3://meepletable-backups-058264095790/backups/`, and expire remote backups after 14 days.
- **Automated Integrity Verification (`deploy/lambdas/backup-verifier/`):** Every `s3:ObjectCreated:*` event under `backups/*.sqlite` triggers `meepletable-backup-verifier` (Python 3.12), which downloads the snapshot to `/tmp`, runs `PRAGMA integrity_check`, counts rows in `guests` and `rooms`, and logs a structured JSON audit record to `/aws/lambda/meepletable-backup-verifier`.
- **Synthetic Canary & Alerts (`deploy/lambdas/canary/`):** Every 5 minutes, EventBridge invokes `meepletable-canary` (Node.js 22), checking `/api/health` and `/api/metrics`. Three CloudWatch alarms (`MeepleTable-CanaryDown`, `MeepleTable-HighLatency`, `MeepleTable-EC2StatusFailed`) publish to SNS `meepletable-alerts`, routed to a dedicated Gmail plus-address & label so alerts never clutter the primary inbox.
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
| `ALLOW_WEBHOOKS` | off | Set `1` to enable opt-in HTTPS-only async turn webhooks (SSRF-guarded) |
| `ROOM_CREATE_PASSCODE` | — | Optional shared passcode required to create new rooms |

See [`deploy/infra/README.md`](../deploy/infra/README.md) for the complete Terraform definitions and `terraform import` commands matching the live account resources.

---

## 8. Alternative Hosting Blueprints

| Target | Config File | Notes |
| :--- | :--- | :--- |
| **Local / Self-Hosted Docker** | `docker-compose.yml` | Mount a persistent volume at `/app/data` |
| **Render** | `render.yaml` | Blueprint Docker build; uncomment `disk:` on Starter+ for persistent SQLite |
| **Fly.io** | `fly.toml` | Attach a `meepletable_data` volume (`fly volumes create`) |
| **Railway** | `railway.json` | Builds with `Dockerfile` and wires `/api/health` |
