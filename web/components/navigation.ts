import { IconCards, IconFolders, type IconProps, IconScan, IconSearch, IconStack2 } from '@tabler/icons-react'
import type { ComponentType } from 'react'
import { t } from './messages.ts'

type NavigationItem = {
  to: '/cards' | '/scan' | '/collections' | '/decks' | '/sets'
  label: string
  icon: ComponentType<IconProps>
}

export const NAVIGATION: NavigationItem[] = [
  { to: '/cards', label: t.cards, icon: IconSearch },
  { to: '/scan', label: t.scan, icon: IconScan },
  { to: '/collections', label: t.collections, icon: IconFolders },
  { to: '/decks', label: t.decks, icon: IconCards },
  { to: '/sets', label: t.sets, icon: IconStack2 },
]
