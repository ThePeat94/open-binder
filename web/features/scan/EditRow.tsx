import { useState } from 'react'
import type { Language } from '../../../shared/collections.ts'
import { HowMany } from '../../components/HowMany.tsx'
import classes from './EditRow.module.css'
import { KindSwitch } from './KindSwitch.tsx'
import { t } from './messages.ts'
import { PrintingChoice } from './PrintingChoice.tsx'
import type { OwnKind, ScannedCard, SessionRow } from './session.ts'

type Props = {
  row: SessionRow
  languages: Language[]
  onChangeKind: (change: Partial<OwnKind>, quantity: number) => void
  onChoosePrinting: (printing: ScannedCard, quantity: number) => void
}

/** Changes all copies of a scanned card or some of them. */
export function EditRow({ row, languages, onChangeKind, onChoosePrinting }: Props) {
  const [part, setPart] = useState<number>()
  const copies = Math.min(part ?? row.quantity, row.quantity)
  return (
    <div className={classes.edit}>
      {row.quantity > 1 && !row.isReading && (
        <HowMany label={t.howManyToChange} value={copies} max={row.quantity} onChange={setPart} />
      )}
      <KindSwitch row={row} languages={languages} onChange={(_, change) => onChangeKind(change, copies)} />
      {row.printings.length > 1 && !row.isReading && (
        <PrintingChoice row={row} onChoose={(printing) => onChoosePrinting(printing, copies)} />
      )}
    </div>
  )
}
