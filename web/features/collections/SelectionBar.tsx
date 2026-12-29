import { ActionIcon, Button, Group, Modal, Text } from '@mantine/core'
import { IconCards, IconFolderShare, IconTag, IconTrash, IconX } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { useBlocker } from '@tanstack/react-router'
import { useState } from 'react'
import type { Copy, CopySearch } from '../../../shared/collections.ts'
import { countCards, useFindCopies, useMoveCopies, useRemoveCopies } from '../../api/collections.ts'
import { useCopyToDeck } from '../../api/decks.ts'
import { collectionsQuery } from '../../api/queries.ts'
import { HowMany } from '../../components/HowMany.tsx'
import { formatCards } from '../../format.ts'
import { ChooseDeck } from '../decks/ChooseDeck.tsx'
import { TagCards } from '../tags/TagCards.tsx'
import { ChooseCollection } from './ChooseCollection.tsx'
import { t } from './messages.tsx'
import classes from './SelectionBar.module.css'
import type { Selection } from './useSelection.ts'

/** From this many cards on, removing them asks first. */
const MANY_CARDS = 100

type Props = { copies: Copy[]; search: CopySearch; selection: Selection }

/** What can be done with the selected cards. It is there while cards are selected. */
export function SelectionBar({ copies, search, selection }: Props) {
  const { add, start, stop } = selection
  const [dialog, setDialog] = useState<'move' | 'copy' | 'tag' | 'remove'>()
  const [quantity, setQuantity] = useState<number>()
  const collections = useQuery(collectionsQuery).data ?? []
  const findAll = useFindCopies(add)
  const move = useMoveCopies(stop)
  const copy = useCopyToDeck()
  const remove = useRemoveCopies(stop)
  const cards = countCards(copies)
  const cannotAct = cards === 0 || move.isPending || copy.isPending || remove.isPending
  const close = () => setDialog(undefined)

  const [first] = copies
  const several = first && copies.length === 1 && first.quantity > 1 ? first : undefined
  const moved = several ? [{ ...several, quantity: quantity ?? several.quantity }] : copies

  useBlocker({
    enableBeforeUnload: false,
    shouldBlockFn: ({ action }) => {
      if (action !== 'BACK') return false
      if (dialog) close()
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
            leftSection={<IconFolderShare size={18} />}
            disabled={cannotAct}
            onClick={() => {
              setQuantity(undefined)
              setDialog('move')
            }}
          >
            {t.move}
          </Button>
          <Button
            variant="default"
            leftSection={<IconCards size={18} />}
            aria-label={t.copyToDeck}
            disabled={cannotAct}
            onClick={() => setDialog('copy')}
          >
            <span className={classes.long}>{t.copyToDeck}</span>
            <span className={classes.short}>{t.toDeck}</span>
          </Button>
          <Button
            variant="default"
            leftSection={<IconTag size={18} />}
            disabled={cannotAct}
            onClick={() => setDialog('tag')}
          >
            {t.tag}
          </Button>
          <Button
            variant="default"
            leftSection={<IconTrash size={18} />}
            disabled={cannotAct}
            onClick={() => (cards < MANY_CARDS ? remove.mutate(copies) : setDialog('remove'))}
          >
            {t.remove}
          </Button>
        </div>
      </div>
      <ChooseCollection
        opened={dialog === 'move'}
        onClose={close}
        title={t.moveCards(formatCards(countCards(moved)))}
        createLabel={t.createAndMove}
        collections={collections.filter(({ id }) => copies.some(({ collectionId }) => collectionId !== id))}
        onChoose={(to) => move.mutate({ to, copies: moved })}
      >
        {several && (
          <div className={classes.howMany}>
            <HowMany
              label={t.howMany}
              value={quantity ?? several.quantity}
              max={several.quantity}
              onChange={setQuantity}
            />
          </div>
        )}
      </ChooseCollection>
      <ChooseDeck
        opened={dialog === 'copy'}
        onClose={close}
        title={t.copyCards(formatCards(cards))}
        onChoose={(deck) => copy.mutate({ deck, copies })}
      />
      <TagCards opened={dialog === 'tag'} onClose={close} copies={copies} onDone={close} />
      <Modal opened={dialog === 'remove'} onClose={close} title={t.removeQuestion(formatCards(cards))}>
        <Text>{t.removeWarning}</Text>
        <Group justify="flex-end" mt="lg">
          <Button variant="default" data-autofocus onClick={close}>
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
