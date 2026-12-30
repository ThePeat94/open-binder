import type { Copy } from '../shared/collections.ts'
import { Refusal, send } from './request.ts'

const urlOf = (id: string) => `/api/piles/${id}`

/** Both can be repeated with the same ID until there is an answer, and still happen only once. */
export const addPile = (id: string, copies: Copy[]) => send('PUT', urlOf(id), { copies })
export const undoPile = (id: string) => send('DELETE', urlOf(id))

const REFUSALS: Refusal['id'][] = ['invalidInput', 'unknownCard', 'collectionGone']

/** The server looks for a known ID first, so with these answers the pile has never arrived. */
export const isPileRefused = (error: Error) => error instanceof Refusal && REFUSALS.includes(error.id)
