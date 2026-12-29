import { Button } from '@mantine/core'
import { IconChevronDown, IconPlus } from '@tabler/icons-react'
import type { ReactNode } from 'react'
import classes from './SplitButton.module.css'

type Look = { variant: 'filled' | 'default'; iconSize?: number }
type Props = Look & { label: string; onClick: () => void; children: ReactNode }

/** Adds the card where it usually goes. The second half, a `MoreButton`, opens other choices. */
export function SplitButton({ label, variant, iconSize = 16, onClick, children }: Props) {
  return (
    <div className={classes.split}>
      <Button
        classNames={{ root: classes.main, label: classes.label }}
        variant={variant}
        leftSection={<IconPlus size={iconSize} />}
        onClick={onClick}
      >
        {label}
      </Button>
      {children}
    </div>
  )
}

/** The target of a menu or a popover, which passes on more properties than the ones named here. */
export const MoreButton = ({ iconSize = 16, ...props }: Look & { onClick?: () => void }) => (
  <Button classNames={{ root: classes.more }} {...props}>
    <IconChevronDown size={iconSize} />
  </Button>
)
