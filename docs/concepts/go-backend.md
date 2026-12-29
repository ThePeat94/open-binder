# Concept: a backend in Go with PostgreSQL

As of 29 December 2026. Decided: the backend moves to Go and PostgreSQL, and it does so before accounts are built.
Nothing of it is written yet. This page is the plan to read before the first line of code.

## Summary

- **Goal:** the same app with the same interface, but a Go program and a PostgreSQL database behind it.
- **The interface does not change.** Every address and every answer of the API stays as it is.
- **Both servers run side by side until they give the same answers.** Only then is the Node server removed.
- **Your cards move with one command** that reads the SQLite file and can be repeated.
- **Accounts come afterwards**, directly in Go, so that nobody writes them twice.

## What moves

| Part                                 | Today                        | Afterwards                                          |
| ------------------------------------ | ---------------------------- | --------------------------------------------------- |
| API, 5 groups of addresses           | Fastify                      | `net/http` from the standard library                |
| Database                             | `node:sqlite`, plain SQL     | PostgreSQL with `pgx`, plain SQL checked by `sqlc`  |
| Migrations                           | list in `server/db.ts`       | numbered SQL files with `goose`, inside the program |
| Search text to SQL                   | `shared/query.ts`            | the same rules in Go, see below                     |
| Loading cards, older prices          | jobs in the process          | goroutines, with a lock in the database             |
| Picture fingerprints, search in them | worker threads, memory       | goroutines, memory                                  |
| Type of what the API sends           | Zod schemas in `shared/`     | `openapi.yaml`, code for both sides is generated    |
| Delivery                             | Node and the TypeScript code | one program with the interface inside               |

The server has about 4,200 lines without tests. The search conditions, the price history and the deck import are the
difficult parts, the rest is mostly reading and writing rows.

## Rules that both sides need

The search parser, the deck rules, the deck list parser and the fingerprint exist once today and run in the browser and
on the server. With Go there are two versions, and they must not drift apart.

| Option                                | For                                 | Against                                      |
| ------------------------------------- | ----------------------------------- | -------------------------------------------- |
| **Same examples for both** (proposal) | simple, both sides stay normal code | every rule is written twice                  |
| Only on the server                    | one version                         | filters and deck checks wait for the network |
| Go as WebAssembly in the browser      | one version                         | large download, hard to debug                |

The examples are JSON files in `shared/examples/`: a search text and the terms it means, a deck and its violations, a
picture and its fingerprint. The tests in TypeScript and in Go read the same files. Today's tests become these files
first, which is useful even without Go.

Deck statistics stay in the browser alone. The parser for deck lists moves to the server alone, if the preview while
typing is fast enough that way.

## Database

- **Personal data** gets the same tables with real foreign keys, `timestamptz` and `text[]` for the labels of a deck.
  `user_id` is part of them from the start, with one user. Adding it later was the riskiest step of the
  [concept for accounts](accounts-and-profiles.md).
- **Card data** stays replaceable: a new day is loaded into a second table and swapped in one transaction.
- **Price history** keeps its packed format (`bytea`), because one row per change would be six times as large
  ([decision 0002](../decisions/0002-price-history.md)).
- **Search in names and texts** uses a trigram index (`pg_trgm`), which finds parts of words as today.
- **Backup:** `pg_dump` of the personal data every night. Cards and fingerprints can be loaded again.

## How to know that it works

1. **The browser tests** run against both servers. They only know the interface.
2. **A comparison** sends the same several hundred requests to both servers with the same data and shows every
   difference in the answers. It includes searches, sorting, prices and imports.
3. **The times** of today are the limit: no request may take longer than before with all 111,000 printings.

## Order

Each step is finished on its own. Until step 6, the Node server is the one in use.

1. **Examples:** turn the tests of the shared rules into files that both languages read.
2. **Contract:** write `openapi.yaml` and generate the types of the interface from it.
3. **Skeleton:** Go program, access key, migrations, delivery of the interface, checks on GitHub Actions.
4. **Cards:** load the cards, search, sets, prices, fingerprints.
5. **Collections and decks:** all changes, imports and exports, then the comparison without differences.
6. **Move:** command for the SQLite file, new way to deploy, then remove `server/`.

The safest way back is the old SQLite file. The command only reads it, and the previous version still starts with it.

## What gets worse

- **At home the app needs a database.** `npm start` alone is no longer enough. With Docker it is
  `docker compose up`, which starts both.
- **Two languages:** the shared rules exist twice, see above.
- **More to operate on the server:** PostgreSQL needs its own updates, memory and backups. One PostgreSQL can serve
  several projects on the same server, each with its own database and user.

## Open question

**Is Docker fine for using the app at home?** Proposal: yes. The alternative is a second version of all database
functions for SQLite, and that would double the work for good.
