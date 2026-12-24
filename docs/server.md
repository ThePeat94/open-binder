# Auf einem eigenen Server

Die App läuft auf einem gemieteten Server mit Ubuntu oder Debian und nginx, neben anderen Seiten. Sie ist dann überall
erreichbar, auch wenn dein Rechner aus ist, und lässt sich auf dem Handy ohne Zertifikat installieren.

Es gibt noch keine Konten. **Wer den Link mit dem Schlüssel hat, sieht deine Sammlung und kann sie ändern.** Gib ihn deshalb
nicht weiter, bis es Einladungen gibt ([Konzept](konzepte/konten-und-profile.md)).

## Einrichten

1. Leg beim Anbieter deiner Domain einen **A-Eintrag** an, zum Beispiel `karten.example.de`, der auf die IP-Adresse des Servers
   zeigt.
2. Führe auf deinem Rechner im Ordner der App aus:

   ```sh
   npm run server setup name@server karten.example.de
   ```

   Zwischendurch fragt sudo nach dem Passwort. Hast du auf dem Server noch nie certbot benutzt, fragt es, ob du den
   Bedingungen von Let's Encrypt zustimmst. Am Ende stehen ein QR-Code und ein Link.

3. Kopiere deine Sammlung auf den Server:

   ```sh
   npm run server upload
   ```

4. Öffne den Link auf jedem Gerät einmal. Danach ist es verbunden.

Ab jetzt gilt die Sammlung auf dem Server. Was du auf deinem Rechner änderst, kommt dort nicht an.

## Danach

| Befehl                        | Wirkung                                                                          |
| ----------------------------- | -------------------------------------------------------------------------------- |
| `npm run server update`       | Bringt die aktuelle Version auf den Server. Startet sie nicht, bleibt die vorige |
| `npm run server backup`       | Sichert die Sammlung vom Server nach `data/backups/`                             |
| `npm run server upload Datei` | Spielt eine Sicherung ein. Vorher fragt es nach                                  |
| `npm run server link`         | Zeigt QR-Code und Link noch einmal                                               |

Kürzer geht es mit `make deploy`, `make backup`, `make restore file=…` und `make link`. `make` allein zeigt alle Befehle.

Eine Sicherung passiert nicht von selbst. Dafür eignen sich zusätzlich die automatischen Backups deines Anbieters.

**Link in falsche Hände geraten?** Auf dem Server ausführen, danach ist jedes Gerät abgemeldet und `npm run server link` zeigt
den neuen:

```sh
sudo rm /var/lib/deck-tracker/access-key.txt && sudo systemctl restart deck-tracker
```

## Was auf dem Server passiert

- **App:** `/opt/deck-tracker`, mit einem eigenen Node. Ein vorhandenes Node bleibt unberührt. Die letzte Version bleibt für
  den Notfall liegen.
- **Daten:** `/var/lib/deck-tracker`, nur für den Benutzer `deck-tracker` lesbar. Beim Einspielen einer Sammlung bleibt die
  vorige als `previous.db` liegen.
- **Dienst:** `deck-tracker`, startet mit dem Server und nach einem Absturz neu. Er ist nur über nginx erreichbar.
- **nginx:** eine neue Datei, `/etc/nginx/conf.d/deck-tracker.conf`. nginx lädt sie erst, wenn es sie geprüft hat. Lehnt es sie
  ab, wird sie wieder entfernt.
- **Zertifikat:** von Let's Encrypt über certbot, erneuert sich selbst. Fehlt certbot, wird es installiert.

Meldungen der App: `sudo journalctl -u deck-tracker -n 50`

## Wieder entfernen

Sichere zuerst deine Sammlung mit `npm run server backup`. Dann auf dem Server:

```sh
sudo systemctl disable --now deck-tracker
sudo rm -r /etc/systemd/system/deck-tracker.service /etc/nginx/conf.d/deck-tracker.conf /opt/deck-tracker /var/lib/deck-tracker
sudo systemctl daemon-reload && sudo systemctl reload nginx
sudo userdel deck-tracker
```
