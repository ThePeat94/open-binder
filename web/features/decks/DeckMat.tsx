import { Button, Spoiler } from '@mantine/core'
import { IconPencil, IconPlus, IconSearch } from '@tabler/icons-react'
import { needsCommander } from '../../../shared/deckRules.ts'
import type { DeckDetail } from '../../../shared/decks.ts'
import { ManaSymbol } from '../../components/Mana.tsx'
import { Mat } from '../../components/Mat.tsx'
import buttons from '../../components/matButtons.module.css'
import { FORMAT_LABEL, formatCards, formatPrice } from '../../format.ts'
import classes from './DeckMat.module.css'
import { Labels } from './Labels.tsx'
import { matColors } from './matColors.ts'
import { t } from './messages.ts'
import { commanderSearch, useDeckUrl } from './useDeckSearch.ts'

export function DeckMat({ deck, onEdit }: { deck: DeckDetail; onEdit: () => void }) {
  const { update } = useDeckUrl()
  const { name, format, built, cards, price, colors, labels, note, archived, cover } = deck
  const startsWithCommander = deck.list.length === 0 && needsCommander(format)
  const [color, ...others] = matColors(colors)
  return (
    <Mat color={color} others={others} cover={cover}>
      <h1 className={classes.name}>{name}</h1>
      <div className={classes.facts}>
        {colors.length > 0 && (
          <span className={classes.mana}>
            {colors.map((color) => (
              <ManaSymbol key={color} symbol={color} />
            ))}
          </span>
        )}
        <span>{format ? FORMAT_LABEL[format] : t.noFormat}</span>
        <span>{built ? t.built : t.idea}</span>
        <span>{formatCards(cards)}</span>
        {cards > 0 && <span>{formatPrice(price)}</span>}
        {archived && <span>{t.inArchive}</span>}
      </div>
      <div className={classes.labels}>
        <Labels labels={labels} />
      </div>
      {note && (
        <Spoiler
          maxHeight={46}
          showLabel={t.showMore}
          hideLabel={t.showLess}
          classNames={{ root: classes.note, control: classes.more }}
        >
          {note}
        </Spoiler>
      )}
      <div className={classes.actions}>
        {startsWithCommander ? (
          <Button
            className={buttons.main}
            leftSection={<IconSearch size={18} />}
            onClick={() => update(commanderSearch(format))}
          >
            {t.findCommander}
          </Button>
        ) : (
          <Button
            className={buttons.main}
            leftSection={<IconPlus size={18} />}
            onClick={() => update({ tab: 'search' })}
          >
            {t.addCards}
          </Button>
        )}
        <Button className={`${buttons.other} ${classes.edit}`} aria-label={t.editDeck} onClick={onEdit}>
          <IconPencil size={18} aria-hidden />
          <span className={classes.label}>{t.edit}</span>
        </Button>
        {cover?.artist && <span className={classes.artist}>{t.art(cover.artist)}</span>}
      </div>
    </Mat>
  )
}
