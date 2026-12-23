import { useState } from 'react'
import type { Color } from '../../shared/api.ts'
import classes from './CardImage.module.css'
import { ManaText } from './Mana.tsx'

type Props = {
  src: string | null | undefined
  card: { name: string; manaCost: string; typeLine: string; oracleText: string; colors: Color[] }
}

export function CardImage({ src, card }: Props) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  if (src && src !== failedSrc) {
    return <img className={classes.card} src={src} alt={card.name} loading="lazy" onError={() => setFailedSrc(src)} />
  }
  const color = card.colors.length > 1 ? 'multi' : (card.colors[0]?.toLowerCase() ?? 'none')
  return (
    <span className={`${classes.card} ${classes.text}`} style={{ '--frame': `var(--mana-${color})` }}>
      <span className={classes.name}>{card.name}</span>
      <span>
        <ManaText text={card.manaCost} />
      </span>
      <span className={classes.type}>{card.typeLine}</span>
      <span className={classes.rules}>
        <ManaText text={card.oracleText} />
      </span>
    </span>
  )
}
