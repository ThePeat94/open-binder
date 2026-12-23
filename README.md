# Deck Tracker

Verwaltet Magic-Karten: suchen, sammeln, Decks bauen, Preise verfolgen.

## Starten

Benötigt Node 24 oder neuer.

```sh
npm ci
npm start
```

Danach http://localhost:4600 öffnen und einmal **Alle Karten laden** klicken. Die Daten liegen in `data/cards.db`.
Solange der Server läuft, holt er danach einmal am Tag selbst neue Kartendaten und merkt sich die Preise für den Preisverlauf.

## Auf dem Handy

```sh
npm run phone
```

Den QR-Code im Terminal mit dem Handy scannen, beide Geräte im selben WLAN. Der Browser warnt einmal vor dem
selbst erstellten Zertifikat: „Erweitert“ und dann „Weiter“ (iPhone: „Details einblenden“, „Website öffnen“). Danach
im Browser-Menü „Zum Home-Bildschirm“ wählen, dann startet die App wie eine normale App. Schlüssel und Zertifikat liegen in `data/phone/`.
Löschst du den Ordner, müssen sich alle Geräte neu verbinden.

## Entwickeln

| Befehl                 | Zweck                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------- |
| `npm run dev`          | Server und Oberfläche mit Live-Reload auf http://localhost:4601                       |
| `npm run check`        | Lint, Typen und Unit-Tests                                                            |
| `npm run e2e`          | Browser-Tests für Desktop und Handy (`CHROMIUM_PATH` für einen vorhandenen Browser)   |
| `npm run format`       | Code formatieren                                                                      |
| `npm run scan:measure` | Erkennungsrate des Scanners mit künstlichen Kartenfotos messen, dauert einige Minuten |

`PORT`, `PHONE_PORT` und `DB_PATH` lassen sich als Umgebungsvariablen setzen. Ohne `npm run phone` ist der Server nur auf
dem eigenen Rechner erreichbar.

## Aufbau

- `shared/` – API-Typen, Such-Parser und Deck-Regeln, von Server und Oberfläche genutzt
- `server/` – Fastify, SQLite (in Node eingebaut), Import von Scryfall
- `web/` – React, ein Ordner je Feature unter `web/features/`
- `e2e/` – Playwright-Tests mit eigenem Testserver
- `docs/decisions/` – warum etwas so gebaut ist

Datenbank ändern: neue Migration ans Ende von `MIGRATIONS` in `server/db.ts` anhängen, bestehende nie ändern.

## Fahrplan

1. ✅ Kartendatenbank, Suche und Filter
2. ✅ Kollektionen, Tags, „Hab ich / Fehlt mir“, Import und Export als CSV
3. ✅ Decks mit Regelprüfung, Statistik und Liste fehlender Karten
4. ✅ Preisverlauf je Karte, Wert der Sammlung über die Zeit, größte Preisänderungen
5. Scanner

---

Kartendaten, Bilder und Preise: [Scryfall](https://scryfall.com), ältere Preise auf Wunsch von
[MTGJSON](https://mtgjson.com). Inoffizieller Fan-Inhalt nach der Fan Content Policy, nicht von Wizards of the Coast
genehmigt oder unterstützt.
