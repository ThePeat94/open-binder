import { Button, Popover, VisuallyHidden } from '@mantine/core'
import { IconChevronDown } from '@tabler/icons-react'
import { FINISHES } from '../../../shared/collections.ts'
import { CONDITION_LABEL, LANGUAGE_LABEL } from '../../format.ts'
import { EntryFields } from '../card/EntryFields.tsx'
import type { AddDefaults, CopyKind } from '../card/useAddDefaults.ts'
import { FinishSwitch } from './FinishSwitch.tsx'
import classes from './KindPicker.module.css'
import { t } from './messages.ts'

type Props = { values: CopyKind; onChange: (patch: Partial<AddDefaults>) => void }

/** What kind of cards are scanned. It stays the same for the whole stack. */
export function KindPicker({ values, onChange }: Props) {
  const kind = `${LANGUAGE_LABEL[values.language]}, ${CONDITION_LABEL[values.condition]}`
  return (
    <>
      <VisuallyHidden component="h1">{t.scan}</VisuallyHidden>
      <Popover width={300} position="bottom-start" trapFocus shadow="md">
        <Popover.Target>
          <Button
            className={classes.kind}
            h={40}
            variant="default"
            justify="space-between"
            rightSection={<IconChevronDown size={16} />}
            aria-label={t.chosenKind(kind)}
          >
            {kind}
          </Button>
        </Popover.Target>
        <Popover.Dropdown>
          <EntryFields values={values} finishes={[...FINISHES]} onChange={onChange} />
        </Popover.Dropdown>
      </Popover>
      <FinishSwitch className={classes.finish} value={values.finish} onChange={onChange} />
    </>
  )
}
