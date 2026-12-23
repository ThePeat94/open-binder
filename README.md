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

## Karten scannen

1. Unter **Scannen** einmal **Kartenbilder einlesen** klicken. Die App lädt dabei jedes Kartenbild einmal von Scryfall und
   speichert einen kurzen Fingerabdruck davon, mit dem sie später das Kamerabild vergleicht. Das passiert nur einmal, danach
   kommen nur die Bilder neuer Karten dazu. Du kannst währenddessen schon scannen, neue Karten sind zuerst dran.
2. Auf dem Handy über `npm run phone` öffnen. Ohne diese gesicherte Verbindung gibt der Browser die Kamera nicht frei, ein
   Foto auswählen geht trotzdem.
3. Kollektion, Sprache und Zustand über das Zahnrad einstellen, Normal oder Foil unter dem Rahmen.
4. Karte in den Rahmen halten. Erkannte Karten landen sofort in der Kollektion, unten stehen Name, Druck und Preis.

Liest die App das Kleingedruckte nicht, steht dort „Druck geraten“ und du tippst auf den richtigen Druck. Ist sie sich bei
der Karte selbst nicht sicher, fragt sie und trägt nichts ein. Tipps für gute Bilder stehen in der App hinter dem Zahnrad.
Wie die Erkennung funktioniert und was noch nicht geprüft ist: [docs/decisions/0003](docs/decisions/0003-card-scanner.md).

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
5. ✅ Scanner für Karten mit Kamera oder Foto

---

Kartendaten, Bilder und Preise: [Scryfall](https://scryfall.com), ältere Preise auf Wunsch von
[MTGJSON](https://mtgjson.com). Inoffizieller Fan-Inhalt nach der Fan Content Policy, nicht von Wizards of the Coast
genehmigt oder unterstützt.
