import { IconCards, IconFolders, IconHome, type IconProps, IconScan, IconSearch, IconStack2 } from '@tabler/icons-react'
import type { ComponentType } from 'react'
import { t } from './messages.ts'

type NavigationItem = {
  to: '/' | '/cards' | '/scan' | '/collections' | '/decks' | '/sets'
  label: string
  icon: ComponentType<IconProps>
}

const HOME: NavigationItem = { to: '/', label: t.home, icon: IconHome }
const SCAN: NavigationItem = { to: '/scan', label: t.scan, icon: IconScan }
const COLLECTIONS: NavigationItem = { to: '/collections', label: t.collections, icon: IconFolders }
const DECKS: NavigationItem = { to: '/decks', label: t.decks, icon: IconCards }
const CARDS: NavigationItem = { to: '/cards', label: t.cards, icon: IconSearch }
const SETS: NavigationItem = { to: '/sets', label: t.sets, icon: IconStack2 }

export const SIDEBAR = [HOME, SCAN, COLLECTIONS, DECKS, CARDS, SETS]
/** On phones the thumb reaches the middle best, and the sets are part of the cards. */
export const TABS = [HOME, COLLECTIONS, SCAN, DECKS, CARDS]
