import { Alert, Button, SegmentedControl, Switch, Text, Title, useMantineColorScheme } from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { Link } from '@tanstack/react-router'
import { type ReactNode, useId } from 'react'
import { useBackfill } from '../../api/prices.ts'
import { useImport } from '../../api/queries.ts'
import { useArtworks } from '../../api/scan.ts'
import { AppFrame } from '../../components/AppFrame.tsx'
import { PageTitle } from '../../components/PageTitle.tsx'
import { formatCount, formatDate, formatPercent } from '../../format.ts'
import { LOCALE_NAME, locale, setLocale, textOf } from '../../i18n.ts'
import { useInstall } from '../../install.ts'
import { useIsWide } from '../../useIsWide.ts'
import { useComparison } from '../decks/useComparison.ts'
import { HelpModal } from '../help/HelpModal.tsx'
import { BackfillOffer } from '../prices/BackfillOffer.tsx'
import { t } from './messages.ts'
import classes from './SettingsPage.module.css'

export function SettingsPage() {
  const isWide = useIsWide()
  return (
    <AppFrame
      title={t.settings}
      header={<PageTitle {...(!isWide && { back: { to: '/', label: t.back } })}>{t.settings}</PageTitle>}
    >
      <div className={classes.page}>
        <Appearance />
        <Decks />
        <CardData />
        <App />
        <section>
          <Title order={2} size="h4">
            {t.about}
          </Title>
          <div className={classes.about}>
            <Text>{t.source}</Text>
            <Text>{t.legal}</Text>
            <a href="/licenses.md">{t.licenses}</a>
          </div>
        </section>
      </div>
    </AppFrame>
  )
}

function Appearance() {
  const { colorScheme, setColorScheme } = useMantineColorScheme()
  return (
    <Section title={t.appearance}>
      <Row title={t.language}>
        <SegmentedControl
          aria-label={t.language}
          value={locale}
          onChange={setLocale}
          data={(['en', 'de'] as const).map((value) => ({
            value,
            label: <span lang={value}>{LOCALE_NAME[value]}</span>,
          }))}
        />
      </Row>
      <Row title={t.design}>
        <SegmentedControl
          aria-label={t.design}
          value={colorScheme}
          onChange={setColorScheme}
          data={(['auto', 'light', 'dark'] as const).map((value) => ({ value, label: t.designs[value] }))}
        />
      </Row>
    </Section>
  )
}

function Decks() {
  const [isCompared, setCompared] = useComparison()
  return (
    <Section title={t.decks}>
      <Row title={t.compare} details={t.compareHint}>
        <Switch
          size="md"
          aria-label={t.compare}
          checked={isCompared}
          onChange={(event) => setCompared(event.currentTarget.checked)}
        />
      </Row>
    </Section>
  )
}

function CardData() {
  const { status, start } = useImport()
  const { status: prices } = useBackfill()
  const artworks = useArtworks()
  const pictures = artworks.status
  if (!status) return null
  const isUpdating = status.state === 'running'
  const known = pictures && ([formatCount(pictures.hashed), formatCount(pictures.artworks)] as const)
  return (
    <Section title={t.cardData}>
      <Row
        title={t.allCards}
        details={
          isUpdating
            ? t.updating(formatPercent(status.percent))
            : status.dataFrom
              ? t.printings(formatCount(status.cards), formatDate(status.dataFrom))
              : t.noCardData
        }
        note={t.everyDay}
      >
        <Button variant="default" loading={isUpdating} onClick={start}>
          {t.update}
        </Button>
      </Row>
      {status.error && <Alert color="red" title={textOf(status.error)} />}
      {prices && status.cards > 0 && (
        <Row title={t.oldPrices} details={prices.from ? t.pricesSince(formatDate(prices.from)) : t.noOldPrices}>
          <BackfillOffer />
        </Row>
      )}
      {pictures && known && !pictures.needsCardData && (
        <Row
          title={t.scanner}
          details={pictures.state === 'running' ? t.readingPictures(...known) : t.knownPictures(...known)}
        >
          {pictures.hashed < pictures.artworks && (
            <Button variant="default" loading={pictures.state === 'running'} onClick={artworks.start}>
              {t.readPictures}
            </Button>
          )}
        </Row>
      )}
    </Section>
  )
}

function App() {
  const { isInstalled } = useInstall()
  const [isHelpOpen, help] = useDisclosure(false)
  return (
    <Section title={t.app}>
      <Row title={t.onYourPhone} details={isInstalled && t.isInstalled}>
        {!isInstalled && (
          <Button variant="default" component={Link} to="/install">
            {t.install}
          </Button>
        )}
      </Row>
      <Row title={t.helpTitle} details={t.helpHint}>
        <Button variant="default" onClick={help.open}>
          {t.showHelp}
        </Button>
      </Row>
      <HelpModal opened={isHelpOpen} onClose={help.close} />
    </Section>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id}>
      <Title order={2} size="h4" id={id}>
        {title}
      </Title>
      <div className={classes.rows}>{children}</div>
    </section>
  )
}

type RowProps = { title: string; details?: ReactNode; note?: string; children?: ReactNode }

function Row({ title, details, note, children }: RowProps) {
  return (
    <div className={classes.row}>
      <div className={classes.description}>
        <strong>{title}</strong>
        {details && <span>{details}</span>}
        {note && <span>{note}</span>}
      </div>
      <div className={classes.control}>{children}</div>
    </div>
  )
}
