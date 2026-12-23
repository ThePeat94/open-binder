import { IconCards, IconFolders, type IconProps, IconScan, IconSearch, IconStack2 } from '@tabler/icons-react'
import type { ComponentType } from 'react'

type NavigationItem = {
  to: '/karten' | '/scannen' | '/sammlung' | '/decks' | '/sets'
  label: string
  icon: ComponentType<IconProps>
}

export const NAVIGATION: NavigationItem[] = [
  { to: '/karten', label: 'Karten', icon: IconSearch },
  { to: '/scannen', label: 'Scannen', icon: IconScan },
  { to: '/sammlung', label: 'Sammlung', icon: IconFolders },
  { to: '/decks', label: 'Decks', icon: IconCards },
  { to: '/sets', label: 'Sets', icon: IconStack2 },
]
