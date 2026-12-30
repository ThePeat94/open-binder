import { SegmentedControl } from '@mantine/core'
import { QuantityStepper } from '../../components/QuantityStepper.tsx'
import { MAX_POCKETS } from '../../shared/collections.ts'
import { t } from './messages.ts'
import classes from './Setup.module.css'

export type PocketCount = { columns: number; rows: number }

/** The pages that shops sell. */
const USUAL: PocketCount[] = [
  { columns: 2, rows: 2 },
  { columns: 3, rows: 3 },
  { columns: 4, rows: 3 },
  { columns: 4, rows: 4 },
]
const toKey = ({ columns, rows }: PocketCount) => `${columns}×${rows}`

type Props = { pockets: PocketCount; onChange: (pockets: PocketCount) => void }

export function PocketSetup({ pockets, onChange }: Props) {
  const { columns, rows } = pockets
  return (
    <fieldset className={classes.part}>
      <legend>{t.pocketsPerPage}</legend>
      <SegmentedControl
        fullWidth
        aria-label={t.pocketsPerPage}
        value={toKey(pockets)}
        data={USUAL.map((usual) => ({ value: toKey(usual), label: <PagePicture {...usual} /> }))}
        onChange={(key) => {
          const chosen = USUAL.find((usual) => toKey(usual) === key)
          if (chosen) onChange(chosen)
        }}
      />
      <div className={classes.steppers}>
        <div>
          {t.columns}
          <QuantityStepper
            label={t.columns}
            value={columns}
            max={MAX_POCKETS}
            onChange={(next) => onChange({ columns: next, rows })}
          />
        </div>
        <div>
          {t.rows}
          <QuantityStepper
            label={t.rows}
            value={rows}
            max={MAX_POCKETS}
            onChange={(next) => onChange({ columns, rows: next })}
          />
        </div>
      </div>
    </fieldset>
  )
}

function PagePicture({ columns, rows }: PocketCount) {
  return (
    <span className={classes.usual}>
      <svg
        viewBox={`0 0 ${columns * 8 - 2} ${rows * 11 - 2}`}
        height={rows * 6}
        role="img"
        aria-label={toKey({ columns, rows })}
      >
        {Array.from({ length: columns * rows }, (_, index) => (
          <rect
            // biome-ignore lint/suspicious/noArrayIndexKey: the pockets never change their place
            key={index}
            x={(index % columns) * 8}
            y={Math.floor(index / columns) * 11}
            width={6}
            height={9}
            rx={1.2}
          />
        ))}
      </svg>
      {columns * rows}
    </span>
  )
}
