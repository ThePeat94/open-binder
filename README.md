# Deck Tracker

A self-hosted web app for Magic: The Gathering collections. Hold a card in front of the phone camera, and it lands in your
collection. Search all 111,000 printings, build decks, see which cards are missing and how prices move.

It runs on your own computer or server, needs no account and keeps everything in one SQLite file. The interface is in
English, with German as a choice. The [guide](docs/guide.md) explains how to use the app.

![A Modern deck with card groups, missing cards, mana curve and colors](docs/images/deck.webp)

<table>
  <tr>
    <td width="33%"><img src="docs/images/scanner.webp" alt="The scanner fills the phone screen and draws an outline around every card it has found"></td>
    <td width="33%"><img src="docs/images/collection-phone.webp" alt="The value of the collection over the last 90 days"></td>
    <td width="33%"><img src="docs/images/deck-phone.webp" alt="Deck statistics on the phone"></td>
  </tr>
</table>

The collection and its price history are made up for these pictures. The cards in the scanner are computer-made, like
all cards in the scanner tests.

## What it does

- **Scan** cards with the phone camera or from a photo. If the app is unsure, it asks instead of guessing the card.
- **Search** with Scryfall syntax (`t:goblin c:r mv<=2`) or with filters. Both edit the same text, so they never disagree.
- **Collect** in any number of collections, with tags, condition, language and foil.
- **Bring your cards along** from ManaBox, Moxfield, Archidekt and other apps. Binders become collections, importing the
  same file again adds only what is missing, and one tap takes it back. Export as CSV.
- **Build decks** with rule checks per format, statistics, import from Arena, Moxfield and MTGO lists, and a shopping list
  of the missing cards.
- **Install it** on the phone as an app. While scanning, the camera fills the whole screen.
- **Follow prices** per printing and for the whole collection, recorded once a day.

![Search results for cheap red goblins, with the matching filters set](docs/images/search.webp)

## Getting started

**On your computer**, with Node 24 or newer:

```sh
npm ci
npm start        # on this computer: http://localhost:4600
npm run phone    # on the phone too: scan the QR code in the terminal
```

**With Docker**, on a server with a domain. The app gets a certificate by itself, or works behind the reverse proxy that
you already have. [All steps](docs/docker.md)

```sh
printf 'DOMAIN=cards.example.com\nCOMPOSE_PROFILES=https\n' > .env
docker compose up -d
docker compose exec deck-tracker node server/link.ts    # the link that connects your phone
```

**On a server with nginx**, next to other sites. Your computer does the work over SSH. [All steps](docs/server.md)

```sh
npm run server setup name@server cards.example.com
```

Then click **Load all cards** once to download the card data. For the scanner, click **Read card pictures** once on the
scan page.

## How the scanner recognizes a card

```mermaid
flowchart LR
  subgraph Browser
    A[Camera image] --> B[Find cards by their edges]
    B --> C[256-bit fingerprint of the artwork]
    F[Read number, set and language]
    G[Exact printing]
  end
  subgraph Server
    D[Closest known artwork]
  end
  C --> D --> F --> G
```

The server reads every card picture once and keeps only a 256-bit perceptual hash of the artwork. A camera image is hashed
the same way, and the card with the fewest different bits wins. There is no model trained on cards. Only the small
print goes through text recognition (Tesseract), which runs in the browser. Photos never leave your network.

Cards can lie anywhere in the camera image, also several at once, and each one counts once as long as it can be seen.

The limits are chosen so that a wrong card is worse than a question. Measured on 1,080 computer-made photos that were
not used for tuning, against 50,000 computer-made artworks:

| Right card, added by itself after one image | easy  | medium | hard  |
| ------------------------------------------- | ----- | ------ | ----- |
| Held into the middle                        | 97.5% | 98.3%  | 93.3% |
| Anywhere on a table full of other things    | 92.5% | 90.8%  | 90.0% |
| Among other cards                           | 95.0% | 86.7%  | 84.2% |

