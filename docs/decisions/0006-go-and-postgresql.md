# 0006: Go and PostgreSQL

As of 29 December 2026

## Decision

The backend is a Go program with a PostgreSQL database. It replaces the Node server, which kept everything in one SQLite
file. The interface and every address and answer of the API stayed the same.

It happened before [accounts](../concepts/accounts-and-profiles.md) are built, so that nobody writes them twice. There
is no `user_id` in the database yet, because there is only one user. Accounts will add it.

## Reasons

- **Accounts need more than one connection.** `node:sqlite` works synchronously, so one slow query held up everyone.
- **One file to deliver.** The server needs no Node, no packages and no download during an update.
- **Work in the background** (loading cards, prices and card pictures) runs beside the requests, without splitting it
  into small steps by hand.

## Choices

| Part         | Choice                                                 | Instead of                                                                   |
| ------------ | ------------------------------------------------------ | ---------------------------------------------------------------------------- |
| Routes       | `net/http` from the standard library                   | a router, which would add nothing that is needed here                        |
| Database     | `pgx` with plain SQL                                   | an ORM, because the searches and prices are SQL anyway                       |
| Migrations   | numbered SQL files with `goose`, in the program        | a tool that has to be installed and started by itself                        |
| Shared rules | written twice, checked with the same examples          | Go as WebAssembly in the browser (large download) or a request per key press |
| Prices       | packed lists as before ([0002](0002-price-history.md)) | one row per change, which is six times as large                              |

Both sides read the search text, calculate the fingerprint of a picture and find the type that a card is listed under.
The examples for these rules are JSON files in `examples/`, and the tests in TypeScript and in Go read the same
ones. Checking decks and reading card lists only exist in Go, because the interface gets the results from the server.

## How we know that it does the same

The browser tests kept every expectation and pass against the Go program. Only their setup changed, because it used to
write into the SQLite file. A comparison sent the same 1,300 requests to both servers with the same data. The differences
left are intended, for example exact sums instead of 8900.210000000001.

The command `deck-tracker move` brought the old file into PostgreSQL. It read files of every earlier version, never
changed them, counted everything again at the end and changed nothing if a number differed. 111,000 printings took about
12 seconds. Once all files were moved, the command was removed on 29 December 2026.

## What got worse

- **At home, the app needs Docker,** because it needs a database. `npm start` alone was simpler.
- **Two languages:** the shared rules exist twice, and a change has to be made in both.
- **More to look after on the server:** PostgreSQL has its own updates, memory and backups.

## When to reconsider

If looking after the shared rules twice takes more time than the rest of the backend, or if nobody but one person at
home uses the app. SQLite was the better choice for that.
