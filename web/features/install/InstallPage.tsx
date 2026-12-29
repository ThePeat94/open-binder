import { Button, Text, Title } from '@mantine/core'
import { AppFrame } from '../../components/AppFrame.tsx'
import { Intro } from '../../components/Intro.tsx'
import { install, useInstall } from '../../install.ts'
import { isHosted } from '../../isHosted.ts'
import { type Device, deviceOf } from './device.ts'
import classes from './InstallPage.module.css'
import { t } from './messages.tsx'

export function InstallPage() {
  const state = useInstall()
  const device = deviceOf(navigator)
  const needsTrust = !state.isInstalled && state.isTrusted === false
  return (
    <AppFrame title={t.installAsApp}>
      <div className={classes.page}>
        <Intro title={t.installAsApp}>
          {state.isInstalled ? (
            <p>{t.isInstalled}</p>
          ) : (
            <>
              <p>{t.why}</p>
              {state.prompt && !needsTrust && (
                <Button size="md" onClick={() => void install(state)}>
                  {t.install}
                </Button>
              )}
              {!state.prompt && !needsTrust && <p>{t.howToInstall[device]}</p>}
            </>
          )}
        </Intro>
        {needsTrust && <TrustSteps device={device} />}
        <section>
          <Title order={2} size="h4">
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
          <Button component="a" href="/api/deck-tracker.crt" download>
            {t.downloadCertificate}
          </Button>
        </li>
        {t.howToTrust[device].map((step, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: the steps never change
          <li key={index}>
            <div>{step}</div>
          </li>
        ))}
        <li>{t.openAgain}</li>
      </ol>
    </>
  )
}
