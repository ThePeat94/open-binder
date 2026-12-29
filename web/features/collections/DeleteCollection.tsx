import { Button, Group, Modal, Radio, Stack, Text } from '@mantine/core'
import { useState } from 'react'
import type { Collection } from '../../../shared/collections.ts'
import { useDeleteCollection } from '../../api/collections.ts'
import { formatCards } from '../../format.ts'
import { useAddDefaults } from '../card/useAddDefaults.ts'
import { t } from './messages.tsx'

type FormProps = { collection: Collection; onClose: () => void; onDeleted: () => void }

export function DeleteCollection({ opened, ...props }: FormProps & { opened: boolean }) {
  return (
    <Modal opened={opened} onClose={props.onClose} title={t.deleteQuestion(props.collection.name)}>
      <Form {...props} />
    </Modal>
  )
}

function Form({ collection, onClose, onDeleted }: FormProps) {
  const { cards } = collection
  const [keepCards, setKeepCards] = useState(true)
  const [{ collectionId, ...kind }, setDefaults] = useAddDefaults()
  const remove = useDeleteCollection(collection, () => {
    if (collectionId === collection.id) setDefaults(kind)
    onDeleted()
  })
  return (
    <>
      {cards > 0 && (
        <Radio.Group
          mb="md"
          label={t.whatAboutCards(formatCards(cards), cards)}
          value={keepCards ? 'keep' : 'delete'}
          onChange={(value) => setKeepCards(value === 'keep')}
        >
          <Stack gap="sm" mt="sm">
            <Radio value="keep" label={t.keepCards} description={t.keptCards} />
            <Radio value="delete" label={t.deleteCards} description={t.deletedCards} />
          </Stack>
        </Radio.Group>
      )}
      <Text>{t.undoDeleting}</Text>
      <Group justify="flex-end" mt="lg">
        <Button variant="default" data-autofocus onClick={onClose}>
          {t.cancel}
        </Button>
        <Button color="red" loading={remove.isPending} onClick={() => remove.mutate(keepCards)}>
          {t.deleteCollection}
        </Button>
      </Group>
    </>
  )
}
