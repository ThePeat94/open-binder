import { Select } from '@mantine/core'
import { FORMATS, type Format } from '../../../shared/api.ts'
import { FORMAT_LABEL } from '../../format.ts'
import { t } from './messages.ts'

const OPTIONS: { value: Format | ''; label: string }[] = [
  { value: '', label: t.noFormat },
  ...FORMATS.map((format) => ({ value: format, label: FORMAT_LABEL[format] })),
]

type Props = { label?: string; className?: string; value: Format | null; onChange: (format: Format | null) => void }

export function FormatSelect({ label, className, value, onChange }: Props) {
  return (
    <Select
      label={label}
      aria-label={t.format}
      className={className}
      allowDeselect={false}
      data={OPTIONS}
      value={value ?? ''}
      onChange={(format) => onChange(format || null)}
    />
  )
}
