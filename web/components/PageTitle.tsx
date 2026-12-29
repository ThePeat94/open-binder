import { ActionIcon, Title } from '@mantine/core'
import { IconArrowLeft } from '@tabler/icons-react'
import { Link, type LinkProps } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import classes from './PageTitle.module.css'

type Props = { children: ReactNode; back?: { to: LinkProps['to']; label: string } }

export function PageTitle({ children, back }: Props) {
  return (
    <div className={classes.title}>
      {back && (
        <ActionIcon component={Link} to={back.to} aria-label={back.label}>
          <IconArrowLeft size={20} />
        </ActionIcon>
      )}
      <Title order={1} size="h3" lineClamp={1}>
        {children}
      </Title>
    </div>
  )
}
