import { ActionIcon, Button, Group, Modal, Text } from '@mantine/core'
import { IconTrash, IconX } from '@tabler/icons-react'
import { useBlocker } from '@tanstack/react-router'
import { useState } from 'react'
import type { Copy, CopySearch } from '../../../shared/collections.ts'
import { countCards, useFindCopies, useRemoveCopies } from '../../api/collections.ts'
import { formatCards } from '../../format.ts'
import { t } from './messages.tsx'
import classes from './SelectionBar.module.css'
import type { Selection } from './useSelection.ts'

/** From this many cards on, removing them asks first. */
const MANY_CARDS = 100

type Props = { copies: Copy[]; search: CopySearch; selection: Selection }

/** What can be done with the selected cards. It is there while cards are selected. */
export function SelectionBar({ copies, search, selection }: Props) {
  const { add, start, stop } = selection
  const [isAsking, setAsking] = useState(false)
  const findAll = useFindCopies(add)
  const remove = useRemoveCopies(stop)
  const cards = countCards(copies)

  useBlocker({
    enableBeforeUnload: false,
    shouldBlockFn: ({ action }) => {
      if (action !== 'BACK') return false
      if (isAsking) setAsking(false)
      else stop()
      return true
    },
  })

  return (
    <section className={classes.bar} aria-label={t.selectedCards} data-selection-bar>
      <div className={classes.content}>
        <ActionIcon size={40} aria-label={t.endSelection} onClick={stop}>
          <IconX size={20} />
        </ActionIcon>
        <Text className={classes.count} aria-live="polite">
          {formatCards(cards)} <span className={classes.word}>{t.selected}</span>
        </Text>
        <Button
          variant="subtle"
          px={10}
          aria-label={t.selectAll}
          loading={findAll.isPending}
          onClick={() => findAll.mutate(search)}
        >
          <span className={classes.long}>{t.selectAll}</span>
          <span className={classes.short}>{t.all}</span>
        </Button>
        <Button variant="subtle" px={10} aria-label={t.selectNone} disabled={cards === 0} onClick={start}>
          <span className={classes.long}>{t.selectNone}</span>
          <span className={classes.short}>{t.none}</span>
        </Button>
        <div className={classes.actions}>
          <Button
            variant="default"
            leftSection={<IconTrash size={18} />}
            disabled={cards === 0}
            loading={remove.isPending}
            onClick={() => (cards < MANY_CARDS ? remove.mutate(copies) : setAsking(true))}
          >
            {t.remove}
          </Button>
        </div>
      </div>
      <Modal opened={isAsking} onClose={() => setAsking(false)} title={t.removeQuestion(formatCards(cards))}>
        <Text>{t.removeWarning}</Text>
        <Group justify="flex-end" mt="lg">
          <Button variant="default" data-autofocus onClick={() => setAsking(false)}>
            {t.cancel}
          </Button>
          <Button color="red" loading={remove.isPending} onClick={() => remove.mutate(copies)}>
            {t.removeCards}
          </Button>
        </Group>
      </Modal>
    </section>
  )
}
