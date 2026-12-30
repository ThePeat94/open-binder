import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  redirect,
  stripSearchParams,
} from '@tanstack/react-router'
import { z } from 'zod'
import { BrokenPage } from './components/BrokenPage.tsx'
import { HomePage } from './features/home/HomePage.tsx'
import { FORMATS, SORTS } from './shared/api.ts'
import { ENTRY_SORTS } from './shared/collections.ts'
import { SECTIONS } from './shared/decks.ts'
import { MOVER_PERIODS } from './shared/prices.ts'

/** A wrong value in the URL falls back to the default instead of breaking the page. */
const withDefault = <T,>(schema: z.ZodType<T>, value: T) => schema.default(value as never).catch(value as never)

const card = withDefault(z.string(), '')
const q = withDefault(z.coerce.string(), '')
const view = z.enum(['grid', 'table'])

const rootRoute = createRootRoute()

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  validateSearch: z.object({
    days: withDefault(z.literal(MOVER_PERIODS), 7),
    by: withDefault(z.enum(['percent', 'amount']), 'percent'),
    card,
  }),
  search: { middlewares: [stripSearchParams({ days: 7, by: 'percent', card: '' })] },
  component: HomePage,
})

const cardsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/cards',
  validateSearch: z.object({
    q,
    sort: withDefault(z.enum(SORTS), 'released'),
    desc: withDefault(z.boolean(), true),
    prints: withDefault(z.boolean(), false),
    view: withDefault(view, 'grid'),
    card,
  }),
  search: {
    middlewares: [stripSearchParams({ q: '', sort: 'released', desc: true, prints: false, view: 'grid', card: '' })],
  },
  component: lazyRouteComponent(() => import('./features/search/SearchPage.tsx'), 'SearchPage'),
})

const scanRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/scan',
  validateSearch: z.object({ sheet: withDefault(z.enum(['', 'cards', 'settings', 'tips']), ''), card }),
  search: { middlewares: [stripSearchParams({ sheet: '', card: '' })] },
  component: lazyRouteComponent(() => import('./features/scan/ScanPage.tsx'), 'ScanPage'),
})

const collectionsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/collections',
  validateSearch: z.object({ q }),
  search: { middlewares: [stripSearchParams({ q: '' })] },
  component: lazyRouteComponent(() => import('./features/collections/CollectionsPage.tsx'), 'CollectionsPage'),
})

const collectionRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/collections/$collectionId',
  // An open dialog or a selection must not stay for the next collection.
  remountDeps: ({ params }) => params,
  validateSearch: z.object({
    q,
    sort: withDefault(z.enum(ENTRY_SORTS), 'added'),
    desc: withDefault(z.boolean(), true),
    view: withDefault(view, 'grid'),
    card,
  }),
  search: { middlewares: [stripSearchParams({ q: '', sort: 'added', desc: true, view: 'grid', card: '' })] },
  component: lazyRouteComponent(() => import('./features/collections/CollectionPage.tsx'), 'CollectionPage'),
})

const binderRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/collections/$collectionId/binder',
  remountDeps: ({ params }) => params,
  /** `at` is a card too, but only its pocket is shown and not its details. */
  validateSearch: z.object({ card, at: card }),
  search: { middlewares: [stripSearchParams({ card: '', at: '' })] },
  component: lazyRouteComponent(() => import('./features/binder/BinderPage.tsx'), 'BinderPage'),
})

const sortRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/collections/$collectionId/sort',
  remountDeps: ({ params }) => params,
  component: lazyRouteComponent(() => import('./features/sorting/SortPage.tsx'), 'SortPage'),
})

const tagsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/collections/tags',
  component: lazyRouteComponent(() => import('./features/tags/TagsPage.tsx'), 'TagsPage'),
})

const decksRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/decks',
  validateSearch: z.object({
    q,
    format: withDefault(z.enum(['', ...FORMATS, 'none']), ''),
    colors: withDefault(z.string().regex(/^(w?u?b?r?g?|c)$/), ''),
    label: withDefault(z.coerce.string(), ''),
    archive: withDefault(z.boolean(), false),
  }),
  search: { middlewares: [stripSearchParams({ q: '', format: '', colors: '', label: '', archive: false })] },
  component: lazyRouteComponent(() => import('./features/decks/DecksPage.tsx'), 'DecksPage'),
})

const deckRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/decks/$deckId',
  remountDeps: ({ params }) => params,
  validateSearch: z.object({
    tab: withDefault(z.enum(['deck', 'search', 'stats']), 'deck'),
    q,
    sort: withDefault(z.enum(SORTS), 'released'),
    desc: withDefault(z.boolean(), true),
    /** Also cards that the format or the commander does not allow. */
    all: withDefault(z.boolean(), false),
    /** Where the search adds cards. */
    to: withDefault(z.enum(SECTIONS), 'main'),
    card,
  }),
  search: {
    middlewares: [
      stripSearchParams({ tab: 'deck', q: '', sort: 'released', desc: true, all: false, to: 'main', card: '' }),
    ],
  },
  component: lazyRouteComponent(() => import('./features/decks/DeckPage.tsx'), 'DeckPage'),
})

const setsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/sets',
  validateSearch: z.object({ q, all: withDefault(z.boolean(), false) }),
  search: { middlewares: [stripSearchParams({ q: '', all: false })] },
  component: lazyRouteComponent(() => import('./features/sets/SetsPage.tsx'), 'SetsPage'),
})

const setRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/sets/$code',
  validateSearch: z.object({ show: withDefault(z.enum(['all', 'owned', 'missing']), 'all'), card }),
  search: { middlewares: [stripSearchParams({ show: 'all', card: '' })] },
  component: lazyRouteComponent(() => import('./features/sets/SetPage.tsx'), 'SetPage'),
})

const setBinderRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/sets/$code/binder',
  remountDeps: ({ params }) => params,
  validateSearch: z.object({ card }),
  search: { middlewares: [stripSearchParams({ card: '' })] },
  component: lazyRouteComponent(() => import('./features/binder/SetBinderPage.tsx'), 'SetBinderPage'),
})

const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/settings',
  component: lazyRouteComponent(() => import('./features/settings/SettingsPage.tsx'), 'SettingsPage'),
})

const installRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/install',
  component: lazyRouteComponent(() => import('./features/install/InstallPage.tsx'), 'InstallPage'),
})

/** Links from before the paths were English, and typing mistakes. */
const unknownRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '$',
  beforeLoad: () => {
    throw redirect({ to: '/' })
  },
})

export const router = createRouter({
  routeTree: rootRoute.addChildren([
    indexRoute,
    cardsRoute,
    scanRoute,
    collectionsRoute,
    collectionRoute,
    binderRoute,
    sortRoute,
    tagsRoute,
    decksRoute,
    deckRoute,
    setsRoute,
    setRoute,
    setBinderRoute,
    settingsRoute,
    installRoute,
    unknownRoute,
  ]),
  defaultPreload: 'intent',
  defaultErrorComponent: BrokenPage,
  scrollRestoration: true,
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
