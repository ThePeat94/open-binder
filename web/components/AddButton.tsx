import { ActionIcon } from '@mantine/core'
import { IconPlus } from '@tabler/icons-react'

type Props = { label: string; loading?: boolean; onClick: () => void }

/** Lies on a card image. */
export function AddButton({ label, loading, onClick }: Props) {
  return (
    <ActionIcon variant="default" radius="xl" loading={loading} aria-label={label} onClick={onClick}>
      <IconPlus size={18} />
    </ActionIcon>
  )
}
