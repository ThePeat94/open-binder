# Deck Tracker

Verwaltet Magic-Karten: suchen, sammeln, Decks bauen, Preise verfolgen.

## Starten

Benötigt Node 24 oder neuer.

```sh
npm ci
npm start
```

Danach http://localhost:4600 öffnen und einmal **Alle Karten laden** klicken. Die Daten liegen in `data/cards.db`.

## Entwickeln

| Befehl           | Zweck                                                                               |
| ---------------- | ----------------------------------------------------------------------------------- |
| `npm run dev`    | Server und Oberfläche mit Live-Reload auf http://localhost:4601                     |
| `npm run check`  | Lint, Typen und Unit-Tests                                                          |
| `npm run e2e`    | Browser-Tests für Desktop und Handy (`CHROMIUM_PATH` für einen vorhandenen Browser) |
| `npm run format` | Code formatieren                                                                    |

`PORT`, `HOST` und `DB_PATH` lassen sich als Umgebungsvariablen setzen. Es gibt keine Anmeldung, deshalb ist der
Server ohne `HOST` nur auf dem eigenen Rechner erreichbar.

## Aufbau

- `shared/` – API-Typen und der Such-Parser, von Server und Oberfläche genutzt
- `server/` – Fastify, SQLite (in Node eingebaut), Import von Scryfall
- `web/` – React, ein Ordner je Feature unter `web/features/`
- `e2e/` – Playwright-Tests mit eigenem Testserver
- `docs/decisions/` – warum etwas so gebaut ist

Datenbank ändern: neue Migration ans Ende von `MIGRATIONS` in `server/db.ts` anhängen, bestehende nie ändern.

## Fahrplan

1. ✅ Kartendatenbank, Suche und Filter
2. Kollektionen, Tags und „Hab ich / Fehlt mir“
3. Deck Building mit Liste fehlender Karten
4. Price Charts
5. Scanner, dafür HTTPS und Installation auf dem Handy

---

Kartendaten und Bilder: [Scryfall](https://scryfall.com). Inoffizieller Fan-Inhalt nach der Fan Content Policy, nicht
von Wizards of the Coast genehmigt oder unterstützt.
