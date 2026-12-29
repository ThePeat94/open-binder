import { linkOptions } from '@tanstack/react-router'
import type { Tag } from '../../../shared/collections.ts'
import { setTerms } from '../../../shared/query.ts'

export const isSameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

/** The owned cards with a tag, or all of them when none is owned. */
export function cardsLink({ name, cards }: Tag) {
  const search = { q: setTerms('', 'tag', [{ value: name }]) }
  return cards > 0
    ? linkOptions({ to: '/collections/$collectionId', params: { collectionId: 'all' }, search })
    : linkOptions({ to: '/cards', search })
}
