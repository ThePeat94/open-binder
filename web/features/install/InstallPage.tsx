import { Button, Text, Title } from '@mantine/core'
import { AppFrame } from '../../components/AppFrame.tsx'
import { PageTitle } from '../../components/PageTitle.tsx'
import { install, useInstall } from '../../install.ts'
import { isHosted } from '../../isHosted.ts'
import { type Device, deviceOf } from './device.ts'
import classes from './InstallPage.module.css'
import { t } from './messages.tsx'

export function InstallPage() {
  const state = useInstall()
  const device = deviceOf(navigator)
  return (
    <AppFrame header={<PageTitle>{t.installAsApp}</PageTitle>}>
      <div className={classes.page}>
        {state.isInstalled ? (
          <Text>{t.isInstalled}</Text>
        ) : state.isTrusted === false ? (
          <TrustSteps device={device} />
        ) : state.prompt ? (
          <Button size="md" onClick={() => void install(state)}>
            {t.install}
          </Button>
        ) : (
          <Text>{t.howToInstall[device]}</Text>
        )}
        <section>
          <Title order={2} size="h5">
            {t.goodToKnow}
          </Title>
          {isHosted ? <HostedNotes /> : <HomeNotes />}
        </section>
      </div>
    </AppFrame>
  )
}

const HostedNotes = () => (
  <>
    <Text>{t.onServer}</Text>
    <Text>{t.keyWasGiven}</Text>
  </>
)

const HomeNotes = () => (
  <>
    <Text>{t.onComputer}</Text>
    <Text>{t.keyInTerminal}</Text>
    <Text>{t.newAddress}</Text>
  </>
)

function TrustSteps({ device }: { device: Device }) {
  return (
    <>
      <Text>{t.whyCertificate}</Text>
      <ol className={classes.steps}>
        <li>
          <Button component="a" href="/deck-tracker.crt" download>
            {t.downloadCertificate}
          </Button>
        </li>
        {t.howToTrust[device].map((step, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: the steps never change
          <li key={index}>{step}</li>
        ))}
        <li>{t.openAgain}</li>
      </ol>
    </>
  )
}
