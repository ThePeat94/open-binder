# Anleitung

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

Den QR-Code im Terminal mit dem Handy scannen, beide Geräte im selben WLAN. Der Browser warnt vor dem selbst erstellten
Zertifikat: „Erweitert“ und dann „Weiter“ (iPhone: „Details einblenden“, „Website öffnen“).

### Als App installieren

Auf dem Handy oben auf **Installieren** tippen, oder unter **Karten**, Filter, ganz unten auf **Als App installieren**. Die Seite zeigt die Schritte für dein
Gerät:

1. Einmal das Zertifikat laden und ihm in den Einstellungen des Handys vertrauen. Ohne das erlaubt Android keine
   Installation. Danach verschwindet auch die Warnung im Browser.
2. Die Seite neu öffnen und **Installieren** antippen, auf dem iPhone Teilen und „Zum Home-Bildschirm“.

Das Zertifikat gilt nur für Adressen im Heimnetz und für Namen, die auf `.local` enden. Brauchst du es nicht mehr, lösch
„Deck Tracker“ in den Einstellungen des Handys wieder. Schlüssel und Zertifikat liegen in `data/phone/`. Löschst du den
Ordner, müssen sich alle Geräte neu verbinden und dem neuen Zertifikat vertrauen.

## Karten scannen

1. Unter **Scannen** einmal **Kartenbilder einlesen** klicken. Die App lädt dabei jedes Kartenbild einmal von Scryfall und
   speichert einen kurzen Fingerabdruck davon, mit dem sie später das Kamerabild vergleicht. Das passiert nur einmal, danach
   kommen nur die Bilder neuer Karten dazu. Du kannst währenddessen schon scannen, neue Karten sind zuerst dran.
2. Auf dem Handy über `npm run phone` öffnen. Ohne diese gesicherte Verbindung gibt der Browser die Kamera nicht frei, ein
   Foto auswählen geht trotzdem.
3. Sprache und Zustand über das Zahnrad einstellen, Normal oder Foil unter dem Rahmen.
4. Karte in den Rahmen halten. Passt ihre Größe nicht, stell den Zoom mit −/+ oder zwei Fingern ein. Das hilft vor allem,
   wenn das Handy in einer Halterung hängt.
5. Erkannte Karten gehören sofort zu **Alle Karten**, unten stehen Name, Druck und Preis.
6. Ist der Stapel durch, öffne oben rechts die Liste und tippe auf **Zu Kollektion hinzufügen**. Wähl eine Kollektion oder
   leg eine neue an, danach ist die Liste leer. Was du nicht zuordnest, findest du unter **Sammlung** in **Ohne Kollektion**
   und kannst es dort später zusammen hinzufügen.

Liest die App das Kleingedruckte nicht, steht dort „Druck geraten“ und du tippst auf den richtigen Druck. Ist sie sich bei
der Karte selbst nicht sicher, fragt sie und trägt nichts ein. Tipps für gute Bilder stehen in der App hinter dem Zahnrad.
Wie die Erkennung funktioniert und was noch nicht geprüft ist: [Entscheidung 0003](decisions/0003-card-scanner.md).
