import { TextInput } from '@mantine/core'
import { IconSearch } from '@tabler/icons-react'
import { useDraft } from '../useDraft.ts'

type Props = {
  label: string
  placeholder?: string
  value: string
  onChange: (value: string) => void
  className?: string | undefined
}

/** Finds something in a list by its name. */
export function SearchField({ label, placeholder = label, value, onChange, className }: Props) {
  const { draft, type, leave } = useDraft(value, onChange)
  return (
    <TextInput
      className={className}
      type="search"
      aria-label={label}
      placeholder={placeholder}
      leftSection={<IconSearch size={17} />}
      value={draft}
      onChange={(event) => type(event.currentTarget.value)}
      onBlur={leave}
    />
  )
}
