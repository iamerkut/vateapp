#!/usr/bin/env bash
# Installs or updates the test site on Ubuntu 24.04. Run as root: infra/staging/install.sh <host>
set -euo pipefail
cd "$(dirname "$0")/../.."
host=${1:?Usage: install.sh <host name>}
[[ $host =~ ^[a-z0-9.-]+$ ]] || { echo "Invalid host name: $host" >&2; exit 1; }
[[ $EUID -eq 0 ]] || { echo 'Run as root.' >&2; exit 1; }
umask 077
dc() { docker compose -f compose.yaml -f infra/staging/compose.yaml "$@"; }

if ! docker compose version >/dev/null 2>&1; then
  apt-get update -q
  DEBIAN_FRONTEND=noninteractive apt-get install -yq docker.io docker-compose-v2 docker-buildx ufw
fi
if [[ ! -f .env ]] && ss -Hltn '( sport = :80 or sport = :443 )' | grep -q .; then
  echo 'Port 80 or 443 is already used by another site; nothing was started.' >&2
  exit 1
fi

if [[ ! -f .env ]]; then
  db=$(openssl rand -hex 24)
  sed -e "s|^WEB_ORIGIN=.*|WEB_ORIGIN=https://$host|" \
    -e 's|^COOKIE_SECURE=.*|COOKIE_SECURE=true|' \
    -e "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$db|" \
    -e "s|^DATABASE_URL=.*|DATABASE_URL=postgresql://anrufix:$db@postgres:5432/anrufix|" \
    -e "s|^MFA_ENCRYPTION_KEY=.*|MFA_ENCRYPTION_KEY=$(openssl rand -hex 32)|" \
    .env.example > .env
  echo "SITE_HOST=$host" >> .env
fi

auth=infra/staging/auth
if [[ ! -f $auth/testers.caddy ]]; then
  mkdir -p $auth
  tester=$(openssl rand -hex 6)
  admin=$(openssl rand -hex 12)
  hash() { printf '%s\n' "$1" | docker run --rm -i caddy:2-alpine caddy hash-password; }
  printf 'basic_auth {\n\tvate %s\n}\n' "$(hash "$tester")" > $auth/testers.caddy
  printf 'basic_auth {\n\tyonetici %s\n}\n' "$(hash "$admin")" > $auth/admin.caddy
  printf 'Site: vate / %s\nTest posta kutusu (/posta/): yonetici / %s\n' "$tester" "$admin" \
    > /root/vateapp-sifreler.txt
fi
chmod 644 infra/staging/Caddyfile infra/staging/realip.conf

if command -v ufw >/dev/null; then
  # Never lock out SSH: allow the default port, this session's port and every configured one.
  mkdir -p /run/sshd
  for port in 22 $(awk '{ print $4 }' <<< "${SSH_CONNECTION:-}") \
    $(sshd -T 2>/dev/null | awk '$1 == "port" { print $2 }' || true); do
    ufw allow "$port/tcp" >/dev/null
  done
  ufw allow 80/tcp >/dev/null
  ufw allow 443/tcp >/dev/null
  ufw --force enable >/dev/null
fi

cat > /etc/cron.daily/vateapp-backup <<B
#!/bin/bash
set -euo pipefail
umask 077
mkdir -p /var/backups/vateapp
cd '$PWD'
file=/var/backups/vateapp/\$(date +%F).sql.gz
docker compose exec -T postgres pg_dump -U anrufix anrufix | gzip > "\$file.tmp"
mv "\$file.tmp" "\$file"
find /var/backups/vateapp -name '*.sql.gz' -mtime +14 -delete
B
chmod 700 /etc/cron.daily/vateapp-backup

dc build
dc up -d --wait --wait-timeout 180 postgres redis api worker web caddy
echo "Ready: https://$host (passwords: /root/vateapp-sifreler.txt)"
