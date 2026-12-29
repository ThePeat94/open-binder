import { Modal, Text } from '@mantine/core'
import type { Collection } from '../../../shared/collections.ts'
import { ChoiceList } from '../../components/ChoiceList.tsx'
import { collectionName } from '../../format.ts'
import { t } from './messages.tsx'
import { NewCollection } from './NewCollection.tsx'

type Props = {
  opened: boolean
  onClose: () => void
  title: string
  /** For the button that creates a collection and chooses it. */
  createLabel: string
  collections: Collection[]
  onChoose: (collection: Collection) => void
}

/** Asks for one of the user's collections, or the name of a new one. */
export function ChooseCollection({ opened, onClose, title, createLabel, collections, onChoose }: Props) {
  const choices = collections.map((collection) => ({ ...collection, name: collectionName(collection) }))
  const choose = (collection: Collection) => {
    onClose()
    onChoose(collection)
  }
  return (
    <Modal opened={opened} onClose={onClose} title={title}>
      <ChoiceList choices={choices} onChoose={choose} />
      <Text fw={600} mb={8}>
        {t.newCollection}
      </Text>
      <NewCollection label={createLabel} variant={choices.length ? 'default' : 'filled'} onCreated={choose} />
    </Modal>
  )
}
