# Open Binder

A self-hosted collection tracker for Magic: The Gathering. Hold cards in front of the phone camera, and they land in
your collection. Give every binder and box its own color and cover, follow what your cards are worth, and see which ones
are still missing from a set.

It runs on your own computer or server, needs no account and keeps everything in your own database. The interface is in
English, with German as a choice. The [guide](docs/guide.md) explains how to use the app.

![The start page with the value of the collection, the newest cards, collections and decks](docs/images/home.webp)

<table>
  <tr>
    <td width="33%"><img src="docs/images/scanner.webp" alt="The scanner has recognized three cards on a table and outlined each of them"></td>
    <td width="33%"><img src="docs/images/collection-phone.webp" alt="A collection on the phone with its cover, note and cards"></td>
    <td width="33%"><img src="docs/images/sets-phone.webp" alt="Sets on the phone, with how many of their cards are in the collection"></td>
  </tr>
</table>

The collection and its price history are made up for these pictures. So are the landscapes on the cards: the app itself
shows the real card pictures.

## What it does

- **Scan** cards with the phone camera, several at once and anywhere in the image. If the app is unsure, it asks instead
  of guessing the card. A sound tells you when a card is worth more.
- **Organize your collection** in binders and boxes with colors, covers, notes and tags. Sort them by color, type or set,
  and move, tag or copy many cards in one go.
- **Leaf through your binders** on the screen, with as many pockets per page and in the same order as the real ones.
- **Watch it grow:** the number of cards and their value over time, for everything or for one binder, and the price of
  every printing, recorded once a day.
- **Complete sets.** The app shows what you own from every set and which cards are missing, also as a binder with gaps.
- **Bring your cards along** from ManaBox, Moxfield, Archidekt and other apps. Binders become collections, importing the
  same file again adds only what is missing, and one tap takes it back. Export as CSV.
- **Search** all 111,000 printings with Scryfall syntax (`t:goblin c:r mv<=2`) or with filters. Both edit the same text,
  so they never disagree.
- **Build decks on the side,** from any card, whether you own it or not: rule checks per format, statistics, and lists
  from Arena, Moxfield and MTGO. If you want, the app compares them with your collection and lists what is missing.
- **Install it** on the phone as an app.

![A collection as an open binder with three by three pockets per page, while a page is turned](docs/images/binder.webp)

<table>
  <tr>
    <td width="50%"><img src="docs/images/collections.webp" alt="Collections as tiles with their colors, their shares, and value and number of cards over time, in the light design"></td>
    <td width="50%"><img src="docs/images/deck.webp" alt="A Modern deck with its cards by type, mana curve and colors"></td>
  </tr>
</table>

![Search results for cheap red goblins, with the matching filters set](docs/images/search.webp)

## Getting started

**With Docker**, at home or on a server with a domain, without cloning or building anything. On a server, the app gets a
certificate by itself or works behind the reverse proxy that you already have. [All steps](docs/docker.md)

```sh
curl -O https://raw.githubusercontent.com/ThePeat94/open-binder/main/compose.yaml
echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)" > .env
docker compose up -d --wait
docker compose exec api /deck-tracker link    # the link that opens the app: http://localhost:4600
```

**With Go, Node and Docker** for the database, for the phone on your Wi-Fi and for changing the code:

```sh
make install
make start    # on this computer: http://localhost:4600
make phone    # on the phone too: scan the QR code in the terminal
```

**On a server with nginx**, next to other sites. Your computer does the work over SSH. [All steps](docs/server.md)

