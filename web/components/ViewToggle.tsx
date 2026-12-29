import { ActionIcon, Tooltip } from '@mantine/core'
import { IconLayoutGrid, IconTable } from '@tabler/icons-react'
import { useShortcuts } from '../useShortcuts.ts'
import { t } from './messages.ts'

export type View = 'grid' | 'table'

type Props = { view: View; onChange: (view: View) => void; labels?: Record<View, string> }

const LABELS: Record<View, string> = { grid: t.showAsPictures, table: t.showAsTable }

export function ViewToggle({ view, onChange, labels = LABELS }: Props) {
  const other = view === 'grid' ? 'table' : 'grid'
  const toggle = () => onChange(other)
  useShortcuts({ v: toggle })
  const label = labels[other]
  return (
    <Tooltip label={`${label} (V)`}>
      <ActionIcon aria-label={label} onClick={toggle}>
        {view === 'grid' ? <IconTable size={22} /> : <IconLayoutGrid size={22} />}
      </ActionIcon>
    </Tooltip>
  )
}
