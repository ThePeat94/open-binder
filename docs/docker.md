# With Docker

The app runs in a container on your server. A second container, [Caddy](https://caddyserver.com), gets a certificate and
takes care of HTTPS. If you already have a reverse proxy, leave Caddy out.

You need a server with Docker and a domain. Without a domain, there is no HTTPS, and without HTTPS, browsers do not let
the scanner use the camera. At home, `npm run phone` solves this in another way ([guide](guide.md)).

There are no accounts yet. **Whoever has the link with the key can see and change your collection.** Do not pass it on
until there are invitations ([concept](concepts/accounts-and-profiles.md)).

## Set up

1. At the provider of your domain, create an **A record**, for example `cards.example.com`, that points to the IP
   address of the server. The ports 80 and 443 of the server must be free and open to the internet.
2. Clone this repo on the server and create a file called `.env` in its folder:

   ```sh
   DOMAIN=cards.example.com
   COMPOSE_PROFILES=https
   ```

3. Start the app. The first time takes a few minutes, because Docker builds it. That needs about 700 MB of free memory:

   ```sh
   docker compose up -d
   ```

4. Show the QR code and the link with the key, and open the link once on every device:

   ```sh
   docker compose exec deck-tracker node server/link.ts
   ```

After that, the device is connected. The app starts again by itself when the server restarts.

## Behind your own reverse proxy

Leave out `COMPOSE_PROFILES` in `.env`. The app can then only be reached from the server itself, at
`http://127.0.0.1:4600`. Let your proxy pass your domain on to it. For another port, add `PORT=4700` to `.env`.

- The proxy has to use HTTPS. The browser needs it for the camera and for the cookie that connects a device.
- Turn off the access log for this domain, because the link contains the key.
- Allow requests of up to 20 MB, because exports of other apps can be large.

[deploy/nginx-https.conf](../deploy/nginx-https.conf) is an example for nginx.

If the proxy runs in Docker too, it cannot reach that address. Put the app into the network of the proxy with a file
called `compose.override.yaml`, and let the proxy pass your domain on to `http://deck-tracker:4600`. Here, the network is
called `proxy`:

```yaml
services:
  deck-tracker:
    networks: [proxy]

networks:
  proxy:
    external: true
```

## Update

Make a backup first, then run this in the folder of the app:

```sh
git pull
docker compose build --pull
docker compose up -d --wait
```

If the new version does not start, `docker compose logs deck-tracker` shows why. `git switch --detach ORIG_HEAD` goes
back to the version before, then build and start again. `git switch -` ends that before the next update.

`docker compose pull caddy` brings a new version of Caddy, and `docker image prune` deletes old versions of the app.

## Save the collection and bring it back

A backup is one packed file. The app keeps running while you save it:

```sh
docker compose exec -T deck-tracker node server/backup.ts save > backup.db.gz
```

Bringing it back **replaces the collection on the server**. The one before is kept as `previous.db` until the next time:

```sh
docker compose stop deck-tracker
docker compose run --rm -T deck-tracker node server/backup.ts restore < backup.db.gz
docker compose start deck-tracker
```

Backups do not happen by themselves, and a backup on the same server does not help when the server is gone.

**Do you already have a collection on your computer?** Run `node server/backup.ts save > backup.db.gz` there, copy the
file to the server and bring it back as above. Files from `npm run server backup` work too.

## Good to know

- **Has the link fallen into the wrong hands?** This disconnects every device. Then show the new link as in step 4:

  ```sh
  docker compose exec deck-tracker rm /data/access-key.txt
  docker compose restart deck-tracker
  ```

- **Data:** the database and the access key are in the volume `deck-tracker_data`, not in the image.
- **Rights:** the app does not run as root and can only write to its data.
- **Messages of the app:** `docker compose logs deck-tracker`

## Remove it again

Save your collection first. `docker compose down` removes the containers and keeps the data. This also **deletes the
collection**, the certificate and the image:

```sh
docker compose down --volumes --rmi all
```
