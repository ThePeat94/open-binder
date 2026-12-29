#!/usr/bin/env bash
# Runs on the server as root, started by server.sh. Everything it creates is in these places:
#   /opt/deck-tracker                       the program and the interface, each with the version before
#   /var/lib/deck-tracker                   access key and backups
#   /etc/systemd/system/deck-tracker*       the program and the backup every night
#   /etc/nginx/conf.d/deck-tracker.conf
#   PostgreSQL                              the database and the user deck-tracker
set -euo pipefail

BASE=/opt/deck-tracker
DATA=/var/lib/deck-tracker
SERVICE=deck-tracker
UNITS=/etc/systemd/system
UNIT=$UNITS/deck-tracker.service
SITE=/etc/nginx/conf.d/deck-tracker.conf
PORT=4600
MIN_POSTGRES=15

here=$(cd "$(dirname "$0")" && pwd)
upload=$(dirname "$here")
# SSH brings the language of the other computer along, which this server may not know.
export LC_ALL=C.UTF-8
# The other users must be able to read the current folder.
cd /

db_port='' release='' previous='' saved='' schema='' is_replacing='' is_site_new=''

fail() {
  echo "$*" >&2
  exit 1
}

check_nginx() { nginx -t 2> "$upload/nginx.log" || fail "$1"$'\n'"$(cat "$upload/nginx.log")"; }

setup() {
  local domain=$1 version=$2
  command -v nginx > /dev/null || fail "nginx is missing on the server."
  check_nginx "nginx already has an error. Fix it first, nothing was changed:"
  if [ ! -f "$SITE" ] && serves "$domain"; then
    fail "nginx already has a site for $domain. Use another domain."
  fi
  if [ ! -f "$UNIT" ] && [ -n "$(ss -tlnH "sport = :$PORT")" ]; then
    fail "Port $PORT is already in use on the server."
  fi
  getent ahosts "$domain" > /dev/null || fail "The domain $domain does not exist yet. Add an A record with the address of this server at your provider."

  id "$SERVICE" > /dev/null 2>&1 || useradd --system --home-dir "$DATA" --shell /usr/sbin/nologin "$SERVICE"
  install -d -m 700 -o "$SERVICE" -g "$SERVICE" "$DATA"
  update "$version"
  publish "$domain"
  link
}

serves() {
  nginx -T 2> /dev/null | awk -v domain="$1" '
    $1 == "server_name" { for (i = 2; i <= NF; i++) { sub(/;$/, "", $i); if ($i == domain) found = 1 } }
    END { exit !found }'
}

update() {
  update_api "$1"
  update_web "$1"
}

update_api() {
  local version=$1
  id "$SERVICE" > /dev/null 2>&1 || fail "The server is not set up yet."
  rm -rf /var/lib/deck-tracker/move-*
  prepare_postgres
  install_program "$version"
  replace_version "$version"
  systemctl enable --quiet "$SERVICE"
  systemctl enable --quiet --now "$SERVICE-backup.timer"
  remove_others releases "$release" "$previous"
  # Left over from the time when the app was written for Node.
  rm -rf /opt/deck-tracker/node /opt/deck-tracker/node.service
  echo "The program $version is running."
}

update_web() {
  local version=$1
  if diff -rq "$upload/dist" "$BASE/web/" > /dev/null 2>&1; then
    echo "The interface has not changed."
    return
  fi
  install_interface "$upload/dist" "$(date +%Y%m%d-%H%M%S)-$version"
  remove_others web-releases "$(target web)" "$(target web-before)"
  echo "The interface $version is in use."
}

install_package() {
  # A broken package source of another program must not stop this.
  apt-get update -qq > "$upload/apt.log" 2>&1 || true
  # Never restarts other programs, never removes any and waits when the server is just updating itself.
  DEBIAN_FRONTEND=noninteractive NEEDRESTART_SUSPEND=1 NEEDRESTART_MODE=l \
    apt-get install -yq --no-remove --no-install-recommends \
    -o DPkg::Lock::Timeout=300 -o Dpkg::Options::=--force-confold "$1" < /dev/null >> "$upload/apt.log" 2>&1 ||
    fail "$1 could not be installed:"$'\n'"$(tail -n 20 "$upload/apt.log")"
}

