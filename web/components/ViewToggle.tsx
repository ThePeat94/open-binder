import { ActionIcon, Tooltip } from '@mantine/core'
import { IconLayoutGrid, IconTable } from '@tabler/icons-react'
import { useShortcuts } from '../useShortcuts.ts'
import { t } from './messages.ts'

export type View = 'grid' | 'table'

export function ViewToggle({ view, onChange }: { view: View; onChange: (view: View) => void }) {
  const toggle = () => onChange(view === 'grid' ? 'table' : 'grid')
  useShortcuts({ v: toggle })
  const label = view === 'grid' ? t.showAsTable : t.showAsPictures
  return (
    <Tooltip label={`${label} (V)`}>
      <ActionIcon aria-label={label} onClick={toggle}>
        {view === 'grid' ? <IconTable size={22} /> : <IconLayoutGrid size={22} />}
      </ActionIcon>
    </Tooltip>
  )
}
