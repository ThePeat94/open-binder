#!/usr/bin/env bash
# Runs on your own computer and does the work on the server over SSH. See docs/server.md.
set -euo pipefail
cd "$(dirname "$0")/.."

CONFIG=data/server.conf
UPLOAD=deck-tracker-upload

usage() {
  cat <<'TEXT'
npm run server setup <name@server> <domain>   Set up the server once and start the app
npm run server update                         Bring the current version to the server
npm run server upload [file]                  Copy your collection from here or a backup to the server
npm run server backup                         Save the collection from the server to this computer
npm run server link                           Show the link that connects a device
TEXT
  exit 1
}

fail() {
  echo "$*" >&2
  exit 1
}

read_config() {
  [ -f "$CONFIG" ] || fail "The server is not set up yet: npm run server setup <name@server> <domain>"
  read -r host domain < "$CONFIG"
}

# All steps share one connection, so SSH asks for a password only once.
connect() {
  temporary=$(mktemp -d /tmp/deck-tracker.XXXXXX)
  ssh_options=(-o ControlMaster=auto -o "ControlPath=$temporary/ssh" -o ControlPersist=60)
  trap 'rm -rf "$temporary"' EXIT
  on_server "rm -rf $UPLOAD && mkdir -m 700 $UPLOAD"
  trap disconnect EXIT
}

disconnect() {
  on_server "rm -rf $UPLOAD" || true
  ssh "${ssh_options[@]}" -O exit "$host" 2> /dev/null || true
  rm -rf "$temporary"
}

on_server() { ssh "${ssh_options[@]}" "$host" "$@"; }

# With a terminal, because sudo asks for the password.
as_root() { ssh -t "${ssh_options[@]}" "$host" "sudo bash $UPLOAD/deploy/remote.sh $*"; }

send_scripts() { COPYFILE_DISABLE=1 tar czf - deploy server/copyDb.ts | on_server "tar xzf - -C $UPLOAD"; }

send_app() {
  [ -z "$(git status --porcelain)" ] || fail "There are uncommitted changes. The server only gets committed versions."
  version=$(git rev-parse --short HEAD)
  npx vite build --logLevel error
  COPYFILE_DISABLE=1 tar czf - deploy dist server shared package.json package-lock.json | on_server "tar xzf - -C $UPLOAD"
}

setup() {
  [ $# = 2 ] || usage
  host=$1 domain=$2
  [[ $domain =~ ^[a-z0-9-]+(\.[a-z0-9-]+)+$ ]] || fail "“${domain}” is not a domain. Example: cards.example.com"
  connect
  send_app
  as_root setup "$domain" "$version"
  mkdir -p data
  echo "$host $domain" > "$CONFIG"
}

update() {
  read_config
  connect
  send_app
  as_root update "$version"
}

upload() {
  local file=${1-data/cards.db}
  read_config
  [ -f "$file" ] || fail "The file $file does not exist."
  connect
  send_scripts
  if [[ $file = *.gz ]]; then
    cp "$file" "$temporary/cards.db.gz"
  else
    echo "Packing the collection …"
    node server/copyDb.ts "$file" "$temporary/cards.db"
    gzip -1 "$temporary/cards.db"
  fi
  scp "${ssh_options[@]}" "$temporary/cards.db.gz" "$host:$UPLOAD/cards.db.gz"
  as_root upload
}

backup() {
  read_config
  connect
  send_scripts
  as_root backup
  mkdir -p data/backups
  local file
  file=data/backups/server-$(date +%Y-%m-%d-%H%M).db.gz
  scp "${ssh_options[@]}" "$host:$UPLOAD/backup.db.gz" "$temporary/backup.db.gz"
  gzip -t "$temporary/backup.db.gz"
  mv "$temporary/backup.db.gz" "$file"
  echo "Saved: $file"
}

link() {
  read_config
  connect
  send_scripts
  as_root link
}

case "${1-}" in
  setup | update | upload | backup | link) "$@" ;;
  *) usage ;;
esac
