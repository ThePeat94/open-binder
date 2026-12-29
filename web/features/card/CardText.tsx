import { Anchor, Title } from '@mantine/core'
import { type CardDetail, FORMATS } from '../../../shared/api.ts'
import { ManaText } from '../../components/Mana.tsx'
import { FORMAT_LABEL } from '../../format.ts'
import classes from './CardText.module.css'
import { t } from './messages.ts'

/** What stands on the card, where it may be played and where to read more. */
export function CardText({ card }: { card: CardDetail }) {
  const stats = card.loyalty ? t.loyalty(card.loyalty) : card.power && `${card.power}/${card.toughness}`
  const formats = (status: string) =>
    FORMATS.filter((format) => card.legalities[format] === status)
      .map((format) => FORMAT_LABEL[format])
      .join(', ')
  const rules = [
    { label: t.legalIn, formats: formats('legal') },
    { label: t.restrictedIn, formats: formats('restricted') },
    { label: t.bannedIn, formats: formats('banned') },
  ].filter(({ formats }) => formats)
  return (
    <section className={classes.text}>
      <Title order={3} size="h5">
        {t.rulesText}
      </Title>
      {card.oracleText && (
        <p className={classes.rules}>
          <ManaText text={card.oracleText} />
        </p>
      )}
      {stats && <p className={classes.stats}>{stats}</p>}
      <dl>
        {rules.map(({ label, formats }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{formats}</dd>
          </div>
        ))}
        {card.artist && (
          <div>
            <dt>{t.artist}</dt>
            <dd>{card.artist}</dd>
          </div>
        )}
      </dl>
      <div className={classes.links}>
        {card.cardmarketUrl && (
          <Anchor href={card.cardmarketUrl} target="_blank" rel="noreferrer">
            {t.viewOnCardmarket}
          </Anchor>
        )}
        {card.scryfallUrl && (
          <Anchor href={card.scryfallUrl} target="_blank" rel="noreferrer">
            {t.viewOnScryfall}
          </Anchor>
        )}
      </div>
    </section>
  )
}
