import { Button, Checkbox, Progress } from '@mantine/core'
import { IconArrowsExchange, IconArrowsMoveHorizontal, IconNotebook } from '@tabler/icons-react'
import { Link } from '@tanstack/react-router'
import { type ReactNode, useId, useMemo, useState } from 'react'
import { useMarkSorted } from '../../api/binder.ts'
import { CardName } from '../../components/CardName.tsx'
import { CardThumb } from '../../components/CardThumb.tsx'
import { describeCopy, describeCopyShort, formatCards, formatCount, fullName, printingCode } from '../../format.ts'
import type { Binder } from '../../shared/collections.ts'
import { describePlace } from '../binder/places.ts'
import { t } from './messages.ts'
import { PocketMap } from './PocketMap.tsx'
import classes from './SortList.module.css'
import { findShift, planSorting, type Step } from './steps.ts'

const countCards = (steps: Step[]) => steps.reduce((sum, { cards }) => sum + cards, 0)

/** What is checked off stays in the list, so that a slip of the finger can be taken back. */
export function SortList({ binder, nothingToDo }: { binder: Binder; nothingToDo: ReactNode }) {
  const { bulk, stops } = useMemo(() => planSorting(binder), [binder])
  const shift = useMemo(() => findShift(binder), [binder])
  const [done, setDone] = useState<ReadonlySet<number>>(new Set())
  const markSorted = useMarkSorted()
  const steps = [...bulk, ...stops.flatMap((stop) => stop.steps)]
  const isDone = ({ entry }: Step) => done.has(entry.id)
  const mark = (marked: Step[], isSorted: boolean) => {
    const changed = marked.filter((step) => isDone(step) !== isSorted)
    const ids = changed.map(({ entry }) => entry.id)
    const apply = (isNow: boolean) =>
      setDone((before) => new Set(isNow ? [...before, ...ids] : [...before].filter((id) => !ids.includes(id))))
    apply(isSorted)
    markSorted.mutate({
      entries: changed.flatMap(({ entries }) => entries),
      isSorted,
      onFailed: () => apply(!isSorted),
    })
  }
  if (steps.length === 0) return nothingToDo

  const cards = countCards(steps)
  const cardsDone = countCards(steps.filter(isDone))
  const part = (name: string, steps: Step[], more?: ReactNode) => (
    <Part key={name} name={name} steps={steps} more={more} isDone={isDone} onMark={mark} pocketsOf={binder} />
  )
  return (
    <>
      <div className={classes.progress}>
        <p aria-live="polite">{t.progress(formatCount(cardsDone), formatCards(cards))}</p>
        <Button variant="subtle" disabled={cardsDone === cards} onClick={() => mark(steps, true)}>
          {t.markAll}
        </Button>
        <Progress className={classes.bar} value={(cardsDone / cards) * 100} aria-hidden />
      </div>
      {cardsDone === cards && <div className={classes.done}>{nothingToDo}</div>}
      {shift && cardsDone < cards && (
        <p className={classes.shift}>
          <IconArrowsMoveHorizontal size={20} aria-hidden />
          {t.shift(shift.cards, fullName(shift.entry.card), describePlace(shift.from), describePlace(shift.to))}
        </p>
      )}
      {bulk.length > 0 && part(t.bulk, bulk)}
      {stops.map(({ name, group, steps }) =>
        part(
          name,
          steps,
          <>
            {group && <span className={classes.group}>{group}</span>}
            <Link
              className={classes.show}
              to="/collections/$collectionId/binder"
              params={{ collectionId: String(steps[0].entry.collectionId) }}
              search={{ at: steps[0].entry.cardId }}
              aria-label={t.showInBinder(name)}
            >
              <IconNotebook size={20} />
            </Link>
          </>,
        ),
      )}
    </>
  )
}

type PartProps = {
  name: string
  more: ReactNode
  steps: Step[]
  isDone: (step: Step) => boolean
  onMark: (steps: Step[], isSorted: boolean) => void
  pocketsOf: Pick<Binder, 'columns' | 'rows'>
}

/** The bulk or one page of the binder. */
function Part({ name, more, steps, isDone, onMark, pocketsOf }: PartProps) {
  const id = useId()
  const finished = steps.filter(isDone).length
  const isFinished = finished === steps.length
  return (
    <section className={classes.part} aria-labelledby={id}>
      <div className={classes.head}>
        <Checkbox
          aria-label={t.markPart(name)}
          checked={isFinished}
          indeterminate={finished > 0 && !isFinished}
          onChange={() => onMark(steps, !isFinished)}
        />
        <h2 id={id}>{name}</h2>
        {more}
      </div>
      <ul>
        {steps.map((step) => (
          <Row key={step.entry.id} step={step} isDone={isDone(step)} onMark={onMark} pocketsOf={pocketsOf} />
        ))}
      </ul>
    </section>
  )
}

type RowProps = { step: Step; isDone: boolean } & Pick<PartProps, 'onMark' | 'pocketsOf'>

function Row({ step, isDone, onMark, pocketsOf: { columns, rows } }: RowProps) {
  const { entry, cards, place, replaced, spare } = step
  const { card } = entry
  const inPockets = cards - spare
  const id = useId()
  return (
    <li>
      <label className={classes.step} htmlFor={id} data-done={isDone || undefined}>
        <Checkbox id={id} checked={isDone} onChange={() => onMark([step], !isDone)} />
        <span className={classes.thumb}>
          <CardThumb src={card.image} />
        </span>
        <span className={classes.text}>
          <span className={classes.name}>
            {inPockets > 1 && `${inPockets}× `}
            <CardName card={card} />
          </span>
          <span className={classes.details}>
            {printingCode(card)}, {describeCopyShort(entry)}
          </span>
          {replaced && (
            <span className={classes.swap}>
              <IconArrowsExchange size={16} aria-hidden />
              {t.swap(describeCopy(replaced))}
            </span>
          )}
          {spare > 0 && <span className={classes.details}>{t.spare(spare)}</span>}
        </span>
        {place && (
          <span className={classes.pocket}>
            <PocketMap columns={columns} rows={rows} pocket={place.pocket} count={inPockets} />
            <span className="numbers">{inPockets > 1 ? t.pocketsFrom(place.pocket) : t.pocket(place.pocket)}</span>
          </span>
        )}
      </label>
    </li>
  )
}
