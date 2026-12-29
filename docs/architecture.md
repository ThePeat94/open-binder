# Architecture

Deck Tracker is one Go program with a PostgreSQL database. It serves a React app and a JSON API, and it loads the card
data from Scryfall. This page shows the parts and where to find them. The [decisions](decisions/) explain the reasons.

```mermaid
flowchart LR
  app["Browser app<br>React, image search, Tesseract"]
  subgraph host["Your computer or your server"]
    proxy["nginx or Caddy<br>only on a server"]
    server["Go program"]
    db[("PostgreSQL")]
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

`backend/cmd/deck-tracker` starts everything and has a few more commands, for example to show the link or to move the
file of an earlier version. `backend/internal/httpapi` has all routes. They are thin and call the package of their
topic, such as `cards`, `collections` or `decks`, which works on the database with plain SQL.

Three jobs take longer than a request: loading the cards (`internal/cards`), adding older prices (`internal/prices`) and
reading the card pictures (`internal/scan`). `POST` starts a job, `GET` returns its status, and the interface asks twice
a second while it runs. The user starts the first import and the first reading of the pictures. After that, the server
checks once an hour whether there is card data from a newer day, loads it and reads the pictures of new cards.

## Shared code

`shared/` has what the interface knows about the server: the types of the API, the search parser, the fingerprint of a
card picture, the text of a deck list and the messages of the server. The server checks all input itself. It also checks
decks, calculates their statistics and reads lists of cards, and the interface shows the results.

Some rules exist twice, in TypeScript and in Go. For the search text, the fingerprint and the type that a card is listed
under, the tests of both sides read the same examples from `shared/examples/`, so a rule that changes on one side only
fails there. The filters and the search bar edit the same text, and the server turns it into SQL.

## Persistence

All card data and personal data is in one PostgreSQL database.

| Kind             | Tables                                                                                  |
| ---------------- | --------------------------------------------------------------------------------------- |
| Common card data | `cards`, `sets`, `local_names`, `price_days`, `price_history`, `artwork_hashes`, `meta` |
| Personal data    | `collections`, `entries`, `collection_days`, `tags`, `card_tags`, `decks`, `deck_cards` |

- **Migrations** are SQL files in `backend/internal/store/migrations` and run when the program starts. New ones are
  added and existing ones are never edited, because the database remembers which files have run.
- **Changes** by the user run one after the other, each in its own transaction (`store.Change`). So a change can read
  something and rely on it while it writes.
- **Prepared columns:** the price of a card, its number and its rank among the printings of the same card are columns
  that are worked out when a card is stored. Searches then only compare them.
- **Card updates** first go into a second table and are refused if they have fewer than half as many cards as before.
  Cards in a collection or a deck stay, even if Scryfall drops them.
- **Prices** are one row per printing with a packed list of changes for each finish: days since the last change and the
  difference in cents, about two bytes per change ([decision 0002](decisions/0002-price-history.md)). `price_days` lists
  the recorded days and their source.
- **Number of cards over time:** `collection_days` has the change per collection and day (in UTC, like the prices). A
  trigger counts every change of `entries` on the day it happens, so no code can forget it. Only an import with dates
  moves its cards to an earlier day. Rows of deleted collections stay, because their cards were part of the total.
- **Backups** are made with `pg_dump` while the app is running, on a server also every night by themselves.

Collections and decks are independent. A deck lists cards by name and printing, whether they are in a collection or not,
and only the count of owned and missing cards connects the two. A cover is a printing chosen by the user. Without one,
the server takes the commander or the most valuable card.

## Scanner

| Browser (`web/features/scan/`)                                 | Server (`backend/internal/scan`)                            |
| -------------------------------------------------------------- | ----------------------------------------------------------- |
| Finds the card in the camera image and calculates fingerprints | Has read every card picture once and keeps the fingerprints |
| Reads the small print with Tesseract                           | Returns the most similar cards with their printings         |
| Chooses the printing and asks if the card is unclear           | Delivers the files for Tesseract                            |

Finding the card runs in a web worker, so the camera image does not stutter. Only fingerprints are sent to the server,
never the photo. [Decision 0003](decisions/0003-card-scanner.md) has the thresholds and measurements.

## Outside sources

- **Scryfall:** one file with all cards and their current prices, loaded once a day, the list of sets that says which
  ones belong together, and the small card pictures that the server reads for the scanner. The daily file has no names
  in other languages, so the server asks for each one when a scanned card needs it, and keeps it. The browser loads the
  pictures it shows directly from Scryfall.
- **MTGJSON:** Cardmarket prices of the last 90 days, only on request. Days that the app has recorded itself stay as
  they are.

## Running at home and on a server

| Start                         | Reachable from                            | Access key        |
| ----------------------------- | ----------------------------------------- | ----------------- |
| `make start`                  | this computer, port 4600                  | no                |
| `make phone`                  | also the home network, HTTPS on port 4643 | only on port 4643 |
| `deck-tracker serve --hosted` | the internet, through a proxy with HTTPS  | yes               |

At home, the app creates its own certificate (`backend/internal/phone`). On a server, `deploy/server.sh` builds the
program on your computer and sends it over SSH. `deploy/remote.sh` sets up PostgreSQL, nginx, a certificate from Let's
Encrypt and the services for systemd. If a new version does not start, the previous one runs again. [On your own
server](server.md) has the steps.

With Docker, `compose.yaml` starts the app, its database and, unless there is already a proxy, Caddy for HTTPS ([with
Docker](docker.md)). A hosted app only listens on `127.0.0.1`. In the container, `LISTEN_ADDRESS` opens it to the
network between the containers, and Docker publishes its port only on the server itself.

The link with the key sets a cookie that is valid for a year. The server refuses changes that come from other sites.

## Limits

- **One process:** the fingerprints and the status of the jobs are in memory, so a second process would not know about
  them.
- **One access key for all:** whoever has the link sees and changes the same collection.
- **No accounts yet:** there is a [concept](concepts/accounts-and-profiles.md) for them.
