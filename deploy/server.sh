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

# Finds what is missing before anything happens on the server.
check_computer() {
  [ -z "$(git status --porcelain)" ] || fail "There are uncommitted changes. The server only gets committed versions."
  [ -d node_modules ] || fail "The packages are missing. Install them first: make install"
  command -v go > /dev/null || docker info > /dev/null 2>&1 ||
    fail "Building the app needs Go. Install it with: brew install go (or start Docker)"
}

build() {
  local machine architecture
  version=$(git rev-parse --short HEAD)
  machine=$(on_server uname -m)
  case $machine in
    x86_64) architecture=amd64 ;;
    aarch64 | arm64) architecture=arm64 ;;
    *) fail "The app cannot be built for this kind of server: $machine" ;;
  esac
  echo "Building the interface …"
  npx vite build --logLevel error || fail "The interface could not be built. If a package is missing: make install"
  echo "Building the program. The first time, Go downloads some packages …"
  build_program "$architecture" || fail "The program could not be built, see above. Nothing has changed on the server."
}

build_program() {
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

send_app() { send deploy dist -C "$temporary" deck-tracker; }

setup() {
  [ $# = 2 ] || usage
  host=$1 domain=$2
  [[ $domain =~ ^[a-z0-9-]+(\.[a-z0-9-]+)+$ ]] || fail "“${domain}” is not a domain. Example: cards.example.com"
  check_computer
  connect
  build
  send_app
  as_root setup "$domain" "$version"
  mkdir -p data
  echo "$host $domain" > "$CONFIG"
}

deploy() {
  read_config
  check_computer
  connect
  build
  echo "Saving the collection first. The server asks for your password …"
  save
  send_app
  echo "Updating the server …"
  as_root update "$version"
}

backup() {
  read_config
  connect
  save
}

save() {
  local name file
  send deploy
  as_root backup
  # Version for Node: backup.db.gz, with PostgreSQL: backup.dump
  name=$(on_server "cd $UPLOAD && ls backup.*")
  file=data/backups/server-$(date +%Y-%m-%d-%H%M).${name#backup.}
  mkdir -p data/backups
  scp -q "${ssh_options[@]}" "$host:$UPLOAD/$name" "$temporary/$name"
  [ -s "$temporary/$name" ] || fail "The backup is empty."
  mv "$temporary/$name" "$file"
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
  *) usage ;;
esac
