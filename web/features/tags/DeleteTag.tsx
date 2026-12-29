import { Button, Group, Modal, Text } from '@mantine/core'
import type { Tag } from '../../../shared/collections.ts'
import { useDeleteTag } from '../../api/tags.ts'
import { t } from './messages.ts'

type Props = { tag: Tag; opened: boolean; onClose: () => void }

export function DeleteTag({ tag: { name }, opened, onClose }: Props) {
  const remove = useDeleteTag(name, onClose)
  return (
    <Modal opened={opened} onClose={onClose} title={t.deleteQuestion(name)}>
      <Text>{t.deleteWarning}</Text>
      <Group justify="flex-end" mt="lg">
        <Button variant="default" data-autofocus onClick={onClose}>
          {t.cancel}
        </Button>
        <Button color="red" loading={remove.isPending} onClick={() => remove.mutate(undefined)}>
          {t.deleteTag}
        </Button>
      </Group>
    </Modal>
  )
}
