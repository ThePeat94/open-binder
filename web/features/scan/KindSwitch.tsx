import { Menu, SegmentedControl, UnstyledButton } from '@mantine/core'
import { IconDots } from '@tabler/icons-react'
import { useState } from 'react'
import { type Finish, LANGUAGES, type Language } from '../../../shared/collections.ts'
import { FINISH_SHORT, fullName, LANGUAGE_LABEL } from '../../format.ts'
import classes from './KindSwitch.module.css'
import { t } from './messages.ts'
import { finishesOf, type OwnKind, type SessionRow } from './session.ts'

type Props = {
  row: SessionRow
  /** Those that are only one tap away. */
  languages: Language[]
  onChange: (row: SessionRow, change: Partial<OwnKind>) => void
  /** The card that a tap on this row is meant for, where rows move up with every new card. */
  meant?: (row: SessionRow) => SessionRow
  /** Leaves out the other languages. */
  isSmall?: boolean
}

/** Sets language and finish with one tap each. A finish in which the card does not exist cannot be chosen. */
export function KindSwitch({ row, languages, onChange, meant = (tapped) => tapped, isSmall }: Props) {
  /** Another card may show up while the menu is open. */
  const [menuRow, setMenuRow] = useState(row)
  const change = (kind: Partial<OwnKind>) => onChange(meant(row), kind)
  const name = fullName(row.card)
  const existing = finishesOf(row)
  const finishes: Finish[] = ['nonfoil', 'foil', ...(existing.includes('etched') ? (['etched'] as const) : [])]
  const names = { root: classes.switch, label: classes.label, indicator: classes.indicator, control: classes.control }
  return (
    <div className={classes.kind} data-small={isSmall || undefined}>
      <div className={classes.language}>
        <SegmentedControl
          classNames={names}
          aria-label={t.languageOf(name)}
          data={languages.map((language) => ({ value: language, label: codeOf(language) }))}
          value={row.language}
          onChange={(language) => change({ language })}
        />
        {!isSmall && (
          <Menu
            position="top-start"
            shadow="md"
            withOverlay
            overlayProps={{ backgroundOpacity: 0 }}
            onOpen={() => setMenuRow(meant(row))}
          >
            <Menu.Target>
              <UnstyledButton className={classes.more} aria-label={t.otherLanguage(name)}>
                <IconDots size={18} />
              </UnstyledButton>
            </Menu.Target>
            <Menu.Dropdown className={classes.menu}>
              <Menu.Label>{fullName(menuRow.card)}</Menu.Label>
              {LANGUAGES.filter((language) => !languages.includes(language)).map((language) => (
                <Menu.Item key={language} onClick={() => onChange(menuRow, { language })}>
                  {LANGUAGE_LABEL[language]}
                </Menu.Item>
              ))}
            </Menu.Dropdown>
          </Menu>
        )}
      </div>
      <SegmentedControl
        classNames={names}
        aria-label={t.finishOf(name)}
        data={finishes.map((finish) => ({
          value: finish,
          label: FINISH_SHORT[finish],
          disabled: !existing.includes(finish),
        }))}
        value={row.finish}
        onChange={(finish) => change({ finish })}
      />
    </div>
  )
}

const codeOf = (language: Language) => <abbr title={LANGUAGE_LABEL[language]}>{language.toUpperCase()}</abbr>