prepare_postgres() {
  find_postgres
  if [ -z "$db_port" ]; then
    if ! compgen -G '/usr/lib/postgresql/*/bin/postgres' > /dev/null; then
      echo "Installing PostgreSQL, which takes a minute or two …"
      install_package postgresql
    fi
    if [ -z "$(pg_lsclusters -h)" ]; then
      pg_createcluster --locale C.UTF-8 --encoding UTF8 --start "$(ls /usr/lib/postgresql | sort -V | tail -n 1)" main
    fi
    systemctl start postgresql
    find_postgres
  fi
  [ -n "$db_port" ] || fail "PostgreSQL $MIN_POSTGRES or newer does not run on the server. Nothing has changed. These are there:"$'\n'"$(pg_lsclusters)"

  if [ -z "$(as_admin "SELECT 1 FROM pg_roles WHERE rolname = '$SERVICE'")" ]; then
    as_admin "CREATE ROLE \"$SERVICE\" LOGIN"
  fi
  if [ -z "$(as_admin "SELECT 1 FROM pg_database WHERE datname = '$SERVICE'")" ]; then
    create_database "$SERVICE"
  fi
  ask "SELECT 1" > /dev/null || fail "PostgreSQL does not let the user $SERVICE in. The file pg_hba.conf needs this line: local all all peer"
}

# The app stays with the PostgreSQL that it uses, even when a newer one is installed beside it.
find_postgres() {
  local own
  own=$(sed -n 's/^Environment=DATABASE_URL=.*port=\([0-9]*\).*/\1/p' "$UNIT" 2> /dev/null || true)
  db_port=$(pg_lsclusters -h 2> /dev/null | sort -rV | awk -v own="$own" -v oldest="$MIN_POSTGRES" '
    $4 == "online" && (own ? $3 == own : $1 >= oldest) && !port { port = $3 }
    END { print port }' || true)
}

as_admin() { sudo -u postgres env PGPORT="$db_port" psql -XAtq -c "$1"; }

# PostgreSQL knows the user from the system, so there is no password.
as_app() {
  sudo -u "$SERVICE" env PGPORT="$db_port" PGDATABASE="$SERVICE" DATA_DIR="$DATA" \
    DATABASE_URL="postgres://$SERVICE@/$SERVICE?host=/var/run/postgresql&port=$db_port" "$@"
}

ask() { as_app psql -XAtq -c "$1"; }

create_database() {
  as_admin "CREATE DATABASE \"$1\" OWNER \"$SERVICE\" TEMPLATE template0 ENCODING 'UTF8' LOCALE 'C.UTF-8'"
}

install_program() {
  release=$(date +%Y%m%d-%H%M%S)-$1
  local folder=$BASE/releases/$release
  install -d -m 755 "$BASE" "$BASE/releases" "$folder"
  install -m 755 "$upload/deck-tracker" "$here/backup.sh" "$folder"
}

# The link changes at once. Behind the second one, nginx finds the files that open apps still ask for.
install_interface() {
  local folder=$BASE/web-releases/$2 before
  install -d -m 755 "$BASE" "$BASE/web-releases"
  rm -rf "/opt/deck-tracker/web-releases/${2:?}"
  cp -R "$1" "$folder"
  chown -R root:root "$folder"
  chmod -R u=rwX,go=rX "$folder"
  before=$(readlink "$BASE/web" || true)
  [ -z "$before" ] || ln -sfn "$before" "$BASE/web-before"
  ln -sfn "$folder" "$BASE/web"
}

target() { basename "$(readlink "$BASE/$1" || true)"; }

# Whatever goes wrong in here, also a lost connection, brings back what was running before.
replace_version() {
  local version=$1
  previous=$(target app)
  rm -f /opt/deck-tracker/previous.service
  [ ! -f "$UNIT" ] || cp "$UNIT" "$BASE/previous.service"
  trap go_back EXIT
  # Up to December 2026, the program brought the interface along and delivered it.
  [ ! -d "$BASE/app/dist" ] || install_interface "$BASE/app/dist" "$previous"
  update_site
  is_replacing=yes
  [ ! -f "$UNIT" ] || systemctl stop "$SERVICE"
  save_database "$version"
  write_units
  ln -sfn "$BASE/releases/$release" "$BASE/app"
  systemctl restart "$SERVICE"
  if ! is_healthy; then
    journalctl -u "$SERVICE" -n 30 --no-pager >&2 || true
    fail "Version $version does not start, see the messages above."
  fi
  [ -z "$is_site_new" ] || is_online || fail "nginx does not deliver the interface."
  trap - EXIT
}

write_units() {
  local unit
  for unit in deck-tracker.service deck-tracker-backup.service deck-tracker-backup.timer; do
    sed "s/__DB_PORT__/$db_port/" "$here/$unit" > "$UNITS/$unit"
  done
  systemctl daemon-reload
}

go_back() {
  trap - EXIT
  trap '' HUP INT TERM
  set +e
  restore_site
  [ -n "$is_replacing" ] || { echo "The version before keeps running." >&2; exit 1; }
  systemctl stop "$SERVICE"
  if [ ! -f "$BASE/previous.service" ]; then
    rm -f /etc/systemd/system/deck-tracker.service /etc/systemd/system/deck-tracker-backup.* /opt/deck-tracker/app
    systemctl daemon-reload
    echo "The app is not installed. Run the same command again when the problem is solved." >&2
    exit 1
  fi
  echo "Going back to the version before …" >&2
  cp "$BASE/previous.service" "$UNIT"
  [ -z "$previous" ] || ln -sfn "$BASE/releases/$previous" "$BASE/app"
  systemctl daemon-reload
  if [ -n "$saved" ] && [ "$(schema_version)" != "$schema" ]; then
    load_dump "$saved" || echo "The database could not be brought back. It is saved in $saved" >&2
  fi
  systemctl start "$SERVICE"
  if is_healthy; then
    rm -rf "/opt/deck-tracker/releases/${release:?}"
    echo "The version before is running again, with all your cards." >&2
  else
    echo "The version before does not start either. This shows why: sudo journalctl -u $SERVICE -n 50" >&2
  fi
  exit 1
}

# Keeps the version in use and the one before.
remove_others() {
  local folder name
  for folder in "$BASE/$1"/*; do
    name=${folder##*/}
    [ "$name" = "$2" ] || [ "$name" = "$3" ] || rm -rf "/opt/deck-tracker/$1/$name"
  done
}

