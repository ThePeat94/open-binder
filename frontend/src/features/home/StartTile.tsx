import { IconPlus } from '@tabler/icons-react'
import { Link, type LinkProps } from '@tanstack/react-router'
import classes from './StartTile.module.css'

/** Takes the place of the tiles as long as there are none. */
export function StartTile({ to, title, hint }: Pick<LinkProps, 'to'> & { title: string; hint: string }) {
  return (
    <Link to={to} className={classes.tile}>
      <IconPlus size={24} aria-hidden />
      <span>
        <strong>{title}</strong>
        {hint}
      </span>
    </Link>
  )
}
