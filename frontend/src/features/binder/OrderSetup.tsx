import { ActionIcon, Select } from '@mantine/core'
import { IconSortAscending, IconSortDescending } from '@tabler/icons-react'
import type { BinderOrder, BinderSort } from '../../shared/collections.ts'
import { t } from './messages.ts'
import classes from './Setup.module.css'

const HIGHEST_FIRST: BinderSort[] = ['price', 'rarity', 'quantity', 'released', 'added']
/** The most useful ones first. */
const SORTS = Object.keys(t.sorts) as BinderSort[]

const withUsualDirection = (by: BinderSort): BinderOrder => ({ by, desc: HIGHEST_FIRST.includes(by) })

type Props = { order: BinderOrder[]; onChange: (order: BinderOrder[]) => void }

export function OrderSetup({ order, onChange }: Props) {
  const optionsFor = (index: number) =>
    SORTS.filter((sort) => !order.some(({ by }, other) => by === sort && other !== index)).map((sort) => ({
      value: sort as string,
      label: t.sorts[sort],
    }))
  const choose = (index: number, by: BinderSort | null) =>
    onChange(order.toSpliced(index, 1, ...(by ? [withUsualDirection(by)] : [])))
  return (
    <fieldset className={classes.part}>
      <legend>{t.order}</legend>
      {t.orders.map((label, index) => {
        const chosen = order[index]
        if (!chosen && index > order.length) return null
        const Icon = chosen?.desc ? IconSortDescending : IconSortAscending
        const name = chosen && t.sorts[chosen.by]
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: the place is what each of them is about
          <div key={index} className={classes.order}>
            <Select
              label={label}
              data={optionsFor(index)}
              value={(chosen?.by as string) ?? null}
              placeholder={t.nothing}
              allowDeselect={false}
              clearable={index > 0}
              clearButtonProps={{ 'aria-label': t.remove(name ?? '') }}
              onChange={(by) => choose(index, by as BinderSort | null)}
            />
            {chosen && name && (
              <ActionIcon
                size={36}
                aria-label={chosen.desc ? t.descending(name) : t.ascending(name)}
                onClick={() => onChange(order.with(index, { ...chosen, desc: !chosen.desc }))}
              >
                <Icon size={20} />
              </ActionIcon>
            )}
          </div>
        )
      })}
    </fieldset>
  )
}
