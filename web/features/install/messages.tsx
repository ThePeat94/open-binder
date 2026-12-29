import type { ReactNode } from 'react'
import { defineMessages } from '../../i18n.ts'
import type { Device } from './device.ts'

type Messages = {
  installAsApp: string
  why: string
  isInstalled: string
  install: string
  howToInstall: Record<Device, ReactNode>
  goodToKnow: string
  onServer: string
  keyWasGiven: string
  onComputer: ReactNode
  keyInTerminal: string
  newAddress: string
  whyCertificate: string
  downloadCertificate: string
  howToTrust: Record<Device, ReactNode[]>
  openAgain: string
}

export const t = defineMessages<Messages>({
  en: {
    installAsApp: 'Install as an app',
    why: 'Deck Tracker then opens like any other app, without the address bar.',
    isInstalled: 'The app is installed. You will find it with your other apps.',
    install: 'Install',
    howToInstall: {
      android: (
        <>
          Open the menu of the browser (three dots) and tap <b>Install app</b> or “Add to Home screen”.
        </>
      ),
      iphone: (
        <>
          Open this page in Safari, tap the share icon and then <b>Add to Home Screen</b>.
        </>
      ),
      computer: 'In Chrome or Edge, click the install icon on the right of the address bar.',
    },

    goodToKnow: 'Good to know',
    onServer:
      'Your cards are on the server. The app needs an internet connection, but it works everywhere and not only at home.',
    keyWasGiven: 'If the app asks for a key, enter the one that you were given.',
    onComputer: (
      <>
        Your cards stay on your computer. The app works while <code>npm run phone</code> is running there and the phone
        is on the same Wi-Fi.
      </>
    ),
    keyInTerminal: 'If the app asks for a key, you will find it in the terminal on the computer.',
    newAddress:
      'If the app can no longer find the computer at some point, the computer has a new address. You can set your router to always give it the same one.',

    whyCertificate:
      'Your device does not know your computer yet, so it does not allow the installation. This certificate makes it trust your computer. The certificate is only valid for addresses in your home network. Only download it on your own Wi-Fi.',
    downloadCertificate: 'Download certificate',
    howToTrust: {
      android: [
        <>
          Open the settings of the phone and search for <b>CA certificate</b>. Tap “Install anyway” and choose the file{' '}
          <b>deck-tracker.crt</b>.
        </>,
      ],
      iphone: [
        <>
          Open the settings. Tap <b>Profile Downloaded</b> at the top and then “Install”.
        </>,
        <>
          In the settings, go to General, About, <b>Certificate Trust Settings</b> and turn on “Deck Tracker”.
        </>,
      ],
      computer: ['Open the file and trust the certificate “Deck Tracker”.'],
    },
    openAgain:
      'Close the browser completely, open this page again and follow the last step, which will then be shown here.',
  },
  de: {
    installAsApp: 'Als App installieren',
    why: 'Deck Tracker öffnet sich dann wie jede andere App, ohne Adresszeile.',
    isInstalled: 'Die App ist installiert. Du findest sie bei deinen anderen Apps.',
    install: 'Installieren',
    howToInstall: {
      android: (
        <>
          Öffne das Menü des Browsers (drei Punkte) und tipp auf <b>App installieren</b> oder „Zum Startbildschirm
          hinzufügen“.
        </>
      ),
      iphone: (
        <>
          Öffne die Seite in Safari, tipp auf das Teilen-Symbol und dann auf <b>Zum Home-Bildschirm</b>.
        </>
      ),
      computer: 'Klick in Chrome oder Edge auf das Installieren-Symbol rechts in der Adressleiste.',
    },

    goodToKnow: 'Gut zu wissen',
    onServer:
      'Deine Karten liegen auf dem Server. Die App braucht eine Internetverbindung, dafür geht sie überall und nicht nur zu Hause.',
    keyWasGiven: 'Fragt die App nach einem Schlüssel, gib den ein, den du bekommen hast.',
    onComputer: (
      <>
        Die Karten bleiben auf deinem Rechner. Die App funktioniert, solange dort <code>npm run phone</code> läuft und
        das Handy im selben WLAN ist.
      </>
    ),
    keyInTerminal: 'Fragt die App nach einem Schlüssel, steht er auf dem Rechner im Terminal.',
    newAddress:
      'Findet die App den Rechner irgendwann nicht mehr, hat er eine neue Adresse bekommen. Im Router lässt sich einstellen, dass er immer dieselbe bekommt.',

    whyCertificate:
      'Dein Gerät kennt deinen Rechner noch nicht und erlaubt deshalb keine Installation. Mit diesem Zertifikat vertraut es ihm. Das Zertifikat gilt nur für Adressen im Heimnetz. Lade es nur in deinem eigenen WLAN.',
    downloadCertificate: 'Zertifikat laden',
    howToTrust: {
      android: [
        <>
          Öffne die Einstellungen des Handys und such dort nach <b>CA-Zertifikat</b>. Tipp auf „Trotzdem installieren“
          und wähl die Datei <b>deck-tracker.crt</b>.
        </>,
      ],
      iphone: [
        <>
          Öffne die Einstellungen. Tipp oben auf <b>Profil geladen</b> und dann auf „Installieren“.
        </>,
        <>
          Geh in den Einstellungen zu Allgemein, Info, <b>Zertifikatsvertrauenseinstellungen</b> und schalte „Deck
          Tracker“ ein.
        </>,
      ],
      computer: ['Öffne die Datei und vertrau dem Zertifikat „Deck Tracker“.'],
    },
    openAgain:
      'Schließ den Browser ganz, öffne diese Seite noch einmal und folge dem letzten Schritt, der dann hier steht.',
  },
})
