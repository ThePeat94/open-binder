import { SegmentedControl } from '@mantine/core'
import { useNavigate } from '@tanstack/react-router'
import { t } from './messages.ts'

/** On phones the sets have no place in the navigation, so they are the second page of the cards. */
export function CardsTabs({ value }: { value: '/cards' | '/sets' }) {
  const navigate = useNavigate()
  return (
    <SegmentedControl
      hiddenFrom="md"
      fullWidth
      mb="md"
      aria-label={t.cards}
      value={value}
      onChange={(to) => void navigate({ to })}
      data={[
        { value: '/cards', label: t.allCards },
        { value: '/sets', label: t.sets },
      ]}
    />
  )
}
