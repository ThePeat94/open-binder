import { TagsInput } from '@mantine/core'
import { IconPlus } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { decksQuery } from '../../api/decks.ts'
import { isSameName } from '../../isSameName.ts'
import { MAX_LABEL, MAX_LABELS } from '../../shared/decks.ts'
import { labelsOf } from './findDecks.ts'
import classes from './Labels.module.css'
import { t } from './messages.ts'

type Props = { value: string[]; onChange: (labels: string[]) => void }

/** Enter and leaving the field take the best suggestion, so half of a name does not become another label. */
export function LabelsInput({ value, onChange }: Props) {
  const [input, setInput] = useState('')
  const typed = input.trim()
  const known = labelsOf(useQuery(decksQuery).data ?? [])
  const isNew = typed !== '' && ![...known, ...value].some((label) => isSameName(label, typed))
  const distance = (label: string) => {
    if (isSameName(label, typed)) return 0
    return label.toLowerCase().startsWith(typed.toLowerCase()) ? 1 : 2
  }
  const suggestions = known.toSorted((a, b) => distance(a) - distance(b))
  const addTyped = () => {
    const matches = suggestions.filter((label) => label.toLowerCase().includes(typed.toLowerCase()))
    const label = matches.find((label) => !value.includes(label)) ?? typed
    if (typed && value.length < MAX_LABELS && !value.some((other) => isSameName(other, typed)))
      onChange([...value, label])
    setInput('')
  }
  return (
    <TagsInput
      label={t.labels}
      placeholder={value.length ? undefined : t.labelsExample}
      data={isNew ? [...suggestions, typed] : suggestions}
      renderOption={({ option }) =>
        isNew && option.value === typed ? (
          <span className={classes.create}>
            <IconPlus size={16} aria-hidden />
            {t.createLabel(typed)}
          </span>
        ) : (
          option.value
        )
      }
      selectFirstOptionOnChange={typed !== ''}
      acceptValueOnBlur={false}
      onBlur={addTyped}
      maxTags={MAX_LABELS}
      maxLength={MAX_LABEL}
      searchValue={input}
      onSearchChange={setInput}
      value={value}
      onChange={(next) => onChange(next.map((label) => known.find((name) => isSameName(name, label)) ?? label))}
    />
  )
}
