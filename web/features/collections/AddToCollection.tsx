import { Button, type ButtonProps } from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { IconFolderPlus } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { type Collection, UNSORTED } from '../../../shared/collections.ts'
import { collectionsQuery } from '../../api/queries.ts'
import { formatCards } from '../../format.ts'
import { ChooseCollection } from './ChooseCollection.tsx'
import { t } from './messages.tsx'

type Props = ButtonProps & { cards: number; onChoose: (collection: Collection) => void }

/** A button that asks for one of the user's collections, or the name of a new one. */
export function AddToCollection({ cards, onChoose, children, ...button }: Props) {
  const [isOpen, { open, close }] = useDisclosure(false)
  const own = (useQuery(collectionsQuery).data ?? []).filter(({ id }) => id !== UNSORTED)
  return (
    <>
      <Button mih={44} leftSection={<IconFolderPlus size={18} />} {...button} onClick={open}>
        {children}
      </Button>
      <ChooseCollection
        opened={isOpen}
        onClose={close}
        title={t.add(formatCards(cards))}
        createLabel={t.createAndAdd}
        collections={own}
        onChoose={onChoose}
      />
    </>
  )
}
