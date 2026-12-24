import { Button, type ButtonProps, Modal, Text, UnstyledButton } from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { IconFolderPlus } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { type Collection, UNSORTED } from '../../../shared/collections.ts'
import { collectionsQuery } from '../../api/queries.ts'
import { formatCards } from '../../format.ts'
import classes from './AddToCollection.module.css'
import { t } from './messages.tsx'
import { NewCollection } from './NewCollection.tsx'

type Props = ButtonProps & { cards: number; onChoose: (collection: Collection) => void }

/** A button that asks for one of the user's collections, or the name of a new one. */
export function AddToCollection({ cards, onChoose, children, ...button }: Props) {
  const [isOpen, { open, close }] = useDisclosure(false)
  const own = (useQuery(collectionsQuery).data ?? []).filter(({ id }) => id !== UNSORTED)
  const choose = (collection: Collection) => {
    close()
    onChoose(collection)
  }
  return (
    <>
      <Button mih={44} leftSection={<IconFolderPlus size={18} />} {...button} onClick={open}>
        {children}
      </Button>
      <Modal opened={isOpen} onClose={close} title={t.add(formatCards(cards))}>
        {own.length > 0 && (
          <ul className={classes.list}>
            {own.map((collection) => (
              <li key={collection.id}>
                <UnstyledButton className={classes.row} onClick={() => choose(collection)}>
                  <span className={classes.name}>{collection.name}</span>
                  <span className={classes.cards}>{formatCards(collection.cards)}</span>
                </UnstyledButton>
              </li>
            ))}
          </ul>
        )}
        <Text fw={600} mb={8}>
          {t.newCollection}
        </Text>
        <NewCollection label={t.createAndAdd} variant={own.length ? 'default' : 'filled'} onCreated={choose} />
      </Modal>
    </>
  )
}
