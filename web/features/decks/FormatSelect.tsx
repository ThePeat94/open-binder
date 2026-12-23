import { Select } from '@mantine/core'
import { FORMATS, type Format } from '../../../shared/api.ts'
import { FORMAT_LABEL } from '../../format.ts'

const OPTIONS: { value: Format | ''; label: string }[] = [
  { value: '', label: 'Ohne Format' },
  ...FORMATS.map((format) => ({ value: format, label: FORMAT_LABEL[format] })),
]

type Props = { label?: string; className?: string; value: Format | null; onChange: (format: Format | null) => void }

export function FormatSelect({ label, className, value, onChange }: Props) {
  return (
    <Select
      label={label}
      aria-label="Format"
      className={className}
      allowDeselect={false}
      data={OPTIONS}
      value={value ?? ''}
      onChange={(format) => onChange(format || null)}
    />
  )
}
