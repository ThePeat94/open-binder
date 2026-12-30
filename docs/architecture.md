# Architecture

Open Binder has two parts that are built and updated on their own: the interface, a React app that a web server
delivers as files, and a Go program with a JSON API. The program keeps everything in a PostgreSQL database and loads the
card data from Scryfall. This page shows the parts and where to find them. The [decisions](decisions/) explain the
reasons.

The app was first called Deck Tracker. The program, the database and the folders on a server still have the name
`deck-tracker`, so that an update does not have to move them.

```mermaid
flowchart LR
  app["Browser app<br>React, image search, Tesseract"]
  subgraph host["Your computer or your server"]
    web["Web server<br>Caddy, at home Vite"]
    files["Built interface"]
    server["Go program"]
    db[("PostgreSQL")]
  end
  scryfall["Scryfall"]
  mtgjson["MTGJSON"]

  app --> web
  web --> files
  web -- "/api/" --> server
  server <--> db
  scryfall -- "card data, prices, pictures to read" --> server
  mtgjson -- "older prices, on request" --> server
  scryfall -- "card pictures to show" --> app
```

## Frontend

`frontend/` has everything that needs Node: the React app with Mantine in `src/`, the browser tests in `e2e/`, and the
measurement of the scanner in `bench/`. Vite builds the app into `frontend/dist/`. `src/router.tsx` lists all pages.
Search, filters, sorting and the open card are part of the URL. Zod checks them, and a wrong value falls back to the
default.

- `src/features/` has one folder per feature. All pages except the start page load when they are needed.
- `src/api/` holds all requests, built on TanStack Query. After a change, the data it can affect is loaded again, which
  is usually all of it, because counts and values appear in many places.
  No request waits forever: `request.ts` ends it after 10 seconds, or later for files, whole collections and what waits
  for Scryfall.
- `src/components/` holds what several features use. Texts are in a `messages.ts` in each folder, in English and German
  ([decision 0004](decisions/0004-interface-languages.md)).
- `src/styles.css` has all colors, and `src/theme.ts` the fonts and the defaults for Mantine
  ([decision 0005](decisions/0005-look.md)).

The app does not work offline. The service worker (`frontend/public/sw.js`) only shows a page that says so.

The interface is only code and needs no key. When the API answers that it does not know the device,
`frontend/src/features/connect` asks for the key. The link with the key does the same without typing. Its key is behind
`#key=`, which browsers never send, so it gets into the log of no web server. The interface takes it out of the address
before it shows anything, and the back button does not bring it back. The browser may still list the address of the link
in its history. Older links with `?key=` keep working.

## Backend

The program only answers addresses under `/api/`. `backend/cmd/deck-tracker` starts it and has a few more commands, for
example to show the link. `backend/internal/httpapi` has all routes. They are thin and call the package of their topic,
such as `cards`, `collections` or `decks`, which works on the database with plain SQL.

Three jobs take longer than a request: loading the cards (`internal/cards`), adding older prices (`internal/prices`) and
reading the card pictures (`internal/scan`). `POST` starts a job, `GET` returns its status, and the interface asks twice
a second while it runs. The user starts the first import and the first reading of the pictures. After that, the server
checks once an hour whether there is card data from a newer day, loads it and reads the pictures of new cards.

`internal/metrics` counts requests, jobs and scans for monitoring tools. The log only has events that help to find a
problem ([decision 0007](decisions/0007-logs-and-metrics.md)).

## Shared code

`frontend/src/shared/` has what the interface knows about the server: the types of the API, the search parser, the
fingerprint of a card picture, the text of a deck list and the messages of the server. The server checks all input
itself. It also checks decks, calculates their statistics and reads lists of cards, and the interface shows the results.

Some rules exist twice, in TypeScript and in Go: the search text, the fingerprint, the type that a card is listed under,
the values that an entry can have and the color of a new collection. The tests of both sides read the same examples from
`examples/`, so a rule that changes on one side only fails there. The filters and the search bar edit the same text, and
the server turns it into SQL.

## Changing the API

The two parts can have different versions for a while, because an app that is open keeps the old interface until it is
loaded again. So the program always has to understand the interface from before:

- **Add first:** an interface that does not know a new address or field ignores it. A new field in a request is optional
  at first.
- **Remove later:** what the interface no longer uses stays in the API for at least one more version. Renaming is adding
  and removing.
- **Never change a meaning:** a field with another unit or type gets a new name.

## Persistence

All card data and personal data is in one PostgreSQL database.

| Kind             | Tables                                                                                                      |
| ---------------- | ----------------------------------------------------------------------------------------------------------- |
| Common card data | `cards`, `sets`, `local_names`, `price_days`, `price_history`, `artwork_hashes`, `meta`                     |
| Personal data    | `collections`, `entries`, `collection_days`, `binders`, `piles`, `tags`, `card_tags`, `decks`, `deck_cards` |

- **Migrations** are SQL files in `backend/internal/store/migrations` and run when the program starts. New ones are
  added and existing ones are never edited, because the database remembers which files have run.
- **Changes** by the user run one after the other, each in its own transaction (`store.Change`). So a change can read
  something and rely on it while it writes.