# The program is well when it answers and refuses to give data to somebody without the key.
is_healthy() {
  local status
  for _ in {1..60}; do
    status=$(curl -s --max-time 5 -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/api/collections" || true)
    [ "$status" != 401 ] || return 0
    sleep 1
  done
  return 1
}

# Asks nginx for the interface, as a browser would.
is_online() {
  local domain
  domain=$(site_domain)
  curl -fsk --max-time 5 --retry 3 --retry-all-errors --resolve "$domain:443:127.0.0.1" -o /dev/null \
    "https://$domain/manifest.webmanifest"
}

publish() {
  local domain=$1 certificate=/etc/letsencrypt/live/$1/fullchain.pem
  if [ ! -f "$certificate" ]; then
    command -v certbot > /dev/null || install_package certbot
    install -d -m 755 "$BASE/acme"
    write_site "$domain" "$here/nginx-http.conf"
    certbot certonly --register-unsafely-without-email --webroot -w "$BASE/acme" -d "$domain" \
      --deploy-hook "systemctl reload nginx"
  fi
  write_site "$domain" "$here/nginx-http.conf" "$here/nginx-https.conf"
}

site_domain() { sed -n 's/^ *server_name \(.*\);$/\1/p' "$SITE" 2> /dev/null | head -n 1; }

# Brings changes of the files for nginx to a server that is already set up.
update_site() {
  local domain
  domain=$(site_domain || true)
  [ ! -f "/etc/letsencrypt/live/$domain/fullchain.pem" ] ||
    write_site "$domain" "$here/nginx-http.conf" "$here/nginx-https.conf"
}

# The other sites on this server must keep running, so nginx only reloads after it has accepted the change.
write_site() {
  local domain=$1 new=$upload/site.conf
  shift
  sed "s/__DOMAIN__/$domain/g" "$@" | sed -e "/include nginx-app.conf;/{r $here/nginx-app.conf" -e 'd}' > "$new"
  ! cmp -s "$new" "$SITE" || return 0
  rm -f /opt/deck-tracker/previous-site.conf
  [ ! -f "$SITE" ] || cp "$SITE" "$BASE/previous-site.conf"
  is_site_new=yes
  cp "$new" "$SITE"
  if ! nginx -t 2> "$upload/nginx.log"; then
    restore_site
    fail "nginx rejects the settings. They are removed again, your other sites keep running:"$'\n'"$(cat "$upload/nginx.log")"
  fi
  serves "$domain" || { restore_site; fail "nginx does not read the folder $(dirname "$SITE")."; }
  systemctl reload nginx
}

restore_site() {
  [ -n "$is_site_new" ] || return 0
  is_site_new=''
  if [ -f "$BASE/previous-site.conf" ]; then cp "$BASE/previous-site.conf" "$SITE"; else rm -f "$SITE"; fi
  ! nginx -t 2> /dev/null || systemctl reload nginx
}

schema_version() { ask "SELECT max(version_id) FROM goose_db_version"; }

dump() { (umask 077 && as_app pg_dump --format=custom > "$1"); }

# Keeps the last three of these, so that an update or a restored backup can be taken back.
save_database() {
  local tables file
  tables=$(ask "SELECT to_regclass('public.entries')")
  [ -n "$tables" ] || return 0
  install -d -m 700 -o "$SERVICE" -g "$SERVICE" "$DATA/backups"
  rm -f /var/lib/deck-tracker/backups/before-*.part
  file=$DATA/backups/before-$(date +%Y%m%d-%H%M%S)-$1.dump
  schema=$(schema_version)
  dump "$file.part"
  mv "$file.part" "$file"
  saved=$file
  find "$DATA/backups" -name 'before-*.dump' | sort -r | tail -n +4 | xargs -r rm
}

# Fills a second database and then lets both change places, so that a broken file changes nothing.
load_dump() {
  local next=$SERVICE-next old=$SERVICE-old
  as_admin "DROP DATABASE IF EXISTS \"$next\" WITH (FORCE)" &&
    as_admin "DROP DATABASE IF EXISTS \"$old\" WITH (FORCE)" &&
    create_database "$next" &&
    as_app pg_restore --no-owner --no-privileges --exit-on-error --dbname="$next" < "$1" &&
    as_app psql -Xq -d "$next" -c "VACUUM (ANALYZE, PARALLEL 0)" &&
    as_admin "ALTER DATABASE \"$SERVICE\" RENAME TO \"$old\"; ALTER DATABASE \"$next\" RENAME TO \"$SERVICE\"" ||
    return
  as_admin "DROP DATABASE \"$old\" WITH (FORCE)" || true
}

use_postgres() {
  find_postgres
  [ -n "$db_port" ] || fail "PostgreSQL does not run on the server. This may help: sudo systemctl start postgresql"
}

backup() {
  use_postgres
  dump "$upload/backup.dump"
  chown "${SUDO_USER:-root}" "$upload/backup.dump"
}

count_cards() { ask "SELECT coalesce(sum(quantity), 0) FROM entries"; }

# Takes a backup of the database or a packed SQLite file from an earlier version.
restore() {
  local file=$upload/$1 cards answer
  use_postgres
  if [[ $file = *.dump ]] && ! as_app pg_restore --list < "$file" | grep 'TABLE DATA public entries' > /dev/null; then
    fail "This file is damaged or not a backup of Deck Tracker. Nothing has changed."
  fi
  cards=$(count_cards)
  if [ "$cards" != 0 ]; then
    echo "The server has $cards cards. The file will replace all collections and decks."
    read -rp "Replace them? (yes/no) " answer
    [ "$answer" = yes ] || fail "Cancelled. Nothing has changed on the server."
  fi
  trap 'systemctl start "$SERVICE"' EXIT
  systemctl stop "$SERVICE"
  save_database restore
  load_file "$file" || fail "The file could not be restored. Nothing has changed."
  systemctl start "$SERVICE"
  if ! is_healthy; then
    systemctl stop "$SERVICE"
    load_dump "$saved" || fail "The app does not start with this file. The cards from before are saved in $saved"
    fail "The app does not start with this file. The cards from before are back."
  fi
  trap - EXIT
  echo "$(count_cards) cards are on the server. The ones from before are in $saved"
}

load_file() {
  case $1 in
    *.dump) load_dump "$1" ;;
    *) as_app "$BASE/app/deck-tracker" move --replace - < "$1" ;;
  esac
}

link() { as_app "$BASE/app/deck-tracker" link "$(site_domain)"; }

exec 9> /run/lock/deck-tracker.lock
flock -w 120 9 || fail "Another command is still working on the server. Try again in a few minutes."
command=$1
shift
"$command" "$@"
