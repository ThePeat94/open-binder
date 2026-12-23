import { Button, Popover, VisuallyHidden } from '@mantine/core'
import { IconChevronDown } from '@tabler/icons-react'
import { type Collection, FINISHES } from '../../../shared/collections.ts'
import { EntryFields } from '../card/EntryFields.tsx'
import type { AddDefaults } from '../card/useAddDefaults.ts'
import { FinishSwitch } from './FinishSwitch.tsx'
import classes from './TargetPicker.module.css'

type Props = {
  target: Collection | undefined
  values: AddDefaults
  onChange: (patch: Partial<AddDefaults>) => void
}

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
      <FinishSwitch className={classes.finish} value={values.finish} onChange={onChange} />
    </>
  )
}
