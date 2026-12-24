# Anleitung

## Starten

Benötigt Node 24 oder neuer.

```sh
npm ci
npm start
```

Danach http://localhost:4600 öffnen und einmal **Alle Karten laden** klicken. Die Daten liegen in `data/cards.db`.
Solange der Server läuft, holt er danach einmal am Tag selbst neue Kartendaten und merkt sich die Preise für den Preisverlauf.

Alle Befehle gibt es auch kurz mit `make`, zum Beispiel `make phone`. `make` allein zeigt sie.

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

## Karten aus anderen Apps importieren

1. Exportiere deine Sammlung in der anderen App als CSV-Datei. In ManaBox geht das in der Sammlung über das Menü oben
   rechts.
2. Öffne hier **Sammlung**, dann **Karten importieren** und wähl die Datei aus. Du kannst auch eine Liste mit einer Karte pro
   Zeile einfügen.
3. Prüf die Vorschau. Jeder Ordner wird zu einer eigenen Kollektion, gibt es schon eine mit dem Namen, kommen die Karten
   dorthin. Du kannst Ordner abwählen oder alles in eine Kollektion legen. Listen und Decks sind zuerst abgewählt, weil darin
   oft Karten stehen, die du nicht besitzt.
4. Tippe auf **Karten importieren**. Danach kannst du den ganzen Import 30 Sekunden lang mit **Rückgängig** zurücknehmen.

Dieselbe Datei kannst du später noch einmal importieren: Es kommen nur die Karten dazu, die noch fehlen. Karten, die du in der
anderen App gelöscht hast, bleiben hier stehen. Kaufpreise und das Datum des Hinzufügens übernimmt die App nicht, Proxys lässt
sie aus.

Erkannt werden die Dateien von ManaBox, Moxfield, Archidekt, Deckbox, Dragon Shield, Sorted, Helvault, Deckstats, MTGGoldfish,
TCGplayer und TopDecked. Mit einer echten Datei geprüft ist nur ManaBox, die anderen Formate stammen aus Beschreibungen im
Netz. Andere CSV-Dateien gehen auch, wenn sie eine Spalte „Name“ oder „Scryfall ID“ haben. Dateien von Cardmarket gehen nicht,
darin stehen nur Produktnummern.
