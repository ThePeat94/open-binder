# On your own server

The app runs on a rented server with nginx, next to other sites. You can then reach it from anywhere, even when your
computer is off, and install it on the phone without a certificate. The server needs Ubuntu 24.04, Debian 12 or newer.
For a server without nginx, there is a way [with Docker](docker.md).

There are no accounts yet. **Whoever has the link with the key can see and change your collection.** Do not pass it on
until there are invitations ([concept](concepts/accounts-and-profiles.md)).

## Set up

Your computer builds the app and needs Node 24 and [Go](https://go.dev/dl/) for that. Without Go, it uses Docker. The
server needs neither.

1. At the provider of your domain, create an **A record**, for example `cards.example.com`, that points to the IP
   address of the server.
2. On your computer, run this in the folder of the app:

   ```sh
   make install
   make setup host=name@server domain=cards.example.com
   ```

   Along the way, sudo asks for the password. If you have never used certbot on the server, it asks you to agree to the
   terms of Let's Encrypt. At the end, you see a QR code and a link.

3. Open the link once on every device. After that, the device is connected.

**Do you have a file `cards.db` from an earlier version?** `make restore file=data/cards.db` brings it to the server.

## After the setup

| Command                    | Effect                                                                                        |
| -------------------------- | --------------------------------------------------------------------------------------------- |
| `make deploy`              | Saves the collection, then brings the current program and interface to the server             |
| `make deploy-api`          | The same, but only the program                                                                |
| `make deploy-web`          | Brings only the interface to the server. The app keeps running, nothing restarts              |
| `make backup`              | Saves the collection from the server to `data/backups/`                                       |
| `make restore file=<file>` | Brings back a backup, after asking you. Also takes the `.db.gz` and `.db` of earlier versions |
| `make link`                | Shows the QR code and the link again                                                          |

The server gets the version that is on your computer. To bring that one up to date first, run `git pull` and `make
install`. `make deploy` and `make deploy-api` ask for the password twice, for the backup and for the update, and `make
deploy-web` once.

**Which one?** `make deploy` is always right. If a change is only in `web/` or `shared/`, `make deploy-web` is enough.
If the interface needs something new from the program, the program goes first.

**If something goes wrong:** if the backup fails, the server stays as it is. If the new program does not start, the one
before runs again by itself. The interface from before stays on the server too. This brings it back:

```sh
sudo ln -sfn "$(readlink /opt/deck-tracker/web-before)" /opt/deck-tracker/web
```

**Up to 29 December 2026, the program also delivered the interface.** The first `make deploy` after that separates the
two by itself, and all devices stay connected. `make deploy-web` cannot be the first command, so it says that and
changes nothing.

**Has the link fallen into the wrong hands?** Run this on the server. It disconnects every device, and `make link` shows
the new link:

```sh
sudo rm /var/lib/deck-tracker/access-key.txt && sudo systemctl restart deck-tracker
```

## Backups

- **Every night** at 3:30, the server saves the whole database to `/var/lib/deck-tracker/backups` and keeps the last 14. One
  backup has about 50 to 100 MB. If less than 1 GB is free, it skips the night.
- **Before every update** and before a backup is brought back, it saves the database there too and keeps the last three.
- **On your computer** you have the files of `make backup` and `make deploy`. Only they help when the server is gone.

To bring back a backup from the server, get it first. It belongs to root, so copy it to your folder there:

```sh
ssh -t name@server 'sudo ls -l /var/lib/deck-tracker/backups'
ssh -t name@server 'sudo install -m 600 -o $USER /var/lib/deck-tracker/backups/night-2026-12-29.dump .'
scp name@server:night-2026-12-29.dump data/backups/
make restore file=data/backups/night-2026-12-29.dump
```

A backup only fits the same or a newer version of PostgreSQL. Docker and Ubuntu 24.04 both use version 16.

The first versions of the app kept everything in the file `cards.db`. If it is still on your server, you can delete it
as soon as your cards are in the new version:

```sh
sudo rm -f /var/lib/deck-tracker/cards.db /var/lib/deck-tracker/previous.db
```

## What happens on the server

Everything there has the first name of the app, `deck-tracker`.

- **Program:** `/opt/deck-tracker/app` is a link to the version in use in `/opt/deck-tracker/releases`. It only answers
  requests for data. The version before is kept for emergencies.
- **Interface:** `/opt/deck-tracker/web` is a link to the version in use in `/opt/deck-tracker/web-releases`, and
  `web-before` to the one before. nginx delivers these files itself. An app that is open during an update still finds
  the files of its version.
- **Data:** the database `deck-tracker` in PostgreSQL, which the setup installs if there is none. The app reaches it as
  its own user through a socket, so there is no password. The access key and the backups are in `/var/lib/deck-tracker`,
  readable only for the user `deck-tracker`.
- **Services:** `deck-tracker` starts with the server and restarts after a crash. It can only be reached through nginx,
  which passes on every address under `/api/`. `deck-tracker-backup.timer` saves the database every night.
- **nginx:** one new file, `/etc/nginx/conf.d/deck-tracker.conf`. nginx loads it only after checking it. If nginx
  rejects it, the file from before comes back.
- **Certificate:** from Let's Encrypt through certbot, renews itself. If certbot is missing, it is installed.

Messages of the app: `sudo journalctl -u deck-tracker -n 50`

## Remove it again

Save your collection first with `make backup`. Then run this on the server:

```sh
sudo systemctl disable --now deck-tracker deck-tracker-backup.timer
sudo rm -r /etc/systemd/system/deck-tracker* /etc/nginx/conf.d/deck-tracker.conf /opt/deck-tracker /var/lib/deck-tracker
sudo systemctl daemon-reload && sudo systemctl reload nginx
sudo -u postgres dropdb deck-tracker && sudo -u postgres dropuser deck-tracker
sudo userdel deck-tracker
```
