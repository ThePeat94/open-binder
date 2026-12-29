import { Button, Title } from '@mantine/core'
import type { ErrorComponentProps } from '@tanstack/react-router'
import classes from './BrokenPage.module.css'
import { Logo } from './Logo.tsx'
import { t } from './messages.ts'

/** Instead of a page that could not be drawn. It uses little, so that the same error does not break it as well. */
export const BrokenPage = ({ error }: ErrorComponentProps) => (
  <main className={classes.page}>
    <Logo size={56} />
    <Title size="h2">{t.pageBroke}</Title>
    <p>{t.reloadHelps}</p>
    <div className={classes.actions}>
      <Button onClick={() => location.reload()}>{t.reload}</Button>
      <Button component="a" href="/" variant="default">
        {t.toStart}
      </Button>
    </div>
    <code>{String(error)}</code>
  </main>
)
