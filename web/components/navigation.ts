import { IconCards, IconFolders, type IconProps, IconSearch } from '@tabler/icons-react'
import type { ComponentType } from 'react'

type NavigationItem = {
  to: '/karten' | '/sammlung'
  label: string
  icon: ComponentType<IconProps>
}

export const NAVIGATION: NavigationItem[] = [
  { to: '/karten', label: 'Karten', icon: IconSearch },
  { to: '/sammlung', label: 'Sammlung', icon: IconFolders },
]

export const LogoIcon = IconCards