```sh
make setup host=name@server domain=cards.example.com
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
print goes through text recognition (Tesseract), which runs in the browser. Camera images never leave your network.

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
`make measure` repeats the measurement, [decision 0003](docs/decisions/0003-card-scanner.md) lists its limits.

## Design decisions

- **Few moving parts.** The backend is one Go program with the standard library for HTTP and plain SQL for PostgreSQL.
  It replaced a Node server with SQLite. [Decision 0006](docs/decisions/0006-go-and-postgresql.md)
- **Interface and backend apart.** A web server delivers the interface, and the Go program only answers requests for
  data. Each has its own image and its own deploy command, and an interface that is updated never restarts the backend.
- **Same examples for both sides.** The browser and the server both read the search text and calculate fingerprints of
  pictures. The tests in TypeScript and in Go use the same examples from `examples/`, so that the two versions
  cannot drift apart.
- **Prices as packed lists.** One row per printing instead of one per change: 72 MB instead of 451 MB for a year of
  prices. [Decision 0002](docs/decisions/0002-price-history.md)
- **A small chart of its own.** 3 kB instead of 128 kB for the chart package, with visible gaps where data is missing.
- **Mantine as the UI toolkit**, picked after measuring four toolkits with the same ten components.
  [Decision 0001](docs/decisions/0001-frontend-stack.md)
- **Color comes from the cards.** The interface is graphite with teal for actions, and each collection has a color of its
  own. [Decision 0005](docs/decisions/0005-look.md)

[Architecture](docs/architecture.md) explains on one page how the parts work together. Planned but not built yet:
[accounts and profiles](docs/concepts/accounts-and-profiles.md).

## Built with AI

The code, tests and documents were written by Claude Code. A person set the goals, tried the app on a phone and
corrected the course. The five parts of the app date from 23 December 2026, the look of today from 29 December.

- **Parallel work:** decks, prices and the scanner were built by three agents at the same time, each in its own git
  worktree. Four agents later rebuilt collections, decks, the card search and the scanner in one night. A main session
  planned, reviewed and merged.
- **Commits that stand alone:** every commit is one finished change. The main branch only moves when lint, types, unit tests
  and browser tests in desktop and phone size pass. That rule came after it had once moved with failing browser tests.
- **Real data finds what tests miss:** the lookup of owned cards took 28 seconds with the full card database and takes
  about 0.15 now. Some cards seemed to cost 2 cents, because one old set has placeholder prices.
- **Measurements need checking too:** a scanner test with "new" photos silently used the old ones, because its threads
  ignored the arguments. The table above comes from the corrected run.

## Development

| Command                | Purpose                                                                              |
| ---------------------- | ------------------------------------------------------------------------------------ |
| `make dev`             | Interface with live reload on http://localhost:4601. Start again after changes in Go |
| `make check`           | Style, types and unit tests of both sides                                            |
| `make e2e`             | Browser tests for desktop and phone (`CHROMIUM_PATH` for an existing browser)        |
| `make format`          | Format the code                                                                      |
| `make measure`         | Measure the scanner with computer-made photos, takes a few minutes                   |

`make` lists all commands. They start PostgreSQL in Docker on port 5460 when they need it. The same checks run on GitHub
for every change. There, the browser tests use nginx with the rules of the server instead of Vite, as
`NGINX_PATH=/usr/sbin/nginx make e2e` does on Linux.

`backend/internal/config` lists the environment variables of the program. Only `DATABASE_URL` is required. Only this
computer can reach the program. `LISTEN_ADDRESS` changes that for `serve --hosted`, which always asks for the access
key.

- `backend/`: Go program with one package per topic in `backend/internal/`
- `frontend/`: everything that needs Node
  - `src/`: React, one folder per feature in `src/features/`. `src/shared/` has the API types, the search parser, the
    fingerprints and the messages of the server
  - `e2e/`: Playwright tests
  - `bench/scan/`: computer-made cards and photos for measuring the scanner
- `examples/`: examples that the tests of both sides read
- `deploy/`: scripts for a server and the rules for nginx

To change the database, add a file to `backend/internal/store/migrations/` and never edit an existing one.

## License

The code is under the [MIT license](LICENSE). It does not cover what others have made:

- **Magic: The Gathering:** card texts, card pictures and mana symbols belong to Wizards of the Coast. This app is
  unofficial fan content under the Fan Content Policy, not approved or endorsed by Wizards of the Coast.
- **Card data, pictures and prices** come from [Scryfall](https://scryfall.com), older prices on request from
  [MTGJSON](https://mtgjson.com). They are not part of this repo, and the terms of these services apply.
- **Packages and fonts** keep their own licenses. The build collects those of the interface in
  `frontend/dist/licenses.md`.
