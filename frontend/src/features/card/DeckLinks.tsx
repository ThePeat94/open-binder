import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { decksQuery } from '../../api/decks.ts'
import { ManaDots } from '../../components/ManaDots.tsx'
import { SECTION_LABEL } from '../../format.ts'
import type { CardDetail } from '../../shared/api.ts'
import classes from './DeckLinks.module.css'
import { t } from './messages.ts'

export function DeckLinks({ links }: { links: CardDetail['decks'] }) {
  const decks = useQuery(decksQuery).data ?? []
  if (!links.length) return null
  return (
    <ul className={classes.links}>
      {links.map(({ id, name, built, section, quantity }) => (
        <li key={`${id} ${section}`}>
          <ManaDots colors={decks.find((deck) => deck.id === id)?.colors ?? []} />
          <Link to="/decks/$deckId" params={{ deckId: String(id) }}>
            {name}
          </Link>
          <span>{t.inSection(quantity, SECTION_LABEL[section], !built)}</span>
        </li>
      ))}
    </ul>
  )
}
