# Architecture

Deck Tracker is one Node process with one SQLite file. It serves a React app and a JSON API, and it loads the card data
from Scryfall. This page shows the parts and where to find them. The [decisions](decisions/) explain the reasons.

```mermaid
flowchart LR
  app["Browser app<br>React, image search, Tesseract"]
  subgraph host["Your computer or your server"]
    proxy["nginx or Caddy<br>only on a server"]
    server["Fastify server<br>Node"]
    db[("SQLite file<br>cards.db")]
  end
  scryfall["Scryfall"]
  mtgjson["MTGJSON"]

  app -- "at home" --> server
  app -- "on the internet" --> proxy --> server
  server <--> db
  scryfall -- "card data, prices, pictures to read" --> server
  mtgjson -- "older prices, on request" --> server
  scryfall -- "card pictures to show" --> app
```

## Frontend

`web/` is a React app with Mantine, built by Vite into `dist/`. `web/router.tsx` lists all pages. Search, filters,
sorting and the open card are part of the URL. Zod checks them, and a wrong value falls back to the default.

- `web/features/` has one folder per feature. All pages except the start page load when they are needed.
- `web/api/` holds all requests, built on TanStack Query. After a change, the data it can affect is loaded again,
  which is usually all of it, because counts and values appear in many places.
- `web/components/` holds what several features use. Texts are in a `messages.ts` in each folder, in English and German
  ([decision 0004](decisions/0004-interface-languages.md)).
- `web/styles.css` has all colors, and `web/theme.ts` the fonts and the defaults for Mantine
  ([decision 0005](decisions/0005-look.md)).

The app does not work offline. The service worker (`web/public/sw.js`) only shows a page that says so.

## Backend

Node runs the TypeScript in `server/` directly, without a build step. `server/main.ts` starts everything, and
`server/app.ts` puts the Fastify app together. The routes in `server/routes/` are thin and call functions that work on
the database with plain SQL.

Three jobs take longer than a request: loading the cards (`server/import.ts`), adding older prices
(`server/backfill.ts`) and reading the card pictures (`server/scan/artworks.ts`). `POST` starts a job, `GET` returns its
status, and the interface asks twice a second while it runs. The user starts the first import and the first reading of
the pictures. After that, the server checks once an hour whether there is card data from a newer day, loads it and reads
the pictures of new cards.

## Shared code

`shared/` is used by both sides: the types and Zod schemas of the API, the search parser, the deck rules and statistics,
the parser for deck lists, the fingerprint of a card picture and the messages of the server. The filters and the search
bar edit the same text, and the server turns it into SQL with the same parser (`server/conditions.ts`).

## Persistence

All card data and personal data is in one file, `data/cards.db`, opened with `node:sqlite`.

| Kind             | Tables                                                                   |
| ---------------- | ------------------------------------------------------------------------ |
| Common card data | `cards`, `sets`, `price_days`, `price_history`, `artwork_hashes`, `meta` |
| Personal data    | `collections`, `entries`, `tags`, `card_tags`, `decks`, `deck_cards`     |

- **Migrations** are a list of SQL texts in `server/db.ts` and run when the server starts. New ones are appended and
  existing ones are never edited, because `user_version` in the file only counts how many have run.
- **Card updates** first go into a second table and are refused if they have fewer than half as many cards as before.
  Cards in a collection or a deck stay, even if Scryfall drops them.
- **Prices** are one row per printing with a packed list of changes for each finish: days since the last change and the
  difference in cents, about two bytes per change ([decision 0002](decisions/0002-price-history.md)). `price_days` lists
  the recorded days and their source.
- **Backups** are copies made with `VACUUM INTO` (`server/copyDb.ts`), which is safe while the app is running. They do
  not run by themselves. `server/backup.ts` packs such a copy into one file and brings it back.

Collections and decks are independent. A deck lists cards by name and printing, whether they are in a collection or not,
and only the count of owned and missing cards connects the two. A cover is a printing chosen by the user. Without one,
the server takes the commander or the most valuable card (`server/cover.ts`).

## Scanner

| Browser (`web/features/scan/`)                                 | Server (`server/scan/`)                                     |
| -------------------------------------------------------------- | ----------------------------------------------------------- |
| Finds the card in the camera image and calculates fingerprints | Has read every card picture once and keeps the fingerprints |
| Reads the small print with Tesseract                           | Returns the most similar cards with their printings         |
| Chooses the printing and asks if the card is unclear           | Delivers the files for Tesseract                            |

Finding the card runs in a web worker, so the camera image does not stutter. Only fingerprints are sent to the server,
never the photo. [Decision 0003](decisions/0003-card-scanner.md) has the thresholds and measurements.

## Outside sources

- **Scryfall:** one file with all cards and their current prices, loaded once a day, the list of sets that says which ones
  belong together (`server/releases.ts`), and the small card pictures that the server reads for the scanner. The daily
  file has no names in other languages, so the server asks for each one when a scanned card needs it, and keeps it
  (`server/localNames.ts`). The browser loads the pictures it shows directly from Scryfall.
- **MTGJSON:** Cardmarket prices of the last 90 days, only on request. Days that the app has recorded itself stay as
  they are.

## Running at home and on a server

| Start                     | Reachable from                            | Access key        |
| ------------------------- | ----------------------------------------- | ----------------- |
| `npm start`               | this computer, port 4600                  | no                |
| `npm run phone`           | also the home network, HTTPS on port 4643 | only on port 4643 |
| `server/main.ts --hosted` | the internet, through a proxy with HTTPS  | yes               |

At home, the app creates its own certificate (`server/certificates.ts`). On a server, `deploy/server.sh` sends the built
app over SSH, and `deploy/remote.sh` sets up nginx, a certificate from Let's Encrypt and a systemd service. If a new
version does not start, the previous one runs again. [On your own server](server.md) has the steps.

With Docker, `compose.yaml` starts the app and, unless there is already a proxy, Caddy for HTTPS
([with Docker](docker.md)). A hosted app only listens on `127.0.0.1`. In the container, `LISTEN_ADDRESS` opens it to the
network between the containers, and Docker publishes its port only on the server itself.

The link with the key sets a cookie that is valid for a year (`server/access.ts`). The server refuses changes that come
from other sites.

## Limits

- **One process:** `node:sqlite` works synchronously, so a slow query holds up all other requests. The fingerprints and
  the status of the jobs are in memory, so a second process would not know about them.
- **One access key for all:** whoever has the link sees and changes the same collection.
- **No accounts yet:** there is a [concept](concepts/accounts-and-profiles.md) for them. Before that, the backend
  [moves to Go and PostgreSQL](concepts/go-backend.md).
