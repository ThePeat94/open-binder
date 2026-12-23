import { Button, Popover, SegmentedControl, VisuallyHidden } from '@mantine/core'
import { IconChevronDown } from '@tabler/icons-react'
import { type Collection, FINISHES, type Finish } from '../../../shared/collections.ts'
import { FINISH_LABEL } from '../../format.ts'
import { EntryFields } from '../card/EntryFields.tsx'
import type { AddDefaults } from '../card/useAddDefaults.ts'
import classes from './TargetPicker.module.css'

type Props = {
  target: Collection | undefined
  values: AddDefaults
  onChange: (patch: Partial<AddDefaults>) => void
}

const QUICK_FINISHES: Finish[] = ['nonfoil', 'foil']

/** Where the scanned cards go and what kind they are. It stays the same for the whole stack. */
export function TargetPicker({ target, values, onChange }: Props) {
  return (
    <>
      <VisuallyHidden component="h1">Scannen</VisuallyHidden>
      <Popover width={300} position="bottom-start" trapFocus shadow="md">
        <Popover.Target>
          <Button
            className={classes.target}
            h={40}
            variant="default"
            justify="space-between"
            rightSection={<IconChevronDown size={16} />}
            aria-label={`Ziel: ${target?.name ?? 'Meine Sammlung'}. Kollektion, Sprache und Zustand wählen`}
          >
            {target?.name ?? 'Meine Sammlung'}
          </Button>
        </Popover.Target>
        <Popover.Dropdown>
          <EntryFields values={{ ...values, collectionId: target?.id }} finishes={[...FINISHES]} onChange={onChange} />
        </Popover.Dropdown>
      </Popover>
      <SegmentedControl
        className={classes.finish}
        aria-label="Ausführung"
        data={QUICK_FINISHES.map((finish) => ({ value: finish, label: FINISH_LABEL[finish] }))}
        value={values.finish}
        onChange={(finish) => onChange({ finish: finish as Finish })}
      />
    </>
  )
}
