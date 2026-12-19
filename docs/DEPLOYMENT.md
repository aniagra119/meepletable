# MeepleTable — Production Deployment & CI/CD Guide

This guide documents the live **AWS EC2 + DuckDNS + Caddy 2 (Auto-TLS) + GitHub Actions CI/CD** architecture powering MeepleTable at **[rollnight.duckdns.org](https://rollnight.duckdns.org)**, along with backups, automatic rollback, disaster recovery, and alternative hosting blueprints.

---

## 1. End-to-End Architecture & CI/CD Pipeline

```mermaid
flowchart LR
    DEV["Push / PR to main"] --> VERIFY["GitHub Actions: verify<br/>(build, typecheck, Biome lint, 106 tests)"]
    DEV --> MOBILE["GitHub Actions: mobile-ui<br/>(Playwright 375x812 Chromium)"]
    VERIFY -->|"main push or<br/>workflow_dispatch"| BACKUP["SSH (Strict Host Key)<br/>Hot sqlite3 .backup +<br/>docker tag :previous"]
    MOBILE -->|"main push or<br/>workflow_dispatch"| BACKUP
    BACKUP --> STREAM["Stream HEAD via git archive<br/>to /opt/meepletable/app"]
    STREAM --> COMPOSE["AWS EC2 Docker Compose<br/>(Fastify 5 + WS + EBS SQLite WAL)"]
    COMPOSE --> CADDY["Caddy 2 Auto-TLS (Let's Encrypt)<br/>+ DuckDNS (rollnight.duckdns.org)"]
    CADDY --> HEALTH["Verify GET /api/health<br/>(ok:true, gamesCount:8)"]
    HEALTH -->|"Fail after 60s"| ROLLBACK["Auto-Rollback to :previous<br/>(up -d --no-build)"]
    HEALTH -->|"Pass"| PRUNE["Prune dangling Docker images"]
```

### Runtime Layout on EC2

| Path / Service | Purpose |
| :--- | :--- |
| `/opt/meepletable/app` | Extracted repository source (`git archive HEAD`) and `deploy/.env` |
| `/opt/meepletable/data/meepletable.sqlite` | Persistent EBS-backed SQLite database (`WAL` mode) mounted at `/app/data` |
| `/opt/meepletable/backups/` | Rolling hot SQLite backups (`pre-deploy-<sha>.sqlite`, last 10 retained) |
| `meepletable` container | Node.js 22 + Fastify 5 + `ws` server on internal port `3001` (not publicly exposed) |
| `caddy` container | Caddy 2 (`caddy:2-alpine`) handling HTTP/ACME, HTTPS/HTTP3, compression, security headers, and WebSocket reverse proxying |

---

## 2. AWS EC2 Setup

1. **Launch an Instance:**
   - **AMI:** Ubuntu Server 24.04 LTS (or 22.04 LTS).
   - **Storage:** EBS gp3 root/data volume (persistent across container rebuilds and restarts).
   - **Elastic IP (recommended):** Attach an Elastic IP so restarts do not change the instance's public IPv4 address.
2. **Security Group Inbound Rules:**

| Port / Protocol | Source | Purpose |
| :--- | :--- | :--- |
| `22/tcp` | Restricted IP / GitHub Actions runner | SSH deployment and administration |
| `80/tcp` | `0.0.0.0/0` | HTTP redirect & Let's Encrypt ACME challenge |
| `443/tcp` | `0.0.0.0/0` | HTTPS & secure WebSockets (`wss://`) |
| `443/udp` | `0.0.0.0/0` | HTTP/3 (QUIC) |

   Port `3001` stays internal to the Docker Compose bridge network (`expose: ["3001"]`).
3. **Prepare the Host:**
   Install Docker Engine, the Docker Compose plugin, and `sqlite3`, then create the host directories:
   ```bash
   sudo mkdir -p /opt/meepletable/app /opt/meepletable/data /opt/meepletable/backups
   sudo chown -R "$USER:$USER" /opt/meepletable
   ```

---

## 3. DuckDNS Setup

The live production instance runs at **[https://rollnight.duckdns.org](https://rollnight.duckdns.org)**.

1. Sign in at [duckdns.org](https://www.duckdns.org/) and register your subdomain (for example `rollnight`).
2. Point the subdomain's IPv4 record to your EC2 instance's public IP.
3. *(Optional, dynamic IP)* Store a DuckDNS update cron **strictly on EC2** (never commit your DuckDNS token to Git):
   ```bash
   */5 * * * * curl -fsS "https://www.duckdns.org/update?domains=<SUBDOMAIN>&token=<DUCKDNS_TOKEN>&ip=" >/dev/null 2>&1
   ```

---

## 4. Caddy 2 Reverse Proxy & Automatic HTTPS (`deploy/Caddyfile`)

Caddy provisions and renews Let's Encrypt TLS certificates automatically using `{$DOMAIN}` passed from `deploy/.env`, enables `gzip` / `zstd` compression, sets baseline security headers, and proxies both REST and WebSocket (`/ws`) traffic transparently to `meepletable:3001`:

```caddyfile
{$DOMAIN} {
	encode gzip zstd
	header {
		X-Content-Type-Options "nosniff"
		Referrer-Policy "strict-origin-when-cross-origin"
		X-Frame-Options "SAMEORIGIN"
	}
	reverse_proxy meepletable:3001
}
```

Certificates and Caddy state persist in named Docker volumes (`caddy_data`, `caddy_config`) declared in [`deploy/docker-compose.aws.yml`](../deploy/docker-compose.aws.yml).

---

## 5. GitHub Actions CI/CD (`.github/workflows/ci.yml`)

Every pull request and push to `main` runs two parallel jobs:
- **`verify`:**
  - `pnpm install --frozen-lockfile`
  - `pnpm build`
  - `pnpm typecheck`
  - `pnpm lint` (Biome)
  - `pnpm test` (**106** Vitest tests: `4` engine + `79` games/bot AI + `23` server/WS E2E)
- **`mobile-ui`:**
  - `pnpm install --frozen-lockfile`, `pnpm build`, `pnpm exec playwright install --with-deps chromium`, and `pnpm test:mobile` (`375×812` mobile Chromium smoke & 3D card containment checks)

On pushes to `main` and manual `workflow_dispatch` triggers, once **both** `verify` and `mobile-ui` pass, the `deploy` job runs serialized under `concurrency.group: deploy-production` (`cancel-in-progress: false`) against the `production` GitHub Environment. On `SIGTERM`, the container broadcasts `server_restarting` over WebSockets and runs `PRAGMA wal_checkpoint(PASSIVE)` before exit; idempotent `ALTER TABLE` schema migrations upgrade existing EBS SQLite databases automatically on boot. Runtime telemetry is available at `GET /api/metrics`.

### Required Repository Secrets & Variables

| Kind | Name | Value / Description |
| :--- | :--- | :--- |
| **Secret** | `EC2_HOST` | EC2 public IP or hostname |
| **Secret** | `EC2_USER` | SSH username (e.g. `ubuntu`) |
| **Secret** | `EC2_SSH_KEY` | Private SSH key authorized on the EC2 host |
| **Secret** | `EC2_HOST_KEY` | Pinned `ssh-keyscan` host key for `StrictHostKeyChecking=yes` |
| **Secret** | `DEPLOY_DOMAIN` | Public domain routed via DuckDNS (e.g. `rollnight.duckdns.org`) |
| **Variable** | `DEPLOY_URL` | Full HTTPS URL displayed on the GitHub `production` environment (`https://rollnight.duckdns.org`) |

### Manual First-Time / Fallback Deploy

You can also deploy directly from your workstation without GitHub Actions using [`deploy/aws-deploy.sh`](../deploy/aws-deploy.sh):

```bash
./deploy/aws-deploy.sh <EC2_PUBLIC_IP> ~/.ssh/meepletable-key.pem rollnight.duckdns.org
```

If no domain is supplied, `aws-deploy.sh` falls back to `<EC2-IP>.sslip.io` for instant HTTPS testing.

---

## 6. Backups, Auto-Rollback & Disaster Recovery

- **Pre-Deploy Hot SQLite Snapshot:** Before extracting new code, both CI/CD and `aws-deploy.sh` run `sqlite3 /opt/meepletable/data/meepletable.sqlite ".backup '/opt/meepletable/backups/pre-deploy-<sha>.sqlite'"` (safe while SQLite is in `WAL` mode) and retain the 10 most recent snapshots.
- **Automatic Image Rollback:** Before rebuilding, the current image is tagged `deploy-meepletable:previous`. After `docker compose up -d --build`, the pipeline polls `GET https://<DOMAIN>/api/health` for up to 60 seconds checking for `"ok":true` and `"gamesCount":8`. If health verification fails, it prints recent logs, re-tags `:previous` back to `:latest`, restarts with `up -d --no-build`, and fails the workflow run.
- **Scheduled Maintenance Crons on EC2:**
  - `/etc/cron.d/meepletable-backup`: daily hot SQLite backup.
  - `/etc/cron.d/meepletable-docker-prune`: weekly dangling Docker image cleanup.
- **Manual Restore Procedure:**
  ```bash
  cd /opt/meepletable/app
  docker compose -f deploy/docker-compose.aws.yml stop meepletable
  cp /opt/meepletable/backups/pre-deploy-<sha>.sqlite /opt/meepletable/data/meepletable.sqlite
  rm -f /opt/meepletable/data/meepletable.sqlite-wal /opt/meepletable/data/meepletable.sqlite-shm
  docker compose -f deploy/docker-compose.aws.yml start meepletable
  curl -fsS https://rollnight.duckdns.org/api/health
  ```

---

## 7. Environment Variables

| Variable | Default | Description |
| :--- | :--- | :--- |
| `NODE_ENV` | — | Set to `production` in Docker/cloud deployments |
| `PORT` | `3001` | HTTP & WebSocket listen port |
| `DB_PATH` | `./data/meepletable.sqlite` | Path to the persistent SQLite file |
| `PUBLIC_BASE_URL` | — | Optional canonical HTTPS URL for invite and webhook links |
| `ALLOW_WEBHOOKS` | off | Set `1` to enable opt-in HTTPS-only async turn webhooks (SSRF-guarded) |
| `ROOM_CREATE_PASSCODE` | — | Optional shared passcode required to create new rooms |

---

## 8. Alternative Hosting Blueprints

| Target | Config File | Notes |
| :--- | :--- | :--- |
| **Local / Self-Hosted Docker** | `docker-compose.yml` | Mount a persistent volume at `/app/data` |
| **Render** | `render.yaml` | Blueprint Docker build; uncomment `disk:` on Starter+ for persistent SQLite |
| **Fly.io** | `fly.toml` | Attach a `meepletable_data` volume (`fly volumes create`) |
| **Railway** | `railway.json` | Builds with `Dockerfile` and wires `/api/health` |
