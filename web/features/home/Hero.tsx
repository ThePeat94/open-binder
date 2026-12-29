import { Button } from '@mantine/core'
import { IconFileImport, IconScan, IconSearch } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { CardSummary } from '../../../shared/api.ts'
import { valueQuery } from '../../api/prices.ts'
import { Mat } from '../../components/Mat.tsx'
import buttons from '../../components/matButtons.module.css'
import { formatCards, formatCount, formatPercentChange, formatPrice } from '../../format.ts'
import { CardFan } from './CardFan.tsx'
import classes from './Hero.module.css'
import { t } from './messages.ts'
import { valueTrend } from './trend.ts'

type Props = { cards: number; value: number; latest: CardSummary[]; onImport: () => void }

export function Hero({ cards, value, latest, onImport }: Props) {
  const { data: history } = useQuery({ ...valueQuery(undefined), enabled: cards > 0 })
  const trend = history && valueTrend(history)
  const describe = trend && trend.percent > 0 ? t.more : t.less
  return (
    <Mat color="teal">
      <div className={classes.hero}>
        {cards > 0 ? (
          <div className={classes.numbers}>
            <h1 className={classes.label}>{t.yourCollection}</h1>
            <p className={classes.count}>{formatCards(cards)}</p>
            <p>{t.worth(formatPrice(value))}</p>
            {trend && (
              <p>{describe(formatPercentChange(Math.abs(trend.percent)).replace('+', ''), formatCount(trend.days))}</p>
            )}
          </div>
        ) : (
          <div>
            <h1 className={classes.count}>{t.empty}</h1>
            <p className={classes.intro}>{t.howToStart}</p>
          </div>
        )}
        <div className={classes.actions}>
          <Button component={Link} to="/scan" className={buttons.main} leftSection={<IconScan size={19} />}>
            {t.scanCards}
          </Button>
          <Button component={Link} to="/cards" className={buttons.other} leftSection={<IconSearch size={18} />}>
            {t.findCard}
          </Button>
          {cards === 0 && (
            <Button className={buttons.other} leftSection={<IconFileImport size={18} />} onClick={onImport}>
              {t.importCards}
            </Button>
          )}
        </div>
      </div>
      <CardFan cards={latest} />
    </Mat>
  )
}
