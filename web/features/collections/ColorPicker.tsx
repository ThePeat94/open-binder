import { Input } from '@mantine/core'
import { useId } from 'react'
import { COLLECTION_COLORS, type CollectionColor } from '../../../shared/collections.ts'
import classes from './ColorPicker.module.css'
import { t } from './messages.tsx'

type Props = { value: CollectionColor; onChange: (color: CollectionColor) => void }

export function ColorPicker({ value, onChange }: Props) {
  const name = useId()
  return (
    <Input.Wrapper label={t.color} labelElement="div">
      <div className={classes.colors} role="radiogroup" aria-label={t.color}>
        {COLLECTION_COLORS.map((color) => (
          <input
            key={color}
            type="radio"
            name={name}
            className={classes.color}
            data-color={color}
            aria-label={t.colors[color]}
            title={t.colors[color]}
            checked={color === value}
            onChange={() => onChange(color)}
          />
        ))}
      </div>
    </Input.Wrapper>
  )
}
