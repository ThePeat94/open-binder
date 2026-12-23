# Konzept: Konten und Profile

Stand: 23.12.2026. Vorschlag, nichts davon ist gebaut.

## Kurzfassung

- **Ziel:** Mehrere Personen nutzen denselben Server. Jede hat ihre eigene Sammlung und ihre Decks, und auf Wunsch ein
  Profil, das andere sehen können.
- **Zuerst für den Freundeskreis**, mit Einladungslink. Der Aufbau reicht später auch für eine offene Seite.
- **Anmeldung mit Passkey** (Fingerabdruck oder Gesicht), ohne Passwort und ohne E-Mail-Adresse.
- **Alles ist zuerst privat.** Den Wert einer Sammlung sieht nie jemand anderes, außer man schaltet ihn frei.
- **Suche, Sets und öffentliche Profile gehen ohne Konto.** So verstehe ich auch die Fan-Regeln von Wizards.
- **SQLite bleibt.** Ein kleiner Server genügt, die App bekommt keine zweite Datenbank.
- **Zu Hause bleibt alles wie heute:** `npm start` und `npm run phone` brauchen kein Konto.

## Für wen?

| Stufe             | Wer                              | Was dazukommt                                               |
| ----------------- | -------------------------------- | ----------------------------------------------------------- |
| 0. Heute          | eine Person, eigener Rechner     | nichts                                                      |
| 1. Freundeskreis  | etwa 2 bis 50, nur mit Einladung | Server mit Domain, Konten, Profile, Freunde, Tauschliste    |
| 2. Offen für alle | jeder                            | offene Registrierung, Meldefunktion, Impressum, mehr Schutz |

Empfehlung: Stufe 1 bauen. Dort entsteht der eigentliche Nutzen („Wer hat die Karte, die mir fehlt?“), ohne den Aufwand für
Missbrauch, Moderation und Support.

## Was man damit machen kann

1. **Beitreten:** Einladungslink öffnen, Namen wählen, Fingerabdruck. Danach acht Ersatzcodes speichern.
2. **Profil:** Name, Kürzel (`/u/kuerzel`), kurzer Text, Lieblingsfarben, eine Karte als Bild, freigegebene Decks und
   Kollektionen.
3. **Freigeben:** pro Deck und pro Kollektion: privat, Freunde, jeder mit Link, öffentlich.
4. **Freunde:** Anfrage schicken und annehmen. Erst danach sieht man, was für Freunde freigegeben ist.
5. **Tauschen:** Eine Kollektion als „zu tauschen“ markieren. Fehlt einem Deck eine Karte, steht daneben, welcher Freund sie
   abgibt. Die Liste fehlender Karten gibt es schon, sie muss nur mit den Tauschkollektionen verglichen werden.
6. **Gemeinsame Kollektion:** Mehrere Personen pflegen dieselbe Kiste, zum Beispiel in einer WG.

Bewusst nicht dabei: Chat, Bezahlung, Marktplatz, Kommentare. Sie bringen Moderation und Haftung mit und wenig für den
Zweck der App.

## Regeln von außen

