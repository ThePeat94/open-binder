import { ActionIcon, AppShell, Box, Button, Indicator, Tooltip, useMantineColorScheme } from '@mantine/core'
import { useDisclosure, useLocalStorage } from '@mantine/hooks'
import { IconAdjustmentsHorizontal, IconHelp, IconMoon, IconSun } from '@tabler/icons-react'
import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { useImport } from '../api/queries.ts'
import { HelpModal } from '../features/help/HelpModal.tsx'
import { LOCALE_NAME, locale, setLocale } from '../i18n.ts'
import { useInstall } from '../install.ts'
import { useIsWide } from '../useIsWide.ts'
import { useShortcuts } from '../useShortcuts.ts'
import classes from './AppFrame.module.css'
import { InstallHint } from './InstallHint.tsx'
import { t } from './messages.ts'
import { NAVIGATION } from './navigation.ts'
import { StatusBar } from './StatusBar.tsx'
import { runUndo } from './undo.tsx'

type Props = {
  /** Without a header the content fills everything beside the rail, on phones the whole screen. */
  header?: ReactNode
  /** Shown beside the content on wide screens and as a full page on phones. */
  filters?: ReactNode
  filtersActive?: boolean
  /** Label of the button that leads from the filters back to the content on phones. */
  showResults?: string
  /** Details of the selected item. */
  aside?: ReactNode
  children: ReactNode
}

const RAIL_WIDTH = 80
const FILTER_WIDTH = 296
const OTHER_LOCALE = locale === 'en' ? 'de' : 'en'

export function AppFrame({ header, filters, filtersActive = false, showResults, aside, children }: Props) {
  const isWide = useIsWide()
  const [mobileFilters, mobileFilterActions] = useDisclosure(false)
  const [filtersOpen, setFiltersOpen] = useLocalStorage({
    key: 'filters-open',
    defaultValue: true,
    getInitialValueInEffect: false,
  })
  const [help, helpActions] = useDisclosure(false)
  const { colorScheme, toggleColorScheme } = useMantineColorScheme()
  const cardImport = useImport()
  const { isInstalled } = useInstall()

  const filtersVisible = isWide ? filtersOpen : mobileFilters
  const toggleFilters = () => (isWide ? setFiltersOpen(!filtersOpen) : mobileFilterActions.toggle())
  useShortcuts({ f: () => filters && toggleFilters(), z: runUndo, '?': helpActions.open })

  const isFullScreen = header === undefined
  const ColorSchemeIcon = colorScheme === 'dark' ? IconSun : IconMoon
  const colorSchemeLabel = colorScheme === 'dark' ? t.lightDesign : t.darkDesign

  return (
    <AppShell
      layout={isWide ? 'alt' : 'default'}
      header={isFullScreen ? undefined : { height: 'calc(60px + env(safe-area-inset-top))' }}
      navbar={{
        width: RAIL_WIDTH + (filters && filtersOpen ? FILTER_WIDTH : 0),
        breakpoint: 'md',
        collapsed: { mobile: !mobileFilters || !filters },
      }}
      aside={{ width: 380, breakpoint: 'md', collapsed: { mobile: !aside, desktop: !aside } }}
      footer={isFullScreen ? undefined : { height: { base: 60, md: 32 } }}
      padding={isFullScreen ? 0 : 'md'}
      transitionDuration={isWide ? 0 : undefined}
      classNames={{
        header: classes.header,
        navbar: classes.navbar,
        aside: classes.panel,
        footer: classes.footer,
      }}
    >
      {!isFullScreen && (
        <AppShell.Header>
          {filters && (
            <Tooltip label={`${t.filters} (F)`}>
              <Indicator disabled={!filtersActive || filtersVisible} size={9} offset={8}>
                <ActionIcon aria-label={t.filters} aria-expanded={filtersVisible} onClick={toggleFilters}>
                  <IconAdjustmentsHorizontal size={22} />
                </ActionIcon>
              </Indicator>
            </Tooltip>
          )}
          {header}
        </AppShell.Header>
      )}

      <AppShell.Navbar>
        <Box className={classes.rail} visibleFrom="md">
          <NavigationLinks />
          <div className={classes.railEnd}>
            <Tooltip label={LOCALE_NAME[OTHER_LOCALE]} position="right">
              <ActionIcon
                className={classes.locale}
                lang={OTHER_LOCALE}
                aria-label={LOCALE_NAME[OTHER_LOCALE]}
                onClick={() => setLocale(OTHER_LOCALE)}
              >
                {OTHER_LOCALE.toUpperCase()}
              </ActionIcon>
            </Tooltip>
            <Tooltip label={colorSchemeLabel} position="right">
              <ActionIcon aria-label={colorSchemeLabel} onClick={toggleColorScheme}>
                <ColorSchemeIcon size={20} />
              </ActionIcon>
            </Tooltip>
            <Tooltip label={`${t.help} (?)`} position="right">
              <ActionIcon aria-label={t.help} onClick={helpActions.open}>
                <IconHelp size={20} />
              </ActionIcon>
            </Tooltip>
          </div>
        </Box>
        {filters && filtersVisible && (
          <section className={classes.panel} aria-label={t.filters}>
            {filters}
            <Button hiddenFrom="md" className={classes.showResults} onClick={mobileFilterActions.close}>
              {showResults}
            </Button>
            <Box hiddenFrom="md" className={classes.mobileInfo}>
              <Button variant="default" size="xs" onClick={toggleColorScheme}>
                {colorSchemeLabel}
              </Button>
              <Button variant="default" size="xs" lang={OTHER_LOCALE} onClick={() => setLocale(OTHER_LOCALE)}>
                {LOCALE_NAME[OTHER_LOCALE]}
              </Button>
              <Button variant="default" size="xs" onClick={helpActions.open}>
                {t.help}
              </Button>
              {!isInstalled && (
                <Button variant="default" size="xs" component={Link} to="/install">
                  {t.installAsApp}
                </Button>
              )}
              <StatusBar status={cardImport.status} onUpdate={cardImport.start} />
            </Box>
          </section>
        )}
      </AppShell.Navbar>

      <AppShell.Main>
        {!isWide && !isFullScreen && <InstallHint />}
        {children}
      </AppShell.Main>
      <AppShell.Aside>{aside}</AppShell.Aside>
      {!isFullScreen && (
        <AppShell.Footer>
          {isWide ? (
            <StatusBar status={cardImport.status} onUpdate={cardImport.start} />
          ) : (
            <div className={classes.tabs}>
              <NavigationLinks />
            </div>
          )}
        </AppShell.Footer>
      )}
      <HelpModal opened={help} onClose={helpActions.close} />
    </AppShell>
  )
}

function NavigationLinks() {
  return (
    <nav aria-label={t.areas} className={classes.links}>
      {NAVIGATION.map(({ to, label, icon: Icon }) => (
        <Link key={to} to={to} className={classes.link} activeOptions={{ includeSearch: false }}>
          <Icon size={22} stroke={1.8} aria-hidden />
          {label}
        </Link>
      ))}
    </nav>
  )
}
