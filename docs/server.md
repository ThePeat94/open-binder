# On your own server

The app runs on a rented server with Ubuntu or Debian and nginx, next to other sites. You can then reach it from
anywhere, even when your computer is off, and install it on the phone without a certificate. For a server without nginx,
there is a way [with Docker](docker.md).

There are no accounts yet. **Whoever has the link with the key can see and change your collection.** Do not pass it on
until there are invitations ([concept](concepts/accounts-and-profiles.md)).

## Set up

1. At the provider of your domain, create an **A record**, for example `cards.example.com`, that points to the IP
   address of the server.
2. On your computer, run this in the folder of the app:

   ```sh
   npm run server setup name@server cards.example.com
   ```

   Along the way, sudo asks for the password. If you have never used certbot on the server, it asks you to agree to the
   terms of Let's Encrypt. At the end, you see a QR code and a link.

3. Copy your collection to the server:

   ```sh
   npm run server upload
   ```

4. Open the link once on every device. After that, the device is connected.

From now on, the collection on the server is the one that counts. Changes on your computer do not reach it.

## After the setup

| Command                        | Effect                                                                                 |
| ------------------------------ | -------------------------------------------------------------------------------------- |
| `npm run server update`        | Brings the current version to the server. If it does not start, the previous one stays |
| `npm run server backup`        | Saves the collection from the server to `data/backups/`                                |
| `npm run server upload <file>` | Brings back a backup, after asking you                                                 |
| `npm run server link`          | Shows the QR code and the link again                                                   |

The server gets the version that is on your computer. To bring that one up to date first, run `git pull` and `npm ci`.

The short forms are `make deploy`, `make backup`, `make restore file=…` and `make link`. `make` alone lists all
commands. `make deploy` saves the collection first. If that fails, the server stays as it is.

Other backups do not happen by themselves. The automatic backups of your provider are a good addition.

**Has the link fallen into the wrong hands?** Run this on the server. It disconnects every device, and
`npm run server link` shows the new link:

```sh
sudo rm /var/lib/deck-tracker/access-key.txt && sudo systemctl restart deck-tracker
```

## What happens on the server

- **App:** `/opt/deck-tracker`, with its own copy of Node. An existing Node is not touched. The previous version is kept
  for emergencies.
- **Data:** `/var/lib/deck-tracker`, readable only for the user `deck-tracker`. When you upload a collection, the
  previous one is kept as `previous.db`.
- **Service:** `deck-tracker`, starts with the server and restarts after a crash. It can only be reached through
  nginx.
- **nginx:** one new file, `/etc/nginx/conf.d/deck-tracker.conf`. nginx loads it only after checking it. If nginx
  rejects it, the file is removed again.
- **Certificate:** from Let's Encrypt through certbot, renews itself. If certbot is missing, it is installed.

Messages of the app: `sudo journalctl -u deck-tracker -n 50`

## Remove it again

Save your collection first with `npm run server backup`. Then run this on the server:

```sh
sudo systemctl disable --now deck-tracker
sudo rm -r /etc/systemd/system/deck-tracker.service /etc/nginx/conf.d/deck-tracker.conf /opt/deck-tracker /var/lib/deck-tracker
sudo systemctl daemon-reload && sudo systemctl reload nginx
sudo userdel deck-tracker
```
