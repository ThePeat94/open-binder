#!/usr/bin/env bash
# Runs on the server as root, started by server.sh. Everything it creates is in these places:
#   /opt/deck-tracker                       the app and its own copy of Node
#   /var/lib/deck-tracker                   database and access key
#   /etc/systemd/system/deck-tracker.service
#   /etc/nginx/conf.d/deck-tracker.conf
set -euo pipefail

BASE=/opt/deck-tracker
DATA=/var/lib/deck-tracker
SERVICE=deck-tracker
UNIT=/etc/systemd/system/deck-tracker.service
SITE=/etc/nginx/conf.d/deck-tracker.conf
PORT=4600
NODE_VERSION=24.24.0
NODE=$BASE/node/bin/node

here=$(cd "$(dirname "$0")" && pwd)
upload=$(dirname "$here")

fail() {
  echo "$*" >&2
  exit 1
}

check_nginx() { nginx -t 2> "$upload/nginx.log" || fail "$1"$'\n'"$(cat "$upload/nginx.log")"; }

setup() {
  local domain=$1 version=$2
  command -v nginx > /dev/null || fail "nginx fehlt auf dem Server."
  check_nginx "nginx hat schon jetzt einen Fehler. Behebe ihn zuerst, geändert wurde nichts:"
  if [ ! -f "$SITE" ] && serves "$domain"; then
    fail "nginx hat schon eine Seite für $domain. Nimm eine andere Domain."
  fi
  if [ ! -f "$UNIT" ] && [ -n "$(ss -tlnH "sport = :$PORT")" ]; then
    fail "Port $PORT ist auf dem Server schon belegt."
  fi
  getent ahosts "$domain" > /dev/null || fail "Die Domain $domain gibt es noch nicht. Leg beim Anbieter einen A-Eintrag auf die Adresse dieses Servers an."

  install_node
  id "$SERVICE" > /dev/null 2>&1 || useradd --system --home-dir "$DATA" --shell /usr/sbin/nologin "$SERVICE"
  install -d -m 700 -o "$SERVICE" -g "$SERVICE" "$DATA"
  install -m 644 "$here/deck-tracker.service" "$UNIT"
  systemctl daemon-reload
  systemctl enable --quiet "$SERVICE"
  update "$version"
  publish "$domain"
  link
}

serves() {
  nginx -T 2> /dev/null | awk -v domain="$1" '
    $1 == "server_name" { for (i = 2; i <= NF; i++) { sub(/;$/, "", $i); if ($i == domain) found = 1 } }
    END { exit !found }'
}

install_node() {
  [ "$("$NODE" --version 2> /dev/null)" = "v$NODE_VERSION" ] && return
  local arch name url
  case $(uname -m) in
    x86_64) arch=x64 ;;
    aarch64) arch=arm64 ;;
    *) fail "Für $(uname -m) gibt es kein fertiges Node." ;;
  esac
  name=node-v$NODE_VERSION-linux-$arch
  url=https://nodejs.org/dist/v$NODE_VERSION
  echo "Node $NODE_VERSION wird geladen, nur für diese App …"
  curl -fsSL "$url/$name.tar.gz" -o "$upload/$name.tar.gz"
  curl -fsSL "$url/SHASUMS256.txt" -o "$upload/SHASUMS256.txt"
  (cd "$upload" && grep " $name.tar.gz\$" SHASUMS256.txt | sha256sum --check --quiet)
  tar xzf "$upload/$name.tar.gz" -C "$upload" --no-same-owner
  install -d -m 755 "$BASE"
  rm -rf "$BASE/node"
  mv "$upload/$name" "$BASE/node"
}

update() {
  local version=$1 previous release
  [ -x "$NODE" ] || fail "Der Server ist noch nicht eingerichtet."
  echo "Pakete werden installiert …"
  # Not as root, because these packages come from the internet.
  (cd "$upload" && sudo -H -u "${SUDO_USER:-root}" env PATH="$BASE/node/bin:$PATH" \
    npm ci --omit=dev --ignore-scripts --no-audit --no-fund --loglevel=error)
  release=$BASE/releases/$(date +%Y%m%d-%H%M%S)-$version
  install -d -m 755 "$BASE/releases" "$release"
  cp -R "$upload"/{dist,server,shared,node_modules,package.json} "$release"
  chown -R root:root "$release"
  chmod -R u=rwX,go=rX "$release"

  previous=$(readlink "$BASE/app" || true)
  ln -sfn "$release" "$BASE/app"
  systemctl restart "$SERVICE"
  if ! is_healthy; then
    journalctl -u "$SERVICE" -n 30 --no-pager >&2 || true
    if [ -n "$previous" ]; then
      ln -sfn "$previous" "$BASE/app"
      systemctl restart "$SERVICE"
      rm -rf "$release"
      is_healthy && fail "Version $version startet nicht (Meldungen oben). Es läuft wieder die vorige."
    fi
    fail "Die App startet nicht (Meldungen oben)."
  fi
  find "$BASE/releases" -mindepth 1 -maxdepth 1 ! -path "$release" ! -path "${previous:-$release}" -exec rm -rf {} +
  echo "Version $version läuft."
}

