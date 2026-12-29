import { ActionIcon, Menu } from '@mantine/core'
import {
  IconArchive,
  IconArchiveOff,
  IconCopy,
  IconCopyPlus,
  IconDots,
  IconPencil,
  IconPin,
  IconPinnedOff,
  IconTrash,
} from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { type Deck, MAX_DECK_NAME } from '../../../shared/decks.ts'
import { formatDeckText } from '../../../shared/deckText.ts'
import { deckQuery, useArchiveDeck, useCopyDeck, useDeleteDeck, useUpdateDeck } from '../../api/decks.ts'
import { copyText } from '../../copyText.ts'
import { t } from './messages.ts'

type Props = {
  deck: Deck
  onEdit: () => void
  onDeleted?: () => void
  className?: string | undefined
  /** More items for the page of the deck. */
  children?: ReactNode
}

export const DeckMenu = ({ children, className, ...props }: Props) => (
  <Menu position="bottom-end" width={250}>
    <Menu.Target>
      <ActionIcon className={className} aria-label={t.actionsFor(props.deck.name)}>
        <IconDots size={20} />
      </ActionIcon>
    </Menu.Target>
    <Menu.Dropdown>
      {children}
      <Items {...props} />
    </Menu.Dropdown>
  </Menu>
)

const nameCopy = (name: string) => t.copyOf(name.slice(0, MAX_DECK_NAME - 10))

/** Only exists while the menu is open, so the overview loads the cards of a deck when they are needed. */
function Items({ deck, onEdit, onDeleted }: Omit<Props, 'children' | 'className'>) {
  const navigate = useNavigate()
  const { data: detail } = useQuery(deckQuery(deck.id))
  const update = useUpdateDeck(deck.id)
  const archive = useArchiveDeck(deck)
  const remove = useDeleteDeck(onDeleted)
  const duplicate = useCopyDeck(deck.id, ({ id }) =>
    navigate({ to: '/decks/$deckId', params: { deckId: String(id) }, search: {} }),
  )
  const copy = (options: Parameters<typeof formatDeckText>[1], message: string) =>
    detail && void copyText(formatDeckText(detail.list, options), message)
  const { pinned, archived } = deck
  return (
    <>
      <Menu.Item leftSection={<IconPencil size={16} />} onClick={onEdit}>
        {t.edit}
      </Menu.Item>
      {!archived && (
        <Menu.Item
          leftSection={pinned ? <IconPinnedOff size={16} /> : <IconPin size={16} />}
          onClick={() => update.mutate({ pinned: !pinned })}
        >
          {pinned ? t.unpin : t.pin}
        </Menu.Item>
      )}
      <Menu.Item
        leftSection={<IconCopyPlus size={16} />}
        onClick={() => duplicate.mutate({ name: nameCopy(deck.name) })}
      >
        {t.duplicate}
      </Menu.Item>
      <Menu.Divider />
      <Menu.Item
        leftSection={<IconCopy size={16} />}
        disabled={!detail?.list.length}
        onClick={() => copy({}, t.listCopied)}
      >
        {t.copyList}
      </Menu.Item>
      <Menu.Item
        leftSection={<IconCopy size={16} />}
        disabled={!detail?.list.length}
        onClick={() => copy({ printings: false }, t.namesCopied)}
      >
        {t.copyNames}
      </Menu.Item>
      <Menu.Divider />
      <Menu.Item
        leftSection={archived ? <IconArchiveOff size={16} /> : <IconArchive size={16} />}
        onClick={() => archive.mutate(!archived)}
      >
        {archived ? t.unarchive : t.toArchive}
      </Menu.Item>
      <Menu.Item
        color="var(--danger)"
        leftSection={<IconTrash size={16} />}
        disabled={!detail}
        onClick={() => detail && remove.mutate(detail)}
      >
        {t.delete}
      </Menu.Item>
    </>
  )
}
