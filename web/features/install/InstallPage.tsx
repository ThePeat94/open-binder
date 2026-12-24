import { Button, Text, Title } from '@mantine/core'
import type { ReactNode } from 'react'
import { AppFrame } from '../../components/AppFrame.tsx'
import { PageTitle } from '../../components/PageTitle.tsx'
import { install, useInstall } from '../../install.ts'
import { isHosted } from '../../isHosted.ts'
import { type Device, deviceOf } from './device.ts'
import classes from './InstallPage.module.css'

const TRUST: Record<Device, ReactNode[]> = {
  android: [
    <>
      Öffne die Einstellungen des Handys und such dort nach <b>CA-Zertifikat</b>. Tipp auf „Trotzdem installieren“ und
      wähl die Datei <b>deck-tracker.crt</b>.
    </>,
  ],
  iphone: [
    <>
      Öffne die Einstellungen. Tipp oben auf <b>Profil geladen</b> und dann auf „Installieren“.
    </>,
    <>
      Geh in den Einstellungen zu Allgemein, Info, <b>Zertifikatsvertrauenseinstellungen</b> und schalte „Deck Tracker“
      ein.
    </>,
  ],
  computer: ['Öffne die Datei und vertrau dem Zertifikat „Deck Tracker“.'],
}

const INSTALL: Record<Device, ReactNode> = {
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
}

export function InstallPage() {
  const state = useInstall()
  const device = deviceOf(navigator)
  return (
    <AppFrame header={<PageTitle>Als App installieren</PageTitle>}>
      <div className={classes.page}>
        {state.isInstalled ? (
          <Text>Die App ist installiert. Du findest sie bei deinen anderen Apps.</Text>
        ) : state.isTrusted === false ? (
          <TrustSteps device={device} />
        ) : state.prompt ? (
          <Button size="md" onClick={() => void install(state)}>
            Installieren
          </Button>
        ) : (
          <Text>{INSTALL[device]}</Text>
        )}
        <section>
          <Title order={2} size="h5">
            Gut zu wissen
          </Title>
          {isHosted ? <HostedNotes /> : <HomeNotes />}
        </section>
      </div>
    </AppFrame>
  )
}

const HostedNotes = () => (
  <>
    <Text>
      Deine Karten liegen auf dem Server. Die App braucht eine Internetverbindung, dafür geht sie überall und nicht nur
      zu Hause.
    </Text>
    <Text>Fragt die App nach einem Schlüssel, gib den ein, den du bekommen hast.</Text>
  </>
)

const HomeNotes = () => (
  <>
    <Text>
      Die Karten bleiben auf deinem Rechner. Die App funktioniert, solange dort <code>npm run phone</code> läuft und das
      Handy im selben WLAN ist.
    </Text>
    <Text>Fragt die App nach einem Schlüssel, steht er auf dem Rechner im Terminal.</Text>
    <Text>
      Findet die App den Rechner irgendwann nicht mehr, hat er eine neue Adresse bekommen. Im Router lässt sich
      einstellen, dass er immer dieselbe bekommt.
    </Text>
  </>
)

function TrustSteps({ device }: { device: Device }) {
  return (
    <>
      <Text>
        Dein Gerät kennt deinen Rechner noch nicht und erlaubt deshalb keine Installation. Mit diesem Zertifikat
        vertraut es ihm. Das Zertifikat gilt nur für Adressen im Heimnetz. Lade es nur in deinem eigenen WLAN.
      </Text>
      <ol className={classes.steps}>
        <li>
          <Button component="a" href="/deck-tracker.crt" download>
            Zertifikat laden
          </Button>
        </li>
        {TRUST[device].map((step, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: the steps never change
          <li key={index}>{step}</li>
        ))}
        <li>
          Schließ den Browser ganz, öffne diese Seite noch einmal und folge dem letzten Schritt, der dann hier steht.
        </li>
      </ol>
    </>
  )
}
