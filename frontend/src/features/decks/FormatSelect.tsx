import { Select } from '@mantine/core'
import { FORMAT_LABEL } from '../../format.ts'
import { FORMATS, type Format } from '../../shared/api.ts'
import { t } from './messages.ts'

const OPTIONS: { value: Format | ''; label: string }[] = [
  { value: '', label: t.noFormat },
  ...FORMATS.map((format) => ({ value: format, label: FORMAT_LABEL[format] })),
]

type Props = { value: Format | null; onChange: (format: Format | null) => void }

export function FormatSelect({ value, onChange }: Props) {
  return (
    <Select
      label={t.format}
      allowDeselect={false}
      data={OPTIONS}
      value={value ?? ''}
      onChange={(format) => onChange(format || null)}
    />
  )
}
