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

echo "Packaging HEAD from $REPO_ROOT and deploying to ubuntu@$IP ($DOMAIN)..."

git -C "$REPO_ROOT" archive --format=tar.gz HEAD | ssh -i "$SSH_KEY_PATH" -o StrictHostKeyChecking=accept-new "ubuntu@$IP" \
  "set -euo pipefail && mkdir -p /opt/meepletable/app /opt/meepletable/data /opt/meepletable/backups && tar -xzf - -C /opt/meepletable/app && printf 'DOMAIN=%s\nPUBLIC_BASE_URL=https://%s\n' '$DOMAIN' '$DOMAIN' > /opt/meepletable/app/deploy/.env && cd /opt/meepletable/app && docker compose -f deploy/docker-compose.aws.yml up -d --build"

echo "Waiting for https://$DOMAIN/api/health ..."
for i in $(seq 1 30); do
  if curl -fsS "https://$DOMAIN/api/health" >/dev/null 2>&1; then
    echo "Live! https://$DOMAIN"
    curl -fsS "https://$DOMAIN/api/health"
    echo
    exit 0
  fi
  sleep 2
done

echo "Health check did not pass within 60s. Check remote logs with:" >&2
echo "  ssh -i \"$SSH_KEY_PATH\" ubuntu@$IP \"cd /opt/meepletable/app && docker compose -f deploy/docker-compose.aws.yml logs --tail=50\"" >&2
exit 1