is_healthy() {
  for _ in {1..30}; do
    curl -fso /dev/null "http://127.0.0.1:$PORT/manifest.webmanifest" && return
    sleep 1
  done
  return 1
}

publish() {
  local domain=$1 certificate=/etc/letsencrypt/live/$1/fullchain.pem
  if [ ! -f "$certificate" ]; then
    command -v certbot > /dev/null || { apt-get update -q && apt-get install -yq certbot; }
    install -d -m 755 "$BASE/acme"
    write_site "$domain" "$here/nginx-http.conf"
    certbot certonly --register-unsafely-without-email --webroot -w "$BASE/acme" -d "$domain" \
      --deploy-hook "systemctl reload nginx"
  fi
  write_site "$domain" "$here/nginx-http.conf" "$here/nginx-https.conf"
}

# The other sites on this server must keep running, so nginx only reloads after it has accepted the change.
write_site() {
  local domain=$1 backup=$upload/previous-site.conf
  shift
  rm -f "$backup"
  [ ! -f "$SITE" ] || cp "$SITE" "$backup"
  sed "s/__DOMAIN__/$domain/g" "$@" > "$SITE"
  if ! nginx -t 2> "$upload/nginx.log"; then
    if [ -f "$backup" ]; then cp "$backup" "$SITE"; else rm "$SITE"; fi
    fail "nginx lehnt die Einstellungen ab. Sie sind wieder entfernt, deine anderen Seiten laufen weiter:"$'\n'"$(cat "$upload/nginx.log")"
  fi
  serves "$domain" || { rm "$SITE"; fail "nginx liest den Ordner $(dirname "$SITE") nicht."; }
  systemctl reload nginx
}

count_cards() {
  "$NODE" --input-type=module -e "
    import { DatabaseSync } from 'node:sqlite'
    const db = new DatabaseSync(process.argv[1], { readOnly: true })
    const { quick_check } = db.prepare('PRAGMA quick_check').get()
    if (quick_check !== 'ok') throw new Error(quick_check)
    console.log(db.prepare('SELECT coalesce(sum(quantity), 0) AS n FROM entries').get().n)
  " "$1"
}

upload() {
  local next=$DATA/cards.db.next current=$DATA/cards.db new old answer
  [ -L "$BASE/app" ] || fail "Der Server ist noch nicht eingerichtet."
  gunzip -c "$upload/cards.db.gz" > "$next"
  rm "$upload/cards.db.gz"
  new=$(count_cards "$next") || { rm "$next"; fail "Die Datei ist beschädigt. Auf dem Server ist nichts geändert."; }
  old=$([ ! -f "$current" ] || count_cards "$current" || echo "unbekannt viele")
  if [ "${old:-0}" != 0 ]; then
    echo "Auf dem Server liegen schon $old Karten. Sie werden durch die $new Karten aus deiner Datei ersetzt."
    read -rp "Ersetzen? (ja/nein) " answer
    [ "$answer" = ja ] || { rm "$next"; fail "Abgebrochen. Auf dem Server ist nichts geändert."; }
  fi
  chown "$SERVICE:$SERVICE" "$next"
  chmod 600 "$next"
  systemctl stop "$SERVICE"
  # An unfinished change belongs to the old file and would damage the new one.
  rm -f "$DATA"/previous.db*
  [ ! -f "$current" ] || mv "$current" "$DATA/previous.db"
  [ ! -f "$current-journal" ] || mv "$current-journal" "$DATA/previous.db-journal"
  mv "$next" "$current"
  systemctl start "$SERVICE"
  is_healthy || fail "Die App startet mit dieser Sammlung nicht: journalctl -u $SERVICE"
  echo "$new Karten sind auf dem Server."
}

backup() {
  local copy=$DATA/backup.db
  rm -f "$copy"
  sudo -u "$SERVICE" "$NODE" "$BASE/app/server/copyDb.ts" "$DATA/cards.db" "$copy"
  gzip -1 -c "$copy" > "$upload/backup.db.gz"
  rm "$copy"
  chown "${SUDO_USER:-root}" "$upload/backup.db.gz"
}

link() {
  local domain key
  domain=$(sed -n 's/^ *server_name \(.*\);$/\1/p' "$SITE" | head -1)
  key=$(cat "$DATA/access-key.txt")
  (cd "$BASE/app" && "$NODE" --input-type=module -e "
    import QRCode from 'qrcode'
    console.log(await QRCode.toString(process.argv[1], { type: 'terminal', small: true }))
  " "https://$domain/?key=$key")
  echo "https://$domain/?key=$key"
  echo "Wer diesen Link hat, kann deine Sammlung sehen und ändern."
}

command=$1
shift
"$command" "$@"
