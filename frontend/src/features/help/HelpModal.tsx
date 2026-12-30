import { Anchor, Button, Kbd, Modal, Title } from '@mantine/core'
import { IconCards, IconFolders, IconScan, IconSearch, IconStack2 } from '@tabler/icons-react'
import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { useInstall } from '../../install.ts'
import { useIsWide } from '../../useIsWide.ts'
import classes from './HelpModal.module.css'
import { t } from './messages.ts'

const TASKS = [
  { to: '/scan', icon: IconScan, ...t.scanCards },
  { to: '/cards', icon: IconSearch, ...t.findCards },
  { to: '/collections', icon: IconFolders, ...t.organize },
  { to: '/decks', icon: IconCards, ...t.buildDeck },
  { to: '/sets', icon: IconStack2, ...t.fillSet },
] as const

type Props = { opened: boolean; onClose: () => void }

export function HelpModal({ opened, onClose }: Props) {
  const { isInstalled } = useInstall()
  return (
    <Modal opened={opened} onClose={onClose} title={t.help} size="lg" fullScreen={!useIsWide()}>
      <div className={classes.help}>
        <Section title={t.whatToDo}>
          <ul className={classes.tasks}>
            {TASKS.map(({ to, icon: Icon, ...task }) => (
              <li key={to}>
                <Link to={to} className={classes.task} onClick={onClose}>
                  <Icon size={22} aria-hidden />
                  <span>
                    <b>{task.title}</b>
                    {task.how}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
        <Section title={t.searchFields}>
          <p>{t.tryIt}</p>
          <Terms
            rows={t.syntax}
            renderName={(example) => (
              <Link className={classes.example} to="/cards" search={{ q: example }} onClick={onClose}>
                {example}
              </Link>
            )}
          />
          <p>
            {t.likeScryfall}{' '}
            <Anchor href="https://scryfall.com/docs/syntax" target="_blank" rel="noreferrer">
              {t.scryfallGuide}
            </Anchor>
          </p>
          <p>{t.notHere}</p>
        </Section>
        <Section title={t.decks}>
          <Terms rows={t.deckTerms} />
        </Section>
        <Section title={t.scanning}>
          <Terms rows={t.scanTips} />
        </Section>
        <div className={classes.keyboard}>
          <Section title={t.keyboard}>
            <Terms rows={t.shortcuts} renderName={(key) => <Kbd>{key}</Kbd>} />
          </Section>
        </div>
        {!isInstalled && (
          <Button variant="default" mr="auto" component={Link} to="/install" onClick={onClose}>
            {t.installAsApp}
          </Button>
        )}
      </div>
    </Modal>
  )
}

export function ScanTipsModal({ opened, onClose }: Props) {
  return (
    <Modal opened={opened} onClose={onClose} title={t.scanTipsTitle}>
      <Terms rows={t.scanTips} />
    </Modal>
  )
}

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section>
    <Title order={3} size="h4">
      {title}
    </Title>
    {children}
  </section>
)

type TermsProps = { rows: string[][]; renderName?: (name: string) => ReactNode }

const Terms = ({ rows, renderName }: TermsProps) => (
  <dl className={classes.terms} data-compact={renderName ? true : undefined}>
    {rows.map(([name = '', meaning]) => (
      <div key={name}>
        <dt>{renderName ? renderName(name) : name}</dt>
        <dd>{meaning}</dd>
      </div>
    ))}
  </dl>
)
