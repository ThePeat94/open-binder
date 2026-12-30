import { notifications } from '@mantine/notifications'
import { useMutation, useMutationState, useQueryClient } from '@tanstack/react-query'
import { usePutAway } from '../../api/entries.ts'
import { addPile, isPileRefused, undoPile } from '../../api/piles.ts'
import { describeError, isUserData } from '../../api/request.ts'
import { LONG_VISIBLE_MS, showUndo } from '../../components/undo.tsx'
import { formatCards } from '../../format.ts'
import { t as common } from '../../messages.ts'
import type { Collection, Copy } from '../../shared/collections.ts'
import { t } from './messages.ts'
import { putBackRows, stopReading, totalsOf } from './rows.ts'
import { type Pile, updateSession } from './session.ts'

const MUTATION_KEY = ['piles']
const PROBLEM_VISIBLE_MS = 15_000

/** Cards leave the list as a pile. It stays on this device until the server has answered. */
export function usePiles() {
  const client = useQueryClient()
  const loadAgain = () => client.invalidateQueries({ predicate: ({ queryKey }) => isUserData(queryKey) })
  const putAway = usePutAway()
  const { mutate } = useMutation({
    mutationKey: MUTATION_KEY,
    mutationFn: (pile: Pile) => (pile.isUndone ? undoPile(pile.id) : addPile(pile.id, copiesOf(pile))),
    async onSuccess(_, pile) {
      void loadAgain()
      const isFirst = await finish(pile, pile.isUndone)
      if (!isFirst || pile.isUndone) return
      showUndo(common.addedTo(cardsOf(pile), pile.to.name), () => void undo(pile), LONG_VISIBLE_MS, putAway(pile.to))
    },
    async onError(error, pile) {
      const isRefused = !pile.isUndone && isPileRefused(error)
      if (isRefused) {
        // Another device may have deleted the collection.
        void loadAgain()
        await finish(pile, true)
      }
      const consequence = isRefused ? t.backInList : `${describePile(pile)} ${t.tryAgainInList}`
      const message = `${describeError(error)} ${consequence}`
      notifications.show({ color: 'red', message, autoClose: PROBLEM_VISIBLE_MS })
    },
  })
  const undo = async (pile: Pile) => {
    const undone = { ...pile, isUndone: true }
    if (await updateSession(({ piles }) => ({ piles: [...piles, undone] }))) mutate(undone)
  }

  return {
    /** The IDs of the piles that wait for an answer right now. */
    sending: useMutationState({
      filters: { mutationKey: MUTATION_KEY, status: 'pending' },
      select: ({ state }) => (state.variables as Pile).id,
    }),
    send: mutate,
    async addTo({ id, name, binderSheets }: Collection) {
      let pile: Pile | undefined
      const isStored = await updateSession(
        ({ rows, piles }) => {
          if (!rows.length) return {}
          pile = { id: crypto.randomUUID(), to: { id, name, binderSheets }, rows: stopReading(rows) }
          return { rows: [], piles: [...piles, pile] }
        },
        { mayUseReserve: true },
      )
      if (isStored && pile) mutate(pile)
    },
  }
}

const cardsOf = ({ rows }: Pile) => formatCards(totalsOf(rows).cards)

/** Says that nobody knows where the cards are. */
export const describePile = (pile: Pile) => (pile.isUndone ? t.isItUndone : t.hasItArrived)(cardsOf(pile), pile.to.name)

const copiesOf = ({ to, rows }: Pile): Copy[] =>
  rows.map(({ card, finish, language, condition, quantity }) => ({
    cardId: card.id,
    collectionId: to.id,
    finish,
    language,
    condition,
    quantity,
  }))

/** Answers false when another window was faster. */
async function finish(pile: Pile, isBackInList = false): Promise<boolean> {
  let isHere = false
  await updateSession(({ rows, piles }) => {
    const others = piles.filter(({ id, isUndone }) => id !== pile.id || isUndone !== pile.isUndone)
    isHere = others.length < piles.length
    if (!isHere) return {}
    return { rows: isBackInList ? putBackRows(rows, pile.rows) : rows, piles: others }
  })
  return isHere
}
