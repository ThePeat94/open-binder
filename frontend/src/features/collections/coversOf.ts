import type { Collection } from '../../shared/collections.ts'

const COVERS = 5

/** The first covers, for places that stand for all collections. Each card is there only once. */
export const coversOf = (collections: Collection[]) =>
  [...new Map(collections.flatMap(({ cover }) => (cover ? [[cover.cardId, cover] as const] : []))).values()].slice(
    0,
    COVERS,
  )
