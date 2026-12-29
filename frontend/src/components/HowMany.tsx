import classes from './HowMany.module.css'
import { t } from './messages.ts'
import { QuantityStepper } from './QuantityStepper.tsx'

type Props = { label: string; value: number; max: number; onChange: (value: number) => void }

/** Asks for how many of several equal copies something happens. */
export const HowMany = ({ label, value, max, onChange }: Props) => (
  <fieldset className={classes.field}>
    <legend>{label}</legend>
    <QuantityStepper value={value} max={max} label={t.cards} onChange={onChange} />
    <span>{t.ofCopies(max)}</span>
  </fieldset>
)
