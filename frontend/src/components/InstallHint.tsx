import { Button, CloseButton } from '@mantine/core'
import { useLocalStorage } from '@mantine/hooks'
import { Link, useLocation } from '@tanstack/react-router'
import { install, useInstall } from '../install.ts'
import classes from './InstallHint.module.css'
import { t } from './messages.ts'

const PAGE = '/install'

/** The browser itself stays silent until the phone trusts the certificate, so the app has to say that this is possible. */
export function InstallHint() {
  const state = useInstall()
  const { pathname } = useLocation()
  const [isDismissed, setDismissed] = useLocalStorage({
    key: 'install-hint-closed',
    defaultValue: false,
    getInitialValueInEffect: false,
  })
  if (state.isInstalled || isDismissed || pathname === PAGE) return null
  return (
    <aside className={classes.hint} aria-label={t.installation}>
      <span>{t.asApp}</span>
      {state.prompt ? (
        <Button size="xs" onClick={() => void install(state)}>
          {t.install}
        </Button>
      ) : (
        <Button size="xs" component={Link} to={PAGE}>
          {t.install}
        </Button>
      )}
      <CloseButton aria-label={t.closeHint} onClick={() => setDismissed(true)} />
    </aside>
  )
}
