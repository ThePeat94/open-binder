import { Button, TextInput } from '@mantine/core'
import { useDocumentTitle } from '@mantine/hooks'
import { useMutation } from '@tanstack/react-query'
import type { FormEvent } from 'react'
import { connect, linkError } from '../../api/connection.ts'
import { describeError } from '../../api/request.ts'
import { Intro } from '../../components/Intro.tsx'
import { setConnected } from '../../connection.ts'
import { isHosted } from '../../isHosted.ts'
import classes from './ConnectPage.module.css'
import { t } from './messages.ts'

/** Takes the place of every page until the server knows this device. */
export function ConnectPage() {
  useDocumentTitle(`${t.connectDevice} – Deck Tracker`)
  const { mutate, isPending, error } = useMutation({ mutationFn: connect, onSuccess: () => setConnected(true) })
  const problem = error ?? linkError
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    mutate(String(new FormData(event.currentTarget).get('key')))
  }
  return (
    <main className={classes.page}>
      <Intro title={t.connectDevice}>
        <p>{isHosted ? t.enterGivenKey : t.findKeyInTerminal}</p>
      </Intro>
      <form className={classes.form} onSubmit={submit}>
        <TextInput
          name="key"
          label={t.key}
          description={t.onlyOnce}
          size="md"
          required
          withAsterisk={false}
          autoFocus
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          error={problem && describeError(problem)}
        />
        <Button type="submit" size="md" loading={isPending}>
          {t.connect}
        </Button>
      </form>
    </main>
  )
}
