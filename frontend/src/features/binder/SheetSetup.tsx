import { SegmentedControl, Text } from '@mantine/core'
import { QuantityStepper } from '../../components/QuantityStepper.tsx'
import { MAX_SHEETS } from '../../shared/collections.ts'
import { t } from './messages.ts'
import classes from './Setup.module.css'

const USUAL = [10, 20, 30, 40]

type Props = {
  /** Zero is a binder that is as thick as necessary. */
  sheets: number
  pocketsPerPage: number
  /** What else is good to know about this number. */
  hint?: string | undefined
  onChange: (sheets: number) => void
}

export function SheetSetup({ sheets, pocketsPerPage, hint, onChange }: Props) {
  return (
    <fieldset className={classes.part}>
      <legend>{t.sheetsPerBinder}</legend>
      <SegmentedControl
        fullWidth
        aria-label={t.sheetsPerBinder}
        value={String(sheets)}
        data={[{ value: '0', label: t.anyNumber }, ...USUAL.map(String)]}
        onChange={(chosen) => onChange(Number(chosen))}
      />
      {sheets > 0 && (
        <div className={classes.steppers}>
          <div>
            {t.sheets}
            <QuantityStepper label={t.sheets} value={sheets} max={MAX_SHEETS} onChange={onChange} />
          </div>
        </div>
      )}
      <Text size="xs" c="dimmed">
        {sheets > 0 ? t.sheetsHint(2 * sheets * pocketsPerPage) : t.anyNumberHint}
        {hint && ` ${hint}`}
      </Text>
    </fieldset>
  )
}