No wrong card was added.

**These numbers do not say how well real cards work.** That test is still open, and so are iPhones, sleeves and foils.
`npm run scan:measure` repeats the measurement, [decision 0003](docs/decisions/0003-card-scanner.md) lists its limits.

## Design decisions

- **Few moving parts.** Node runs the TypeScript directly and brings SQLite along, so there is no build step for the server
  and no database to install.
- **One schema for both sides.** Zod schemas, the search parser and the deck rules live in `shared/` and are used by the
  server and the interface.
- **Prices as packed lists.** One row per printing instead of one per change: 72 MB instead of 451 MB for a year of
  prices. [Decision 0002](docs/decisions/0002-price-history.md)
- **A small chart of its own.** 3 kB instead of 128 kB for the chart package, with visible gaps where data is missing.
- **Mantine as the UI toolkit**, picked after measuring four toolkits with the same ten components.
  [Decision 0001](docs/decisions/0001-frontend-stack.md)

[Architecture](docs/architecture.md) explains on one page how the parts work together. There is also a
[concept for accounts and profiles](docs/concepts/accounts-and-profiles.md), which is not built yet.

## Built with AI

The code, tests and documents were written by Claude Code. A person set the goals, tried the app on a phone and
corrected the course. All five parts of the app date from 23 December 2026.

- **Parallel work:** decks, prices and the scanner were built by three agents at the same time, each in its own git worktree.
  A main session planned, reviewed and merged.
- **Commits that stand alone:** every commit is one finished change. The main branch only moves when lint, types, unit tests
  and browser tests in desktop and phone size pass. That rule came after it had once moved with failing browser tests.
- **Real data finds what tests miss:** the lookup of owned cards took 28 seconds with the full card database and takes
  about 0.15 now. Some cards seemed to cost 2 cents, because one old set has placeholder prices.
- **Measurements need checking too:** a scanner test with "new" photos silently used the old ones, because its threads
  ignored the arguments. The table above comes from the corrected run.

## Development

| Command                | Purpose                                                                       |
| ---------------------- | ----------------------------------------------------------------------------- |
| `npm run dev`          | Server and interface with live reload on http://localhost:4601                |
| `npm run check`        | Lint, types and unit tests                                                    |
| `npm run e2e`          | Browser tests for desktop and phone (`CHROMIUM_PATH` for an existing browser) |
| `npm run format`       | Format the code                                                               |
| `npm run scan:measure` | Measure the scanner with computer-made photos, takes a few minutes            |

`make` lists short forms for all commands, such as `make phone` or `make deploy`.

`PORT`, `PHONE_PORT` and `DB_PATH` can be set as environment variables. Without `npm run phone`, only this computer can
reach the server. `LISTEN_ADDRESS` changes that for `server/main.ts --hosted`, which always asks for the access key.

- `shared/`: API types, search parser, deck rules and fingerprints
- `server/`: Fastify, SQLite, imports from Scryfall and MTGJSON
- `web/`: React, one folder per feature in `web/features/`
- `e2e/`: Playwright tests with their own test server
- `bench/scan/`: computer-made cards and photos for measuring the scanner

To change the database, append a migration to `MIGRATIONS` in `server/db.ts` and never edit an existing one.

## License

The code is under the [MIT license](LICENSE). It does not cover what others have made:

- **Magic: The Gathering:** card texts, card pictures and mana symbols belong to Wizards of the Coast. This app is
  unofficial fan content under the Fan Content Policy, not approved or endorsed by Wizards of the Coast.
- **Card data, pictures and prices** come from [Scryfall](https://scryfall.com), older prices on request from
  [MTGJSON](https://mtgjson.com). They are not part of this repo, and the terms of these services apply.
- **Packages and fonts** keep their own licenses. The build collects those of the interface in `dist/licenses.md`.
