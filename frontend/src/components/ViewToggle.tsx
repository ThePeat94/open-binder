import { ActionIcon, Tooltip } from '@mantine/core'
import { IconLayoutGrid, IconList, IconTable } from '@tabler/icons-react'
import { useShortcuts } from '../useShortcuts.ts'
import { t } from './messages.ts'

export type View = 'grid' | 'table'

const GRIDS = { pictures: t.showAsPictures, tiles: t.showAsTiles }
const ROWS = {
  table: { label: t.showAsTable, Icon: IconTable },
  list: { label: t.showAsList, Icon: IconList },
}

type Props = { view: View; onChange: (view: View) => void; grid?: keyof typeof GRIDS; rows?: keyof typeof ROWS }

export function ViewToggle({ view, onChange, grid = 'pictures', rows = 'table' }: Props) {
  const toggle = () => onChange(view === 'grid' ? 'table' : 'grid')
  useShortcuts({ v: toggle })
  const { label, Icon } = view === 'grid' ? ROWS[rows] : { label: GRIDS[grid], Icon: IconLayoutGrid }
  return (
    <Tooltip label={`${label} (V)`}>
      <ActionIcon aria-label={label} onClick={toggle}>
        <Icon size={22} />
      </ActionIcon>
    </Tooltip>
  )
}
