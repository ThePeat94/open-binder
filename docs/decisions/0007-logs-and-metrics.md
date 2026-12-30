# 0007: Logs and metrics

As of 30 December 2026

## Decision

**Numbers are metrics, and the log is for events.** A line gets into the log only if somebody who looks for a problem
wants to read it. On a normal day, that is a handful of lines. Everything that is counted, such as requests, goes to
`/metrics` in the format of Prometheus, which most monitoring tools can read.

The app does not bring a monitoring tool. It writes its log to the standard output and offers its numbers. Who runs it
decides whether anything collects them.

## What gets into the log

| Event                                                          | Level   |
| -------------------------------------------------------------- | ------- |
| The program has started, with its version                      | `INFO`  |
| A job has loaded something new: which one, how much, how long  | `INFO`  |
| A job has failed, with the reason                              | `WARN`  |
| A request took longer than two seconds                         | `WARN`  |
| A request failed for a reason that the program does not expect | `ERROR` |
| A request made the program panic, with the stack               | `ERROR` |

Requests that worked leave no line, and neither do wrong input or an unknown card. The hourly look for new cards stays
silent when there are none. A log never contains the query of an address, because older links have the key in there.

Until now, a job that failed was only visible in the interface, and a panic nowhere at all.

## What is counted

- requests with their duration, by route and status
- runs of the jobs, and how old the card data is
- requests to Scryfall and MTGJSON, by status
- connections to the database, and how long requests wait for one
- photos of the scanner, by how sure it was, and how many bits they differ from the closest card. With that, real cards
  show whether the limits from [0003](0003-card-scanner.md) fit.

## Choices

- **An address of its own.** `METRICS_ADDRESS` is empty by default, and then nothing listens. The numbers are never on
  the port of the app, which a web server may show to the internet.
- **The route instead of the address,** for example `GET /api/cards/{id}`. Otherwise, every card would become a number
  of its own.
- **The client library of Prometheus** instead of a small writer of our own. It also shows memory and goroutines of the
  program.
- **No tracing.** One program with one database does not need it.

## When to reconsider

If the log cannot explain a problem that has really happened. Then the line that was missing gets added, not a line for
every request.