| Regel                                                                                                                                                    | Folge für das Konzept                                                              |
| -------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| [Wizards](https://company.wizards.com/en/legal/fancontentpolicy): Fan-Inhalte müssen frei zugänglich sein, ohne Bezahlung, Abo oder E-Mail-Registrierung | Suche und öffentliche Seiten ohne Konto, Konto ohne E-Mail, keine Bezahlfunktionen |
| [Scryfall](https://scryfall.com/docs/api): keine Bezahlschranke vor den Daten, nicht nur weiterreichen                                                   | wie oben, Kartendaten weiter einmal am Tag als Ganzes laden                        |
| Scryfall: Künstlername und Copyright auf Kartenbildern nicht abschneiden                                                                                 | Profilbild zeigt die ganze Karte, oder den Ausschnitt mit Namen des Künstlers      |
| DSGVO, sobald andere Personen den Server nutzen                                                                                                          | Export, Löschen, Datenschutzerklärung, Server in der EU                            |

Das ist meine Lesart und keine Rechtsberatung. Vor Stufe 2 sollten die Regeln noch einmal im Original geprüft werden.

## Daten

Die Datenbank hat schon heute zwei Arten von Daten. Nur die zweite braucht einen Besitzer.

- **Gemeinsam:** Karten, Preise, Bild-Fingerabdrücke. Einmal pro Server, für alle gleich.
- **Persönlich:** Kollektionen, Einträge, Tags, Decks.

```mermaid
erDiagram
  users ||--o{ passkeys : "meldet sich an mit"
  users ||--o{ sessions : "ist angemeldet auf"
  users ||--o{ recovery_codes : "kommt zurück mit"
  users ||--o{ friendships : "kennt"
  users ||--o{ collections : "besitzt"
  users ||--o{ decks : "besitzt"
  users ||--o{ tags : "vergibt"
  collections ||--o{ collection_members : "geteilt mit"
  collections ||--o{ entries : "enthält"
  decks ||--o{ deck_cards : "enthält"
```

| Tabelle              | Felder                                                                                                    |
| -------------------- | --------------------------------------------------------------------------------------------------------- |
| `users`              | `id`, `handle` (eindeutig), `name`, `bio`, `colors`, `avatar_card_id`, `visibility`, `role`, `created_at` |
| `passkeys`           | `id`, `user_id`, `public_key`, `counter`, `device_name`, `last_used_at`                                   |
| `sessions`           | `token_hash`, `user_id`, `device_name`, `created_at`, `last_seen_at`, `expires_at`                        |
| `recovery_codes`     | `user_id`, `code_hash`, `used_at`                                                                         |
| `invites`            | `token_hash`, `created_by`, `expires_at`, `used_by`                                                       |
| `friendships`        | `user_id`, `friend_id`, `state` (angefragt, angenommen)                                                   |
| `collection_members` | `collection_id`, `user_id`, `role` (ändern, nur ansehen)                                                  |

Änderungen an bestehenden Tabellen:

- `collections`, `decks` und `tags` bekommen `user_id`, die ersten beiden auch `visibility`. `collections` bekommt
  `for_trade`.
- Namen von Kollektionen und Tags sind dann pro Person eindeutig, nicht mehr auf dem ganzen Server.
- Die Sichten `owned_prints` und `owned_cards` zählen heute alle Karten der Datenbank. Sie müssen pro Person zählen, sonst
  zeigt „Hab ich“ die Karten von allen. Das ist die heikelste Stelle des Umbaus.

## Anmeldung

| Weg                      | Dafür                                                   | Dagegen                                                        |
| ------------------------ | ------------------------------------------------------- | -------------------------------------------------------------- |
| **Passkey** (Empfehlung) | nichts zu merken, nichts zu stehlen, keine E-Mail nötig | braucht eine Domain, geht nicht über eine IP-Adresse           |
| Link per E-Mail          | kennt jeder                                             | braucht E-Mail-Versand und speichert persönliche Daten         |
| Passwort                 | geht überall                                            | Zurücksetzen, schwache und gestohlene Passwörter machen Arbeit |
| Google, Discord          | ein Klick                                               | andere Firma erfährt jede Anmeldung, Konto hängt an ihr        |
| Fertiger Dienst          | wenig eigener Code                                      | laufende Kosten, Nutzerdaten bei Dritten                       |

- **Verlorenes Gerät:** ein zweiter Passkey oder einer der acht Ersatzcodes. Ohne beides kann in Stufe 1 der Betreiber des
  Servers einen neuen Einladungslink für das Konto ausstellen.
- **Sitzung:** zufälliger Schlüssel in einem `HttpOnly`-Cookie, in der Datenbank steht nur sein Hash. Gültig 30 Tage ab der
  letzten Nutzung. Im Profil steht eine Liste der Geräte, jedes lässt sich abmelden.
- **Technik:** Für Passkeys eine geprüfte Bibliothek (SimpleWebAuthn), Sitzungen und Rechte im eigenen Code.
  [Better Auth](https://better-auth.com/docs/plugins/passkey) nutzt für Passkeys dieselbe Bibliothek. Es lohnt sich, wenn später
  E-Mail oder Discord dazukommen soll. Vorher prüfen, ob es ohne E-Mail-Adresse und mit `node:sqlite` geht.
- **Zu Hause** bleibt der heutige Zugangsschlüssel aus dem QR-Code. Technisch gibt es dort ein einziges Konto, das niemand
  sieht.

## Wer darf was sehen?

|                               | Ich | Freunde           | Jeder mit Link   | Alle            |
| ----------------------------- | --- | ----------------- | ---------------- | --------------- |
| Name, Kürzel, Bild            | ja  | ja                | ja               | wenn öffentlich |
| Deck                          | ja  | wenn freigegeben  | wenn freigegeben | wenn öffentlich |
| Kollektion, Karten und Anzahl | ja  | wenn freigegeben  | wenn freigegeben | wenn öffentlich |
| Tauschliste                   | ja  | ja                | wenn freigegeben | wenn öffentlich |
| **Wert, Preisverlauf**        | ja  | nur extra erlaubt | nie              | nie             |
| Tags                          | ja  | nie               | nie              | nie             |

Der Wert ist eigens geschützt: Wer öffentlich zeigt, dass zu Hause Karten für mehrere tausend Euro liegen, macht sich
angreifbar. Ganz verstecken lässt er sich bei einer öffentlichen Kollektion nicht, denn die Preise kann jeder nachschlagen.
Die App sollte beim Freigeben darauf hinweisen.

**Umsetzung:** Jede Abfrage persönlicher Daten bekommt die Person als Pflichtangabe. Ein Test ruft jede Adresse der API mit
zwei Konten auf und schlägt fehl, wenn das zweite etwas Privates vom ersten sieht. Neue Adressen ohne diesen Test lässt die
Prüfung nicht durch. Für Fremdes antwortet der Server mit 404 statt 403, damit niemand erfährt, was es gibt.

## Schnittstelle

Die bestehenden Adressen bleiben und meinen immer die angemeldete Person.

| Adresse                                        | Zweck                                       |
| ---------------------------------------------- | ------------------------------------------- |
| `POST /api/auth/register`, `/login`, `/logout` | Passkey anlegen, anmelden, abmelden         |
| `POST /api/auth/recover`                       | mit Ersatzcode anmelden                     |
| `GET`, `PATCH`, `DELETE /api/me`               | eigenes Profil lesen, ändern, Konto löschen |
| `GET`, `DELETE /api/me/sessions`               | Geräte ansehen und abmelden                 |
| `GET /api/me/export`                           | alles als Datei                             |
| `GET /api/users/:handle`                       | Profil, so viel wie erlaubt                 |
| `GET`, `POST`, `DELETE /api/friends`           | Freunde und Anfragen                        |
| `GET /api/decks/:id/offers`                    | welche Freunde fehlende Karten abgeben      |
| `POST /api/invites`                            | Einladungslink                              |

## Server und Datenbank

| Möglichkeit                        | Dafür                                         | Dagegen                                                            |
| ---------------------------------- | --------------------------------------------- | ------------------------------------------------------------------ |
| **Eine SQLite-Datei** (Empfehlung) | kleinster Umbau, nichts zu betreiben, schnell | nur ein Server, immer nur eine Person schreibt gleichzeitig        |
| Eine SQLite-Datei pro Person       | Daten sind von selbst getrennt                | Freunde und Tauschen bräuchten Abfragen über viele Dateien         |
| PostgreSQL                         | mehrere Server, viele gleichzeitige Schreiber | alle Datenbankfunktionen umschreiben, ein Dienst mehr zu betreiben |

- **Betrieb:** ein kleiner Server in der EU mit eigener Domain, davor Caddy für das Zertifikat. Damit entfällt auch das
  Zertifikat auf dem Handy, und die installierte App geht überall, nicht nur im eigenen WLAN.
- **SQLite** auf den Modus WAL umstellen, damit Lesen und Schreiben sich nicht aufhalten.
- **Sicherung:** jede Nacht eine Kopie der persönlichen Daten an einen zweiten Ort, einmal im Monat eine Wiederherstellung
  üben. Karten und Fingerabdrücke braucht die Sicherung nicht, sie lassen sich neu laden.
- **Scanner:** Heute sucht der Server für jedes Kamerabild den passenden Fingerabdruck, das sind mehrere Anfragen pro Sekunde
  und Handy. Alle 62.731 Fingerabdrücke sind zusammen nur 2 MB groß. Besser lädt das Handy sie einmal und sucht selbst. Dann
  kostet Scannen den Server fast nichts mehr.

**Wechsel zu PostgreSQL erst**, wenn ein zweiter Server nötig ist oder Schreiben messbar wartet.

## Sicherheit und Datenschutz

- Nur speichern, was die App braucht: kein Klarname, keine E-Mail, keine Standortdaten, kein Tracking.
- Anmelden, Ersatzcodes und Einladungen begrenzen: pro Adresse und pro Konto nur wenige Versuche.
- Anfragen von fremden Seiten lehnt der Server schon heute ab, das bleibt.
- Konto löschen entfernt sofort alle persönlichen Daten, aus den Sicherungen spätestens nach 30 Tagen.
- Protokolle ohne Kartendaten, nach 14 Tagen gelöscht.
- Rollen: Person und Betreiber. Der Betreiber kann Konten sperren und löschen, aber in der App keine privaten Sammlungen
  öffnen. Technisch kommt er an die Datenbank heran, das muss in der Datenschutzerklärung stehen.

## Umzug der vorhandenen Daten

1. Die Migration legt ein Konto an und gibt ihm alles, was schon da ist. Zu Hause merkt man davon nichts.
2. Für den Umzug auf einen Server schreibt die App alles in eine Datei: Kollektionen, Tags, Decks und Preisverlauf der eigenen
   Karten. Im neuen Konto wird sie eingelesen.
3. Preisverlauf der übrigen Karten sammelt der neue Server selbst.

## Reihenfolge

Jeder Schritt lässt sich einzeln ausliefern. Bis Schritt 2 ändert sich für dich zu Hause nichts.

1. **Besitzer in der Datenbank:** `user_id`, Zählung pro Person, der Test mit zwei Konten.
2. **Anmeldung:** Passkey, Sitzungen, Ersatzcodes, Einladungen, Geräteliste.
3. **Umzug und Betrieb:** Export und Import, Server mit Domain, Sicherung, Fingerabdrücke auf dem Handy.
4. **Profile und Freigaben:** Profilseite, Sichtbarkeit pro Deck und Kollektion, Löschen des Kontos.
5. **Freunde und Tauschen:** Anfragen, Tauschliste, „Wer hat, was mir fehlt?“, gemeinsame Kollektionen.

Schritt 1 ist der riskanteste, weil er fast jede Abfrage anfasst. Er sollte deshalb allein kommen, bevor etwas Sichtbares
entsteht.

## Offene Fragen

1. **Für wen?** Freundeskreis mit Einladung oder gleich offen für alle? Vorschlag: Freundeskreis.
2. **Wo läuft der Server?** Gemieteter Server mit Domain oder dein Rechner zu Hause? Vorschlag: gemietet, sonst ist die App
   weg, sobald dein Rechner aus ist.
3. **Sollen sich Personen nur mit Passkey anmelden?** Vorschlag: ja, und E-Mail erst ergänzen, wenn jemand daran scheitert.
