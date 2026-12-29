import type { ComponentProps } from 'react'
import { formatDate } from '../../format.ts'
import { BackfillOffer } from './BackfillOffer.tsx'
import { LazyPriceChart } from './LazyPriceChart.tsx'
import { t } from './messages.ts'
import { Note } from './Note.tsx'

/** The chart, or what to expect while a single day is known. */
export function PriceCurve(props: ComponentProps<typeof LazyPriceChart>) {
  const [first, second] = props.days
  if (!first) return null
  if (second) return <LazyPriceChart {...props} />
  return (
    <>
      <Note>{t.firstDay(formatDate(first))}</Note>
      <BackfillOffer />
    </>
  )
}
