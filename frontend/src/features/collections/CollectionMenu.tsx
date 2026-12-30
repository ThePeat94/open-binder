import { ActionIcon, Menu } from '@mantine/core'
import {
  IconDots,
  IconFileExport,
  IconNotebook,
  IconPencil,
  IconPin,
  IconPinnedOff,
  IconTrash,
} from '@tabler/icons-react'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { useUpdateCollection } from '../../api/collections.ts'
import { collectionName } from '../../format.ts'
import { type Collection, UNSORTED } from '../../shared/collections.ts'
import { DeleteCollection } from './DeleteCollection.tsx'
import { EditCollection } from './EditCollection.tsx'
import { t } from './messages.tsx'

type Props = {
  /** Without one the menu is for all cards. Only the user's own collections can be changed. */
  collection?: Collection | undefined
  className?: string | undefined
  onDeleted?: () => void
}

export function CollectionMenu({ collection, className, onDeleted }: Props) {
  const [dialog, setDialog] = useState<'edit' | 'delete'>()
  const close = () => setDialog(undefined)
  const own = collection?.id === UNSORTED ? undefined : collection
  const name = collectionName(collection)
  const update = useUpdateCollection(own?.id ?? UNSORTED)
  const PinIcon = own?.pinned ? IconPinnedOff : IconPin
  return (
    <>
      <Menu position="bottom-end" width={220}>
        <Menu.Target>
          <ActionIcon className={className} aria-label={t.actionsFor(name)}>
            <IconDots size={20} />
          </ActionIcon>
        </Menu.Target>
        <Menu.Dropdown>
          {own && (
            <>
              <Menu.Item
                leftSection={<IconNotebook size={16} />}
                renderRoot={(props) => (
                  <Link {...props} to="/collections/$collectionId/binder" params={{ collectionId: String(own.id) }} />
                )}
              >
                {t.binder}
              </Menu.Item>
              <Menu.Item leftSection={<IconPencil size={16} />} onClick={() => setDialog('edit')}>
                {t.edit}
              </Menu.Item>
              <Menu.Item leftSection={<PinIcon size={16} />} onClick={() => update.mutate({ pinned: !own.pinned })}>
                {own.pinned ? t.unpin : t.pin}
              </Menu.Item>
            </>
          )}
          <Menu.Item
            component="a"
            href={`/api/export${collection ? `?collection=${collection.id}` : ''}`}
            download={`${name}.csv`}
            leftSection={<IconFileExport size={16} />}
          >
            {t.exportCsv}
          </Menu.Item>
          {own && (
            <>
              <Menu.Divider />
              <Menu.Item
                color="var(--danger)"
                leftSection={<IconTrash size={16} />}
                onClick={() => setDialog('delete')}
              >
                {t.delete}
              </Menu.Item>
            </>
          )}
        </Menu.Dropdown>
      </Menu>
      {own && (
        <>
          <EditCollection collection={own} opened={dialog === 'edit'} onClose={close} />
          <DeleteCollection
            collection={own}
            opened={dialog === 'delete'}
            onClose={close}
            onDeleted={onDeleted ?? close}
          />
        </>
      )}
    </>
  )
}
