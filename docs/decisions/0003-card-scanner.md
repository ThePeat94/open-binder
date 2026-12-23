# 0003: Kartenscanner

Stand: 23.12.2026

## Entscheidung

Der Scanner vergleicht das Bild auf der Karte mit allen bekannten Kartenbildern und liest danach das Kleingedruckte, um
den genauen Druck zu bestimmen. Es gibt kein trainiertes Modell für Karten, nur die Texterkennung Tesseract bringt ein
fertiges Modell für Buchstaben mit. Alles läuft im Browser und auf dem eigenen Server, Fotos verlassen das eigene Netz
nicht.

1. **Kartenbilder einlesen, einmal:** Der Server lädt jedes Kartenbild von Scryfall und speichert einen Fingerabdruck von
   256 Bit (`shared/scan/hash.ts`). Später kommen nur die Bilder neuer Karten dazu.
2. **Karte finden:** Der Browser sucht im Kamerabild nach Kanten, die zum Aufbau einer Magic-Karte passen, und bildet
   Fingerabdrücke von bis zu 28 leicht verschiedenen Ausschnitten (`web/features/scan/vision/`).
3. **Vergleichen:** Der Server sucht den ähnlichsten gespeicherten Fingerabdruck (`server/scan/match.ts`).
4. **Druck bestimmen:** Tesseract liest Nummer, Set-Kürzel und Sprache vom unteren Kartenrand. Die Texterkennung liefert
   der eigene Server aus.

## Regeln

- Sicher ist eine Karte, wenn höchstens 46 Bit abweichen und jede andere Karte mindestens 12 Bit schlechter passt. Bis 66
  Bit fragt die App nach und trägt nichts ein.
- Zwei Bilder müssen dieselbe Karte zeigen. Solange sie im Rahmen liegt, zählt sie nur einmal.
- Ohne lesbares Kleingedrucktes gilt der Druck, den dieselbe Karte in dieser Sitzung schon hatte, sonst der neueste
  normale Druck in der gewählten Ausführung. Die App schreibt „Druck geraten“ dazu und bietet die anderen an.
- Foil erkennt der Scanner nicht, das stellt man selbst um.
- Das Kamerabild erscheint ohne Vergrößerung. Der Zoom lässt sich mit zwei Fingern oder −/+ von 0,5- bis 4-fach
  einstellen, jedes Gerät merkt sich seinen Wert. Anfangs vergrößerte die App von selbst auf etwa 800 Bildpunkte
  Kartenbreite, damit man nicht näher ran muss, als viele Handys scharf stellen. Für Handys in einer festen Halterung
  passte das nicht. Für die Erkennung wird die Karte weiterhin auf höchstens etwa 800 Bildpunkte verkleinert.

## Messwerte

Gemessen mit `npm run scan:measure`: 360 künstlich erzeugte Kartenfotos und 40 leere Tische gegen 50.000 künstliche
Bilder. Die Schwellen wurden an den ersten Bildern eingestellt. Die zweiten (`-- 400 50000 2000001`) kamen dabei nie vor
und sind deshalb die ehrlicheren.

| Je 120 Fotos leicht / mittel / schwer | Zum Einstellen benutzt | Vorher nie benutzt   |
| ------------------------------------- | ---------------------- | -------------------- |
| Karte sicher und richtig              | 95,0 / 93,3 / 83,3 %   | 92,5 / 90,8 / 82,5 % |
| Karte richtig, aber mit Nachfrage     | 1,7 / 3,3 / 10,8 %     | 2,5 / 3,3 / 3,3 %    |
| Karte sicher, aber falsch             | 0 / 0 / 0 %            | 0 / 0 / 0 %          |
| Druck sicher gelesen                  | 69,8 / 60,3 / 2,7 %    | 73,7 / 60,2 / 8,7 %  |
| Nur die Nummer gelesen, Druck richtig | 25,0 / 19,8 / 0,9 %    | 19,3 / 15,0 / 3,9 %  |
| Nur die Nummer gelesen, Druck falsch  | 0 / 0 / 0,9 %          | 0 / 0 / 1,0 %        |
| Geringster Abstand zum falschen Bild  | 51 Bit                 | 50 Bit               |

Die Werte zum Druck gelten nur für Fotos, auf denen die Karte gefunden wurde. Finden und Fingerabdruck brauchen im
Median 28 ms, die Suche 17 ms Rechenzeit, gemessen auf dem Entwicklungsrechner und nicht auf einem Handy.

## Grenzen der Messung

- Die Karten, Tische und Fotos sind am Rechner erzeugt. Die Zahlen zeigen, ob eine Änderung hilft, aber **nicht, wie gut
  echte Karten erkannt werden**.
- Kein Fehler bei 360 Fotos heißt nicht, dass keiner vorkommt: Bis zu etwa 0,8 % wären damit noch vereinbar.
- Ein einzelnes Foto ist strenger als die App, die mehrere Bilder pro Sekunde prüft. Dafür fehlen in den Fotos Hüllen,
  echter Foilglanz, Finger im Bild und der Autofokus.
- Noch nicht geprüft: iPhone, Geschwindigkeit und Wärme auf dem Handy.

## Mit echten Karten prüfen

1. 30 Karten zusammenstellen: neue und alte Rahmen, randlose, Foils, ein paar in Hüllen, einige mehrfach nachgedruckte.
2. Eine eigene Kollektion „Test“ anlegen und als Ziel wählen, dann alle nacheinander scannen.
3. In der Liste mitzählen: richtig, nachgefragt, gar nicht erkannt, falsche Karte, falscher Druck.
4. Von jeder falschen oder nicht erkannten Karte ein Foto aufheben. Damit lassen sich die Schwellen an echten Bildern
   prüfen.

Eine falsche Karte ohne Nachfrage ist der wichtigste Fund, weil sie unbemerkt in der Sammlung landet. Dann muss die
Grenze von 46 Bit sinken.

## Wann neu bewerten

Wenn im Test mit echten Karten eine falsche Karte ohne Nachfrage eingetragen wird oder mehr als etwa jede zehnte gar nicht
erkannt wird. Dann käme ein kleines trainiertes Modell zum Finden der Karte in Frage, der Vergleich der Bilder bliebe.
