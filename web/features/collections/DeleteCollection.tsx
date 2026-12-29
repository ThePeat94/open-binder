import { Button, Group, Modal, Text } from '@mantine/core'
import type { Collection } from '../../../shared/collections.ts'
import { useDeleteCollection } from '../../api/collections.ts'
import { formatCards } from '../../format.ts'
import { t } from './messages.tsx'

type Props = { collection: Collection; opened: boolean; onClose: () => void; onDeleted: () => void }

export function DeleteCollection({ collection: { id, name, cards }, opened, onClose, onDeleted }: Props) {
  const remove = useDeleteCollection(onDeleted)
  return (
    <Modal opened={opened} onClose={onClose} title={t.deleteQuestion(name)}>
      <Text>{cards > 0 ? t.deleteWarning(formatCards(cards)) : t.collectionIsEmpty}</Text>
      <Group justify="flex-end" mt="lg">
        <Button variant="default" data-autofocus onClick={onClose}>
          {t.cancel}
        </Button>
        <Button color="red" loading={remove.isPending} onClick={() => remove.mutate(id)}>
          {t.deleteCollection}
        </Button>
      </Group>
    </Modal>
  )
}
