# With Docker

The app runs in three containers, at home or on a server: `web` delivers the interface with nginx and passes requests
for data on to `api`, the program, which keeps everything in `db`. You need nothing but Docker.

There are no accounts yet. **Whoever has the link with the key can see and change your collection.** Do not pass it on
until there are invitations ([concept](concepts/accounts-and-profiles.md)).

## At home

1. Clone this repo and create a file called `.env` in its folder. It holds a password that only the program and the
   database use:

   ```sh
   echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)" > .env
   ```

2. Start the app. The first time takes a few minutes, because Docker builds it:

   ```sh
   docker compose up -d
   ```

3. Show the link with the key and open it once in the browser:

   ```sh
   docker compose exec api /deck-tracker link
   ```

The app then runs at http://localhost:4600 and only on this computer. Use Chrome, Edge or Firefox, because Safari does
not remember the key without HTTPS. For the phone, `make phone` creates a certificate by itself ([guide](guide.md)).

## On a server

You need a server with Docker and a domain. Without a domain, there is no HTTPS, and without HTTPS, browsers do not let
the scanner use the camera. [Caddy](https://caddyserver.com) runs in a container of its own, gets a certificate and
takes care of HTTPS. If you already have a reverse proxy, leave Caddy out.

1. At the provider of your domain, create an **A record**, for example `cards.example.com`, that points to the IP
   address of the server. The ports 80 and 443 of the server must be free and open to the internet.
2. Clone this repo on the server and create the file `.env`:

   ```sh
   echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)" > .env
   printf 'DOMAIN=cards.example.com\nCOMPOSE_PROFILES=https\n' >> .env
   ```

3. Start the app and show the QR code and the link with the key, as at home. Open the link once on every device.

After that, the device is connected. The app starts again by itself when the server restarts.

## Behind your own reverse proxy

Leave out `COMPOSE_PROFILES` in `.env`. The app can then only be reached from the server itself, at
`http://127.0.0.1:4600`. Let your proxy pass your domain on to it. For another port, add `PORT=4700` to `.env`.

- The proxy has to use HTTPS. The browser needs it for the camera and for the cookie that connects a device.
- Turn off the access log for this domain, because the link contains the key.
- Allow requests of up to 20 MB, because exports of other apps can be large.

For nginx, this goes into the `server` block of the domain:

```nginx
access_log off;
client_max_body_size 20m;

location / {
    proxy_pass http://127.0.0.1:4600;
    proxy_set_header Host $host;
    proxy_read_timeout 5m;
}
```

If the proxy runs in Docker too, it cannot reach that address. Put the interface into the network of the proxy with a
file called `compose.override.yaml`, and let the proxy pass your domain on to `http://deck-tracker:8080`. Here, the
network is called `proxy`:

```yaml
services:
  web:
    networks:
      default:
      proxy:
        aliases: [deck-tracker]

networks:
  proxy:
    external: true
```

## Update

Make a backup first, then run this in the folder of the app:

```sh
git pull
docker compose build --pull
docker compose up -d --wait --remove-orphans
```

An app that is open during the update has to be loaded again.

The two parts can also be updated on their own, for example the interface. If both have changed, `api` goes first:

```sh
docker compose build --pull web
docker compose up -d --wait --no-deps web
```

If the new version does not start, `docker compose logs api` shows why. `git switch --detach ORIG_HEAD` goes back to the
version before, then build and start again. If that one does not start either, bring back the backup. `git switch -`
ends that before the next update.

`docker compose pull caddy db` brings new versions of Caddy and PostgreSQL, and `docker image prune` deletes old
versions of the app.

## Save the collection and bring it back

A backup is one packed file. The app keeps running while you save it:

```sh
docker compose exec -T db pg_dump -U deck-tracker --format=custom deck-tracker > backup.dump
```

Bringing it back **replaces everything in the database**. It either works completely or changes nothing:

```sh
docker compose stop api
docker compose exec -T db pg_restore -U deck-tracker -d deck-tracker --clean --if-exists --no-owner --single-transaction < backup.dump
docker compose start api
```

Backups do not happen by themselves, and a backup on the same server does not help when the server is gone. Files from
`make backup` work here too.

## Take over the file from an earlier version

Up to December 2026, the app kept everything in one file, `cards.db`. After the update, the new database is empty. This
moves the file from the volume into it. It only reads the file, so you can repeat it with `--replace`:

```sh
docker compose stop api
docker compose run --rm api move /data/cards.db
docker compose start api
```

A packed backup (`.db.gz`) or a file from your computer works in the same way:

```sh
docker compose run --rm -T api move - < backup.db.gz
```

## Good to know

- **Has the link fallen into the wrong hands?** This disconnects every device. Then show the new link:

  ```sh
  docker run --rm -v deck-tracker_data:/data postgres:16-alpine rm /data/access-key.txt
  docker compose restart api
  ```

- **Data:** the database is in the volume `deck-tracker_db`, the access key in `deck-tracker_data`, nothing in the
  image.
- **Rights:** the app does not run as root and can only write to its data. Only the app can reach the database.
- **Messages of the app:** `docker compose logs api`

## Remove it again

Save your collection first. `docker compose down` removes the containers and keeps the data. This also **deletes the
collection**, the certificate and the image:

```sh
docker compose down --volumes --rmi all
```
