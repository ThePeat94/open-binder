import { IconCards, IconFolders, type IconProps, IconScan, IconSearch, IconStack2 } from '@tabler/icons-react'
import type { ComponentType } from 'react'

type NavigationItem = {
  to: '/cards' | '/scan' | '/collections' | '/decks' | '/sets'
  label: string
  icon: ComponentType<IconProps>
}

export const NAVIGATION: NavigationItem[] = [
  { to: '/cards', label: 'Karten', icon: IconSearch },
  { to: '/scan', label: 'Scannen', icon: IconScan },
  { to: '/collections', label: 'Sammlung', icon: IconFolders },
  { to: '/decks', label: 'Decks', icon: IconCards },
  { to: '/sets', label: 'Sets', icon: IconStack2 },
]
