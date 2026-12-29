import { Popover, UnstyledButton } from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { IconCheck } from '@tabler/icons-react'
import type { ReactElement } from 'react'
import { FINISHES, type Finish } from '../../../shared/collections.ts'
import { CollectionMark } from '../../components/CollectionMark.tsx'
import { collectionName } from '../../format.ts'
import classes from './AddOptions.module.css'
import { EntryFields } from './EntryFields.tsx'
import { t } from './messages.ts'
import { useAddCard } from './useAddCard.ts'
import { pickFinish } from './useAddDefaults.ts'

type Props = {
  /** The finishes of the open card. */
  finishes?: Finish[]
  position?: 'bottom-start' | 'bottom-end'
  /** The button that opens and closes the choice. */
  children: (toggle: () => void) => ReactElement
}

/** Asks where added cards go and what kind of copies they are. The answer stays until the next change. */
export function AddOptions({ finishes = [...FINISHES], position = 'bottom-start', children }: Props) {
  const { collections, target, defaults, setDefaults } = useAddCard()
  const [opened, { close, toggle }] = useDisclosure(false)
  return (
    <Popover opened={opened} onDismiss={close} width={300} position={position} trapFocus returnFocus shadow="md">
      <Popover.Target>{children(toggle)}</Popover.Target>
      <Popover.Dropdown p="xs">
        <ul className={classes.collections} aria-label={t.collection}>
          {collections.map((collection) => (
            <li key={collection.id}>
              <UnstyledButton
                className={classes.collection}
                aria-pressed={collection.id === target?.id}
                data-autofocus={collection.id === target?.id || undefined}
                onClick={() => {
                  setDefaults({ ...defaults, collectionId: collection.id })
                  close()
                }}
              >
                <CollectionMark color={collection.color} />
                <span className={classes.name}>{collectionName(collection)}</span>
                {collection.id === target?.id && <IconCheck size={18} aria-hidden />}
              </UnstyledButton>
            </li>
          ))}
        </ul>
        <div className={classes.kind}>
          <EntryFields
            values={{ ...defaults, finish: pickFinish(finishes, defaults.finish), collectionId: undefined }}
            finishes={finishes}
            onChange={(patch) => setDefaults({ ...defaults, ...patch })}
          />
        </div>
      </Popover.Dropdown>
    </Popover>
  )
}
