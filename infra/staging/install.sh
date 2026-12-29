#!/usr/bin/env bash
# Installs or updates the test site next to other nginx sites. Needs Docker, nginx and an existing
# Let's Encrypt certificate for the host. Run as root: infra/staging/install.sh <host>
set -euo pipefail
cd "$(dirname "$0")/../.."
host=${1:?Usage: install.sh <host name>}
[[ $host =~ ^[a-z0-9.-]+$ ]] || { echo "Invalid host name: $host" >&2; exit 1; }
[[ $EUID -eq 0 ]] || { echo 'Run as root.' >&2; exit 1; }
[[ -f /etc/letsencrypt/live/$host/fullchain.pem ]] || { echo "No certificate for $host" >&2; exit 1; }
umask 077

if [[ ! -f .env ]]; then
  db=$(openssl rand -hex 24)
  sed -e "s|^WEB_ORIGIN=.*|WEB_ORIGIN=https://$host|" \
    -e 's|^COOKIE_SECURE=.*|COOKIE_SECURE=true|' \
    -e "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$db|" \
    -e "s|^DATABASE_URL=.*|DATABASE_URL=postgresql://anrufix:$db@postgres:5432/anrufix|" \
    -e "s|^MFA_ENCRYPTION_KEY=.*|MFA_ENCRYPTION_KEY=$(openssl rand -hex 32)|" \
    .env.example > .env
  # Plain "docker compose" in this folder now always means the test site.
  echo 'COMPOSE_FILE=compose.yaml:infra/staging/compose.yaml' >> .env
fi

if [[ ! -f /etc/nginx/vateapp-admin.htpasswd ]]; then
  admin=$(openssl rand -hex 12)
  echo "yonetici:$(openssl passwd -apr1 "$admin")" > /etc/nginx/vateapp-admin.htpasswd
  chown root:www-data /etc/nginx/vateapp-*.htpasswd
  chmod 640 /etc/nginx/vateapp-*.htpasswd
  printf 'Test posta kutusu (/posta/): yonetici / %s\n' "$admin" \
    > /root/vateapp-sifreler.txt
fi
chmod 644 infra/staging/realip.conf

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

# One image at a time keeps the other sites responsive.
for service in migrate api worker web; do docker compose build -q "$service"; done

# Browser notifications need a key pair of their own; it is created once and stays on this server.
if ! grep -q '^VAPID_PUBLIC_KEY=.' .env; then
  read -r public private < <(docker compose run --rm --no-deps -T api node --input-type=module -e \
    "import w from 'web-push'; const k = w.generateVAPIDKeys(); console.log(k.publicKey, k.privateKey)")
  [[ -n $public && -n $private ]] || { echo 'Could not create notification keys.' >&2; exit 1; }
  sed -i -e "s|^VAPID_SUBJECT=.*|VAPID_SUBJECT=https://$host|" \
    -e "s|^VAPID_PUBLIC_KEY=.*|VAPID_PUBLIC_KEY=$public|" \
    -e "s|^VAPID_PRIVATE_KEY=.*|VAPID_PRIVATE_KEY=$private|" .env
fi
docker compose up -d --wait --wait-timeout 180 postgres redis mailpit api worker web

# Replace only this host's nginx site, and put the old one back if nginx rejects the new one.
site=/etc/nginx/sites-available/$host
[[ -e /etc/nginx/sites-enabled/$host ]] && site=$(readlink -f "/etc/nginx/sites-enabled/$host")
[[ -f $site && ! -f /root/$host.nginx.old ]] && cp -p "$site" "/root/$host.nginx.old"
previous=$(mktemp)
[[ -f $site ]] && cp "$site" "$previous"
sed "s/__HOST__/$host/g" infra/staging/site.conf > "$site"
chmod 644 "$site"
[[ -e /etc/nginx/sites-enabled/$host ]] || ln -s "$site" "/etc/nginx/sites-enabled/$host"
if ! nginx -t; then
  cp "$previous" "$site"
  echo 'nginx rejected the new site; the old one was restored.' >&2
  exit 1
fi
rm -f "$previous"
systemctl reload nginx
echo "Ready: https://$host (mailbox password: /root/vateapp-sifreler.txt)"
