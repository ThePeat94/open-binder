import { IconCards, IconFolders, type IconProps, IconSearch, IconStack2 } from '@tabler/icons-react'
import type { ComponentType } from 'react'

type NavigationItem = {
  to: '/karten' | '/sammlung' | '/decks' | '/sets'
  label: string
  icon: ComponentType<IconProps>
}

export const NAVIGATION: NavigationItem[] = [
  { to: '/karten', label: 'Karten', icon: IconSearch },
  { to: '/sammlung', label: 'Sammlung', icon: IconFolders },
  { to: '/decks', label: 'Decks', icon: IconCards },
  { to: '/sets', label: 'Sets', icon: IconStack2 },
]
