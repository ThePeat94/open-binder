# With Docker

The app runs in three containers, at home or on a server: `web` delivers the interface with nginx and passes requests
for data on to `api`, the program, which keeps everything in `db`. You need nothing but Docker. GitHub builds the images
for Intel, AMD and ARM after every change that passes all tests, so there is nothing to clone or to build.

There are no accounts yet. **Whoever has the link with the key can see and change your collection.** Do not pass it on
until there are invitations ([concept](concepts/accounts-and-profiles.md)).

## At home

1. Make a new folder and get the file `compose.yaml`:

   ```sh
   mkdir open-binder && cd open-binder
   curl -O https://raw.githubusercontent.com/ThePeat94/open-binder/main/compose.yaml
   ```

2. Create a file called `.env` beside it. It holds a password that only the program and the database use. Then start the
   app:

   ```sh
   echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)" > .env
   docker compose up -d --wait
   ```

3. Show the link with the key and open it once in the browser:

   ```sh
   docker compose exec api /deck-tracker link
   ```

The app then runs at http://localhost:4600 and only on this computer. Use Chrome, Edge or Firefox, because Safari does
not remember the key without HTTPS. For the phone, `make phone` creates a certificate by itself ([guide](guide.md)).

**On Windows,** use PowerShell, write `curl.exe` instead of `curl`, and create the file `.env` with a password of your
own made of letters and digits:

```powershell
Set-Content .env "POSTGRES_PASSWORD=<password>"
```

## On a server

You need a server with Docker and a domain. Without a domain, there is no HTTPS, and without HTTPS, browsers do not let
the scanner use the camera. [Caddy](https://caddyserver.com) runs in a container of its own, gets a certificate and
takes care of HTTPS. If you already have a reverse proxy, leave Caddy out.

1. At the provider of your domain, create an **A record**, for example `cards.example.com`, that points to the IP
   address of the server. The ports 80 and 443 of the server must be free and open to the internet.
2. On the server, get `compose.yaml` as at home and create the file `.env`:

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
- Turn off the access log for this domain if somebody may still open an old link with `?key=`. The links of today keep
  the key out of every log.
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
docker compose pull
docker compose up -d --wait
```

An app that is open during the update has to be loaded again. `docker image prune` deletes old versions.

**Which version runs?** http://localhost:4600/api/version shows the one of the program and
http://localhost:4600/version.json the one of the interface: the first 12 characters of the
[commit](https://github.com/ThePeat94/open-binder/commits/main). Both should be the same.

**To stay with one version** or to go back to an older one, write it into `.env`, for example
`OPEN_BINDER_VERSION=0123456789ab`, and update again. If the new version does not start, `docker compose logs api` shows
why. If the older one does not start either after that, bring back the backup.

## Save the collection and bring it back

A backup is one packed file. The app keeps running while you save it:

```sh
docker compose exec -T db pg_dump -U deck-tracker --format=custom deck-tracker > backup.dump
```

Bringing it back **replaces everything in the database**. The backup first goes into a second database, and only when
that has worked completely, the old one is deleted. So copy all lines at once:

```sh
docker compose exec -T db dropdb -U deck-tracker --if-exists next &&
  docker compose exec -T db createdb -U deck-tracker next &&
  docker compose exec -T db pg_restore -U deck-tracker -d next --no-owner --exit-on-error < backup.dump &&
  docker compose stop api &&
  docker compose exec -T db dropdb -U deck-tracker deck-tracker &&
  docker compose exec -T db psql -U deck-tracker -d postgres -c 'ALTER DATABASE next RENAME TO "deck-tracker"' &&
  docker compose up -d --wait
```

Backups do not happen by themselves, and a backup on the same server does not help when the server is gone. Files from
`make backup` work here too.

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

## Build it yourself

If you have changed the code, start the app from your clone like this:

```sh
docker compose up -d --build --wait
```

## Move from the setup without Docker

For an app that `make setup` has [set up on a server](server.md). These steps only read from it, so it keeps running and
is the way back. Changes that you make there after the first command do not come along.

1. On the server, make a folder with `compose.yaml` and `.env` as above. Port 4600 is still in use, so add another one,
   for example `PORT=4610`, and your domain as `DOMAIN`.
2. Save the database and start the app with Docker:

   ```sh
   sudo -u deck-tracker pg_dump --format=custom deck-tracker > backup.dump
   docker compose up -d --wait
   ```

3. [Bring the backup back](#save-the-collection-and-bring-it-back) into the new app. Then replace its key with yours, so
   that all devices stay connected:

   ```sh
   sudo cat /var/lib/deck-tracker/access-key.txt | docker run --rm -i --user 1000:1000 -v deck-tracker_data:/data postgres:16-alpine sh -c 'cat > /data/access-key.txt'
   docker compose restart api
   ```

4. Compare the number of cards. Both commands have to show the same:

   ```sh
   sudo -u deck-tracker psql -Atc "SELECT sum(quantity) FROM entries" deck-tracker
   docker compose exec -T db psql -U deck-tracker -Atc "SELECT sum(quantity) FROM entries"
   ```

5. Let your web server pass the domain on to the new port, see [above](#behind-your-own-reverse-proxy). When everything
   works, stop the old program with `sudo systemctl disable --now deck-tracker deck-tracker-backup.timer`.

## Remove it again

Save your collection first. `docker compose down` removes the containers and keeps the data. This also **deletes the
collection**, the certificate and the image:

```sh
docker compose down --volumes --rmi all
```
