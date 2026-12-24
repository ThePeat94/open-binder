import { SegmentedControl } from '@mantine/core'
import type { Finish } from '../../../shared/collections.ts'
import { FINISH_LABEL } from '../../format.ts'
import { t } from './messages.ts'

type Props = { className?: string; value: Finish; onChange: (patch: { finish: Finish }) => void }

const QUICK_FINISHES: Finish[] = ['nonfoil', 'foil']

/** Always visible, because it is easily forgotten when a foil lies between normal cards. */
export function FinishSwitch({ className, value, onChange }: Props) {
  return (
    <SegmentedControl
      className={className}
      aria-label={t.finish}
      data={QUICK_FINISHES.map((finish) => ({ value: finish, label: FINISH_LABEL[finish] }))}
      value={value}
      onChange={(finish) => onChange({ finish: finish as Finish })}
    />
  )
}
