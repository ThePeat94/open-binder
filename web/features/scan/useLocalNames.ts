import { type UseQueryResult, useQueries } from '@tanstack/react-query'
import { useMemo } from 'react'
import { type LocalName, localNameQuery } from '../../api/scan.ts'
import type { SessionRow } from './session.ts'

const keyOf = ({ card, language }: SessionRow) => `${language} ${card.id}`
const dataOf = (results: UseQueryResult<LocalName>[]) => results.map(({ data }) => data?.name ?? null)

/** The rows with the names that their cards have in the chosen languages. Until a name is known, it stays English. */
export function useLocalNames(rows: SessionRow[]): SessionRow[] {
  const foreign = useMemo(
    () => [...new Map(rows.filter(({ language }) => language !== 'en').map((row) => [keyOf(row), row])).values()],
    [rows],
  )
  const names = useQueries({
    queries: foreign.map(({ card, language }) => localNameQuery(card.id, language)),
    combine: dataOf,
  })
  return useMemo(() => {
    const byKey = new Map(foreign.map((row, index) => [keyOf(row), names[index]]))
    return rows.map((row) => {
      const localName = byKey.get(keyOf(row))
      return localName ? { ...row, card: { ...row.card, localName } } : row
    })
  }, [rows, foreign, names])
}
