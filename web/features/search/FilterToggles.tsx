import { Input, UnstyledButton } from '@mantine/core'
import type { ReactNode } from 'react'
import classes from './FilterToggles.module.css'

type Option<T> = { value: T; label: string; icon: ReactNode; color?: string }
type Props<T extends string> = { label: string; options: Option<T>[]; value: T[]; onChange: (value: T[]) => void }

/** Buttons that stay pressed. A card has to match one of them. */
export function FilterToggles<T extends string>({ label, options, value, onChange }: Props<T>) {
  return (
    <Input.Wrapper role="group" aria-label={label} label={label} labelElement="div">
      <div className={classes.options}>
        {options.map((option) => {
          const active = value.includes(option.value)
          return (
            <UnstyledButton
              key={option.value}
              className={classes.option}
              style={option.color ? { '--color': option.color } : undefined}
              aria-pressed={active}
              onClick={() =>
                onChange(active ? value.filter((other) => other !== option.value) : [...value, option.value])
              }
            >
              <span className={classes.icon}>{option.icon}</span>
              {option.label}
            </UnstyledButton>
          )
        })}
      </div>
    </Input.Wrapper>
  )
}