- **Piles** are cards that a device adds together. It makes up an ID and sends them with `PUT /api/piles/{id}`. The
  program stores the cards and the ID in one transaction, and a known ID adds nothing. So a device that got no answer can
  send the same pile again. `DELETE` takes out these cards, also only once. The IDs are deleted after a year.
- **Prepared columns:** the price of a card, its number, its power and toughness as numbers, its rules text without
  reminders and its rank among the printings of the same card are columns that are worked out when a card is stored.
  Searches then only compare them.
- **Card updates** first go into a second table and are refused if they have fewer than half as many cards as before.
  Cards in a collection or a deck stay, even if Scryfall drops them.
- **Prices** are one row per printing with a packed list of changes for each finish: days since the last change and the
  difference in cents, about two bytes per change ([decision 0002](decisions/0002-price-history.md)). `price_days` lists
  the recorded days and their source.
- **Number of cards over time:** `collection_days` has the change per collection and day (in UTC, like the prices). A
  trigger counts every change of `entries` on the day it happens, so no code can forget it. Only an import with dates
  moves its cards to an earlier day. Rows of deleted collections stay, because their cards were part of the total.
- **Backups** are made with `pg_dump` while the app is running ([how](docker.md#save-the-collection-and-bring-it-back)).

Collections and decks are independent. A deck lists cards by name and printing, whether they are in a collection or not,
and only the count of owned and missing cards connects the two. A cover is a printing chosen by the user. Without one,
the server takes the commander or the most valuable card.

## Scanner

| Browser (`frontend/src/features/scan/`)                        | Server (`backend/internal/scan`)                            |
| -------------------------------------------------------------- | ----------------------------------------------------------- |
| Finds the card in the camera image and calculates fingerprints | Has read every card picture once and keeps the fingerprints |
| Reads the small print with Tesseract                           | Returns the most similar cards with their printings         |
| Chooses the printing and asks if the card is unclear           |                                                             |

Finding the card runs in a web worker, so the camera image does not stutter. Only fingerprints are sent to the server,
never the photo. The files for Tesseract belong to the interface, under `/ocr/`. [Decision
0003](decisions/0003-card-scanner.md) has the thresholds and measurements.

`session.ts` keeps the list of scanned cards in the storage of the browser (`localStorage`). A lock (Web Locks) lets the
windows of the app change it one after the other, and a card only counts when it could be stored. **Add to a
collection** moves the cards from the list into a pile with a random ID, which is stored too and never changes any more.
It is deleted when the server has answered. If the server refuses it, for example because the collection is gone, its
cards return to the list. Undo works the same way in the other direction (`usePiles.ts`).

The sounds of the scanner are in `frontend/src/features/scan/sounds/`. `choice.ts` has the ranges of value and decides
which sound a card gets, `sounds.ts` and `materials.ts` describe how each one is struck. There are no sound files: the
browser calculates the sounds once when the scanner opens, so that playing them takes no time from the camera.

## Outside sources

- **Scryfall:** one file with all cards and their current prices, loaded once a day, the list of sets that says which
  ones belong together, and the small card pictures that the server reads for the scanner. The daily file has no names
  in other languages, so the server asks for each one when a scanned card needs it, and keeps it. The browser loads the
  pictures it shows directly from Scryfall.
- **MTGJSON:** Cardmarket prices of the last 90 days, only on request. Days that the app has recorded itself stay as
  they are.

## Running at home and on a server

| Start               | Interface                                     | Program                         | Access key        |
| ------------------- | --------------------------------------------- | ------------------------------- | ----------------- |
| `make dev`          | Vite with live reload, port 4601              | port 4602                       | no                |
| `make start`        | `vite preview`, port 4600                     | port 4602                       | no                |
| `make phone`        | also for the home network, HTTPS on port 4643 | also port 4603                  | only on port 4643 |
| `docker compose up` | Caddy in a container, port 4600               | `serve --hosted` in a container | yes               |

Only the web server can be reached from outside. It passes `/api/` on to the program, which only listens on
`127.0.0.1`, or with Docker in the network between the containers.

**At home,** the program creates its own certificate for phones (`backend/internal/phone`), and
`vite.phone.config.ts` uses it.

**With Docker,** `compose.yaml` starts an image with Caddy and the interface, an image with the program, the database
and, unless there is already a proxy, a second Caddy for HTTPS ([with Docker](docker.md)). GitHub Actions publishes both
images after all checks on `main` have passed, with the commit as the version. `/api/version` and `/version.json` tell
without a key which one runs.

The rules for caching, compression, security headers and missing files are in `frontend/Caddyfile`. The browser tests
can run with it too (`frontend/e2e/caddy.ts`), as they do on GitHub.

The key, typed or in the link, sets a cookie that is valid for a year. The server refuses changes that come from other
sites. Without a key, the program only answers requests for `localhost` and `127.0.0.1`, not for other names of the
computer.

## Limits

- **One process:** the fingerprints and the status of the jobs are in memory, so a second process would not know about
  them.
- **One access key for all:** whoever has the link sees and changes the same collection.
- **No accounts yet:** there is a [concept](concepts/accounts-and-profiles.md) for them.
