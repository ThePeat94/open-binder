import { TagsInput } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import type { CardDetail } from '../../../shared/api.ts'
import { useSetTags } from '../../api/collections.ts'
import { tagsQuery } from '../../api/queries.ts'

export function CardTags({ card }: { card: CardDetail }) {
  const tags = useQuery(tagsQuery).data ?? []
  const setTags = useSetTags(card.oracleId)
  return (
    <TagsInput
      label="Tags"
      placeholder={card.tags.length ? undefined : 'Trade, Commander-Staple …'}
      data={tags.map((tag) => tag.name)}
      value={setTags.isPending ? setTags.variables : card.tags}
      onChange={(next) => setTags.mutate(next)}
    />
  )
}
