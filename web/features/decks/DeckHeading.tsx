import { Menu } from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { IconClipboardText } from '@tabler/icons-react'
import { useNavigate } from '@tanstack/react-router'
import type { DeckDetail } from '../../../shared/decks.ts'
import { PageTitle } from '../../components/PageTitle.tsx'
import { DeckMenu } from './DeckMenu.tsx'
import { EditDeck } from './EditDeck.tsx'
import { t } from './messages.ts'
import { useComparison } from './useComparison.ts'

export function DeckHeading({ deck, onImport }: { deck: DeckDetail; onImport: () => void }) {
  const navigate = useNavigate()
  const [isEditing, editActions] = useDisclosure(false)
  const [isCompared, setCompared] = useComparison()
  return (
    <>
      <PageTitle back={{ to: '/decks', label: t.backToDecks }}>{deck.name}</PageTitle>
      <DeckMenu deck={deck} onEdit={editActions.open} onDeleted={() => void navigate({ to: '/decks' })}>
        <Menu.Item leftSection={<IconClipboardText size={16} />} onClick={onImport}>
          {t.pasteList}
        </Menu.Item>
        <Menu.CheckboxItem closeMenuOnClick checked={isCompared} onChange={setCompared}>
          {t.compare}
        </Menu.CheckboxItem>
        <Menu.Divider />
      </DeckMenu>
      <EditDeck deck={deck} opened={isEditing} onClose={editActions.close} />
    </>
  )
}
