import { Button, type ButtonProps } from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { IconFolderPlus } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { collectionsQuery } from '../../api/collections.ts'
import { formatCards } from '../../format.ts'
import { type Collection, UNSORTED } from '../../shared/collections.ts'
import { ChooseCollection } from './ChooseCollection.tsx'
import { t } from './messages.tsx'
import { useAddTarget } from './useAddTarget.ts'

type Props = ButtonProps & {
  cards: number
  /** Not offered, because there is a button for it already. */
  except?: Collection | undefined
  onChoose: (collection: Collection) => void
}

/** A button that asks for one of the user's collections, or the name of a new one. The one that gets new cards comes first. */
export function AddToCollection({ cards, except, onChoose, children, ...button }: Props) {
  const [isOpen, { open, close }] = useDisclosure(false)
  const target = useAddTarget()
  const own = (useQuery(collectionsQuery).data ?? [])
    .filter(({ id }) => id !== UNSORTED && id !== except?.id)
    .toSorted((a, b) => Number(b.id === target?.id) - Number(a.id === target?.id))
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
