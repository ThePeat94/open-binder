import { Title } from '@mantine/core'
import { Link, type LinkProps } from '@tanstack/react-router'
import { type ReactNode, useId } from 'react'
import classes from './Shelf.module.css'

type Props = { title: string; more?: Pick<LinkProps, 'to' | 'params'> & { label: string }; children: ReactNode }

/** One part of the start page, with a link to everything of its kind. */
export function Shelf({ title, more, children }: Props) {
  const id = useId()
  return (
    <section className={classes.shelf} aria-labelledby={id}>
      <div className={classes.heading}>
        <Title order={2} size="h3" id={id}>
          {title}
        </Title>
        {more && (
          <Link to={more.to} params={more.params} className={classes.more}>
            {more.label}
          </Link>
        )}
      </div>
      {children}
    </section>
  )
}
