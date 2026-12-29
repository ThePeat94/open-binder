import { TextInput } from '@mantine/core'
import { useDraft } from '../../useDraft.ts'
import { t } from './messages.ts'

type Props = { value: string; onChange: (value: string) => void }

export function RulesTextFilter({ value, onChange }: Props) {
  const { draft, type, leave } = useDraft(value, (text) => onChange(text.trim()))
  return (
    <TextInput
      label={t.rulesText}
      placeholder={t.rulesTextExample}
      value={draft}
      onChange={(event) => type(event.currentTarget.value.replaceAll('"', ''))}
      onBlur={leave}
    />
  )
}
