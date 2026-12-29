import { ActionIcon, AppShell, Box, Button, Indicator, Tooltip } from '@mantine/core'
import { useDisclosure, useDocumentTitle, useLocalStorage } from '@mantine/hooks'
import { IconAdjustmentsHorizontal } from '@tabler/icons-react'
import type { ReactNode } from 'react'
import { HelpModal } from '../features/help/HelpModal.tsx'
import { useIsWide } from '../useIsWide.ts'
import { useShortcuts } from '../useShortcuts.ts'
import classes from './AppFrame.module.css'
import { t } from './messages.ts'
import { Sidebar } from './Sidebar.tsx'
import { Tabs } from './Tabs.tsx'
import { runUndo } from './undo.tsx'

type Props = {
  /** Of the window and in the history of the browser. */
  title?: string | undefined
  /** Stays at the top while the page scrolls. */
  header?: ReactNode
  /** The content gets everything beside the navigation, on phones the whole screen. */
  isFullScreen?: boolean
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
const SIDEBAR_WIDTH = 224
const FILTER_WIDTH = 280

export function AppFrame({
  title,
  header,
  isFullScreen = false,
  filters,
  filtersActive = false,
  showResults,
  aside,
  children,
}: Props) {
  useDocumentTitle(title ? `${title} – Deck Tracker` : 'Deck Tracker')
  const isWide = useIsWide()
  const [mobileFilters, mobileFilterActions] = useDisclosure(false)
  const [filtersOpen, setFiltersOpen] = useLocalStorage({
    key: 'filters-open',
    defaultValue: true,
    getInitialValueInEffect: false,
  })
  const [help, helpActions] = useDisclosure(false)

  const filtersVisible = isWide ? filtersOpen : mobileFilters
  const toggleFilters = () => (isWide ? setFiltersOpen(!filtersOpen) : mobileFilterActions.toggle())
  useShortcuts({ f: () => filters && toggleFilters(), z: runUndo, '?': helpActions.open })

  const filterWidth = filters && filtersOpen ? FILTER_WIDTH : 0
  return (
    <AppShell
      layout={isWide ? 'alt' : 'default'}
      header={header === undefined ? undefined : { height: 'calc(64px + env(safe-area-inset-top))' }}
      navbar={{
        width: { md: RAIL_WIDTH + filterWidth, xl: SIDEBAR_WIDTH + filterWidth },
        breakpoint: 'md',
        collapsed: { mobile: !mobileFilters || !filters },
      }}
      aside={{ width: 380, breakpoint: 'md', collapsed: { mobile: !aside, desktop: !aside } }}
      footer={isFullScreen || isWide ? undefined : { height: 64 }}
      padding={isFullScreen ? 0 : { base: 'md', md: 'lg' }}
      withBorder={false}
      transitionDuration={0}
      classNames={{
        header: classes.header,
        navbar: classes.navbar,
        main: classes.main,
        aside: `${classes.panel} ${classes.aside}`,
        footer: classes.footer,
      }}
    >
      {header !== undefined && (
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
        {isWide && <Sidebar onHelp={helpActions.open} />}
        {filters && filtersVisible && (
          <section className={classes.panel} aria-label={t.filters}>
            {filters}
            <Button hiddenFrom="md" className={classes.showResults} onClick={mobileFilterActions.close}>
              {showResults}
            </Button>
          </section>
        )}
      </AppShell.Navbar>

      <AppShell.Main>
        {header === undefined && !isFullScreen && <Box hiddenFrom="md" className={classes.behindClock} />}
        {children}
      </AppShell.Main>
      <AppShell.Aside>{aside}</AppShell.Aside>
      {!isFullScreen && !isWide && (
        <AppShell.Footer>
          <Tabs />
        </AppShell.Footer>
      )}
      <HelpModal opened={help} onClose={helpActions.close} />
    </AppShell>
  )
}
