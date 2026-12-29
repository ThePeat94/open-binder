#!/usr/bin/env bash
# Runs on your own computer and does the work on the server over SSH. See docs/server.md.
set -euo pipefail
cd "$(dirname "$0")/.."

CONFIG=data/server.conf
UPLOAD=deck-tracker-upload
GO_IMAGE=golang:1.27

usage() {
  cat <<'TEXT'
make setup host=<name@server> domain=<domain>   Set up the server once and start the app
make deploy                                     Save the collection, then bring the current version to the server
make deploy-api                                 The same, but only the program
make deploy-web                                 Bring only the interface to the server
make backup                                     Save the collection from the server to this computer
make restore file=<file>                        Bring a backup to the server
make link                                       Show the link that connects a device
TEXT
  exit 1
}

fail() {
  echo "$*" >&2
  exit 1
}

read_config() {
  [ -f "$CONFIG" ] || fail "The server is not set up yet: make setup host=name@server domain=cards.example.com"
  read -r host domain < "$CONFIG"
}

# All steps share one connection, so SSH asks for a password only once.
connect() {
  temporary=$(mktemp -d /tmp/deck-tracker.XXXXXX)
  ssh_options=(-o ControlMaster=auto -o "ControlPath=$temporary/ssh" -o ControlPersist=900 -o ServerAliveInterval=30)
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

send() { COPYFILE_DISABLE=1 tar czf - "$@" | on_server "tar xzf - -C $UPLOAD"; }

# These find what is missing before anything happens on the server.
check_commit() {
  [ -z "$(git status --porcelain)" ] || fail "There are uncommitted changes. The server only gets committed versions."
  version=$(git rev-parse --short HEAD)
}

check_packages() { [ -d frontend/node_modules ] || fail "The packages are missing. Install them first: make install"; }

check_go() {
  command -v go > /dev/null || docker info > /dev/null 2>&1 ||
    fail "Building the app needs Go. Install it with: brew install go (or start Docker)"
}

# Up to December 2026, the program brought the interface along.
is_in_one_piece() { on_server "[ -d /opt/deck-tracker/app/dist ]"; }

build_interface() {
  echo "Building the interface …"
  (cd frontend && npx vite build --logLevel error) || fail "The interface could not be built. If a package is missing: make install"
}

build_program() {
  local machine architecture
  machine=$(on_server uname -m)
  case $machine in
    x86_64) architecture=amd64 ;;
    aarch64 | arm64) architecture=arm64 ;;
    *) fail "The app cannot be built for this kind of server: $machine" ;;
  esac
  echo "Building the program. The first time, Go downloads some packages …"
  compile "$architecture" || fail "The program could not be built, see above. Nothing has changed on the server."
}

compile() {
  local flags="-s -w -X main.version=$version" program=$temporary/deck-tracker
  if command -v go > /dev/null; then
    (cd backend && CGO_ENABLED=0 GOOS=linux GOARCH=$1 \
      go build -trimpath -ldflags "$flags" -o "$program" ./cmd/deck-tracker)
  else
    # The program comes through the output, because Docker on a Mac may not see the temporary folder.
    docker run --rm -v "$PWD/backend:/src:ro" -v deck-tracker-go:/go -w /src \
      -e CGO_ENABLED=0 -e GOOS=linux -e "GOARCH=$1" -e GOCACHE=/go/cache "$GO_IMAGE" \
      sh -c 'go build -trimpath -buildvcs=false -ldflags "$0" -o /tmp/program ./cmd/deck-tracker && cat /tmp/program' \
      "$flags" > "$program" && chmod +x "$program"
  fi
}

setup() {
  [ $# = 2 ] || usage
  host=$1 domain=$2
  [[ $domain =~ ^[a-z0-9-]+(\.[a-z0-9-]+)+$ ]] || fail "This is not a domain: $domain. Example: cards.example.com"
  check_commit
  check_packages
  check_go
  connect
  build_interface
  build_program
  send deploy -C frontend dist -C "$temporary" deck-tracker
  as_root setup "$domain" "$version"
  mkdir -p data
  echo "$host $domain" > "$CONFIG"
}

deploy() {
  read_config
  check_commit
  check_packages
  check_go
  connect
  build_interface
  build_program
  save_first
  send deploy -C frontend dist -C "$temporary" deck-tracker
  echo "Updating the server …"
  as_root update "$version"
}

deploy_api() {
  local hint=''
  read_config
  check_commit
  check_go
  connect
  ! is_in_one_piece || hint="The interface is still the one from before, which cannot connect new devices. Go on with: make deploy-web"
  build_program
  save_first
  send deploy -C "$temporary" deck-tracker
  echo "Updating the program on the server …"
  as_root update_api "$version"
  [ -z "$hint" ] || echo "$hint"
}

deploy_web() {
  read_config
  check_commit
  check_packages
  connect
  ! is_in_one_piece ||
    fail "On the server, the interface is still a part of the program. Run make deploy once, which separates them. Nothing has changed."
  build_interface
  send deploy -C frontend dist
  echo "Updating the interface on the server. The server asks for your password …"
  as_root update_web "$version"
}

save_first() {
  echo "Saving the collection first. The server asks for your password …"
  save
}

backup() {
  read_config
  connect
  save
}

save() {
  local file
  send deploy
  as_root backup
  file=data/backups/server-$(date +%Y-%m-%d-%H%M).dump
  mkdir -p data/backups
  scp -q "${ssh_options[@]}" "$host:$UPLOAD/backup.dump" "$temporary/backup.dump"
  [ -s "$temporary/backup.dump" ] || fail "The backup is empty."
  mv "$temporary/backup.dump" "$file"
  echo "Saved: $file"
}

restore() {
  local file=${1-} name
  [ -f "$file" ] || fail "The file $file does not exist."
  case $file in
    *.dump) name=restore.dump ;;
    *.db.gz) name=restore.db.gz ;;
    *.db)
      name=restore.db.gz
      [ ! -e "$file-journal" ] || fail "The app is using $file or was interrupted. Start and stop it once."
      ;;
    *) fail "This is not a backup: $file" ;;
  esac
  read_config
  connect
  if [[ $file = *.db ]]; then
    gzip -1 -c "$file" > "$temporary/$name"
  else
    cp "$file" "$temporary/$name"
  fi
  send deploy -C "$temporary" "$name"
  as_root restore "$name"
}

link() {
  read_config
  connect
  send deploy
  as_root link
}

case "${1-}" in
  setup | deploy | backup | restore | link) "$@" ;;
  deploy-api) deploy_api ;;
  deploy-web) deploy_web ;;
  *) usage ;;
esac
