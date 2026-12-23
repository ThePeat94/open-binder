import { createRootRoute, createRoute, createRouter, redirect, stripSearchParams } from '@tanstack/react-router'
import { z } from 'zod'
import { SORTS } from '../shared/api.ts'
import { SearchPage } from './features/search/SearchPage.tsx'

const defaults = { q: '', sort: 'name', desc: false, prints: false, view: 'grid', card: '' } as const

const searchSchema = z.object({
  q: z.coerce.string().default(defaults.q).catch(defaults.q),
  sort: z.enum(SORTS).default(defaults.sort).catch(defaults.sort),
  desc: z.boolean().default(defaults.desc).catch(defaults.desc),
  prints: z.boolean().default(defaults.prints).catch(defaults.prints),
  view: z.enum(['grid', 'table']).default(defaults.view).catch(defaults.view),
  card: z.string().default(defaults.card).catch(defaults.card),
})
export type PageSearch = z.infer<typeof searchSchema>

const rootRoute = createRootRoute()

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: () => {
    throw redirect({ to: '/karten' })
  },
})

export const cardsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/karten',
  validateSearch: searchSchema,
  search: { middlewares: [stripSearchParams(defaults)] },
  component: SearchPage,
})

export const router = createRouter({ routeTree: rootRoute.addChildren([indexRoute, cardsRoute]) })

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
