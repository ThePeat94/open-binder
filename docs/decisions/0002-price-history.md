# 0002: Price history

As of 23 December 2026

## Decision

- Source: with every card update, the server stores the prices for the day the Scryfall data is from. MTGJSON can add
  the 90 days before that, but never overwrites a day that the app has recorded itself.
- Storage: one row per printing with a packed list of price changes for each finish (`backend/internal/prices`).
- Display: a small SVG chart of its own (`frontend/src/features/prices/PriceChart.tsx`) instead of `@mantine/charts`.

## Comparison of the storage formats

Measured with all 101,852 printings that have a price. Half of the prices change every day.

| Format                   | 90 days | 1 year |
| ------------------------ | ------- | ------ |
| One table row per change | 120 MB  | 451 MB |
| Packed list per printing | 25 MB   | 72 MB  |

So there is no need to thin out old prices. The drawback is that SQL cannot query the prices directly. That is good
enough, because the app only ever needs a single printing or your own cards: the value over time for one year and 5,052
entries takes about 0.1 seconds.

## Comparison of the charts

| Option                       | Additional JS (gzipped) | Assessment                                                                                                        |
| ---------------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `@mantine/charts` (Recharts) | 128 kB                  | more than React and the Mantine base together (80 kB), we would have to build gaps and keyboard support ourselves |
| Custom SVG                   | 3 kB                    | exactly the rules below, but it is code to maintain                                                               |

## Rules

- The value over time shows the cards of today's collection at earlier prices, not the cards you had back then. So the
  curve shows price changes and not purchases. The interface has to say so.
- The price of the finish counts (Normal, Foil, Etched). Cards without a current price are left out, so the curve ends
  at the value that the collection shows. If only an earlier day has no price, the next known one is used.
- Gains and losses are compared per copy, with the recorded day that is closest to the chosen period.
- Days without data are dotted in the chart. The axis covers at least 40% of the highest price, so that small changes
  look small.

## When to reconsider

If a chart is needed that is neither a line over time nor a ring like the one for the shares of the collections
(`frontend/src/features/collections/ShareRing.tsx`, custom SVG as well), or if the prices of all cards have to be
evaluated at once.
