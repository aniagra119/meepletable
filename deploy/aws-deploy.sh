#!/usr/bin/env bash
set -euo pipefail

if [[ $# -lt 1 ]]; then
  echo "Usage: $0 <EC2_IP> [SSH_KEY_PATH] [CUSTOM_DOMAIN]" >&2
  exit 1
fi

IP="$1"
SSH_KEY_PATH="${2:-$HOME/.ssh/meepletable-key.pem}"
DOMAIN="${3:-${IP//./-}.sslip.io}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
SHORT_SHA="$(git -C "$REPO_ROOT" rev-parse --short HEAD 2>/dev/null || echo manual)"

echo "Creating pre-deploy backup & rollback snapshot on $IP ($SHORT_SHA)..."
ssh -i "$SSH_KEY_PATH" -o StrictHostKeyChecking=accept-new "ubuntu@$IP" "set -euo pipefail
  mkdir -p /opt/meepletable/app /opt/meepletable/data /opt/meepletable/backups
  if [ -f /opt/meepletable/data/meepletable.sqlite ]; then
    sqlite3 /opt/meepletable/data/meepletable.sqlite \".backup '/opt/meepletable/backups/pre-deploy-${SHORT_SHA}.sqlite'\"
    ls -1t /opt/meepletable/backups/pre-deploy-*.sqlite 2>/dev/null | tail -n +11 | xargs -r rm -f
  fi
  if docker image inspect deploy-meepletable:latest >/dev/null 2>&1; then
    docker tag deploy-meepletable:latest deploy-meepletable:previous
  fi"

echo "Packaging HEAD from $REPO_ROOT and deploying to ubuntu@$IP ($DOMAIN)..."
git -C "$REPO_ROOT" archive --format=tar.gz HEAD | ssh -i "$SSH_KEY_PATH" -o StrictHostKeyChecking=accept-new "ubuntu@$IP" \
  "set -euo pipefail && tar -xzf - -C /opt/meepletable/app && printf 'DOMAIN=%s\nPUBLIC_BASE_URL=https://%s\n' '$DOMAIN' '$DOMAIN' > /opt/meepletable/app/deploy/.env && cd /opt/meepletable/app && docker compose -f deploy/docker-compose.aws.yml up -d --build"

echo "Waiting for https://$DOMAIN/api/health ..."
for i in $(seq 1 30); do
  BODY="$(curl -fsS "https://$DOMAIN/api/health" 2>/dev/null || true)"
  if echo "$BODY" | grep -q '"ok":true' && echo "$BODY" | grep -Eq '"gamesCount":(1[1-9]|[2-9][0-9])'; then
    echo "Live! https://$DOMAIN"
    echo "$BODY"
    ssh -i "$SSH_KEY_PATH" -o StrictHostKeyChecking=accept-new "ubuntu@$IP" "docker image prune -f >/dev/null 2>&1 || true"
    exit 0
  fi
  sleep 2
done

echo "Health check did not pass within 60s; rolling back..." >&2
ssh -i "$SSH_KEY_PATH" -o StrictHostKeyChecking=accept-new "ubuntu@$IP" "set -euo pipefail
  cd /opt/meepletable/app
  docker compose -f deploy/docker-compose.aws.yml logs --tail=50 || true
  if docker image inspect deploy-meepletable:previous >/dev/null 2>&1; then
    docker tag deploy-meepletable:previous deploy-meepletable:latest
    docker compose -f deploy/docker-compose.aws.yml up -d --no-build
  fi" >&2
exit 1
