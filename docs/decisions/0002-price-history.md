# 0002: Preisverlauf

Stand: 23.12.2026

## Entscheidung

- Quelle: Bei jedem Karten-Update speichert der Server die Preise des Tages, von dem die Scryfall-Daten sind. MTGJSON
  kann die 90 Tage davor nachliefern, überschreibt aber nie einen selbst gespeicherten Tag.
- Speicher: eine Zeile pro Druck mit einer gepackten Liste von Preisänderungen je Ausführung (`server/priceSeries.ts`).
- Anzeige: eigenes kleines SVG-Diagramm (`web/features/prices/PriceChart.tsx`) statt `@mantine/charts`.

## Vergleich der Speicherformen

Gemessen mit allen 101.852 Drucken, die einen Preis haben. Die Hälfte der Preise ändert sich jeden Tag.

| Form                            | 90 Tage | 1 Jahr |
| ------------------------------- | ------- | ------ |
| Eine Tabellenzeile pro Änderung | 120 MB  | 451 MB |
| Gepackte Liste pro Druck        | 25 MB   | 72 MB  |

Alte Preise auszudünnen lohnt sich damit nicht. Dafür lassen sich die Preise nicht direkt mit SQL abfragen. Das reicht,
weil immer nur ein Druck oder die eigenen Karten gebraucht werden: Der Wertverlauf über ein Jahr für 5.052 Einträge
dauert rund 0,1 Sekunden.

## Vergleich der Diagramme

| Weg                          | Zusätzliches JS (gzip) | Einschätzung                                                                                |
| ---------------------------- | ---------------------- | ------------------------------------------------------------------------------------------- |
| `@mantine/charts` (Recharts) | 128 kB                 | mehr als React und die Mantine-Grundlage zusammen (80 kB), Lücken und Tastatur selbst bauen |
| Eigenes SVG                  | 3 kB                   | genau die Regeln unten, dafür eigener Code                                                  |

## Regeln

- Der Wertverlauf zeigt die Karten der heutigen Sammlung zu früheren Preisen, nicht den damaligen Bestand. So zeigt die
  Kurve Preisänderungen und keine Käufe. Die Oberfläche muss das dazuschreiben.
- Es zählt der Preis der Ausführung (Normal, Foil, Etched). Karten ohne aktuellen Preis zählen nicht mit, deshalb endet
  die Kurve beim Wert, der auch in der Kollektion steht. Fehlt nur an einem früheren Tag ein Preis, gilt der nächste
  bekannte.
- Gewinner und Verlierer werden pro Exemplar verglichen, mit dem gespeicherten Tag, der dem Zeitraum am nächsten liegt.
- Tage ohne Daten sind im Diagramm gepunktet. Die Achse umfasst mindestens 40 % des höchsten Preises, damit kleine
  Änderungen klein aussehen.

## Wann neu bewerten

Wenn ein Diagramm gebraucht wird, das keine Linie über die Zeit ist, oder wenn Preise aller Karten auf einmal
ausgewertet werden sollen.
