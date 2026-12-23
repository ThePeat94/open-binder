import { Button, Loader, Popover, UnstyledButton } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconBulb, IconBulbFilled, IconCards, IconPhoto, IconSettings } from '@tabler/icons-react'
import { FINISHES } from '../../../shared/collections.ts'
import { formatCards, formatCount } from '../../format.ts'
import { EntryFields } from '../card/EntryFields.tsx'
import classes from './ScanBar.module.css'
import type { Sheet } from './Scanning.tsx'
import { totalsOf } from './session.ts'
import type { Camera } from './useCamera.ts'
import type { ScanResults } from './useScanResults.ts'

type Props = {
  light: Camera['light']
  results: ScanResults
  sheet: Sheet | null
  onOpen: (sheet: Sheet) => void
  onCloseSheet: () => void
}

const showLightError = () => notifications.show({ color: 'red', message: 'Das Licht lässt sich nicht schalten.' })

export function ScanBar({ light, results, sheet, onOpen, onCloseSheet }: Props) {
  const { rows, target, defaults, changeDefaults, isReadingPhoto, choosePhoto } = results
  const { cards } = totalsOf(rows)
  const toggle = (next: Sheet) => () => (sheet === next ? onCloseSheet() : onOpen(next))
  return (
    <div className={classes.bar}>
      {light && (
        <UnstyledButton
          className={classes.button}
          aria-label="Licht"
          aria-pressed={light.isOn}
          onClick={() => light.toggle().catch(showLightError)}
        >
          {light.isOn ? <IconBulbFilled size={22} /> : <IconBulb size={22} />}
        </UnstyledButton>
      )}
      <UnstyledButton
        className={classes.button}
        aria-label="Foto auswählen"
        disabled={isReadingPhoto}
        onClick={choosePhoto}
      >
        {isReadingPhoto ? <Loader size={20} color="currentColor" /> : <IconPhoto size={22} />}
      </UnstyledButton>
      <Popover
        opened={sheet === 'settings'}
        onChange={(isOpen) => !isOpen && onCloseSheet()}
        width={300}
        position="bottom-end"
        shadow="md"
        trapFocus
      >
        <Popover.Target>
          <UnstyledButton
            className={classes.button}
            aria-label={`Ziel: ${target?.name ?? 'Meine Sammlung'}. Kollektion, Sprache und Zustand wählen`}
            onClick={toggle('settings')}
          >
            <IconSettings size={22} />
          </UnstyledButton>
        </Popover.Target>
        <Popover.Dropdown>
          <EntryFields
            values={{ ...defaults, collectionId: target?.id }}
            finishes={[...FINISHES]}
            onChange={changeDefaults}
          />
          <Button fullWidth mt="md" h={40} variant="default" onClick={toggle('tips')}>
            Tipps zum Scannen
          </Button>
        </Popover.Dropdown>
      </Popover>
      <UnstyledButton
        className={classes.count}
        aria-label={`${formatCards(cards)} gescannt. Liste anzeigen`}
        aria-expanded={sheet === 'cards'}
        onClick={toggle('cards')}
      >
        <IconCards size={22} />
        <span key={cards} className={`${classes.number} mono`}>
          {formatCount(cards)}
        </span>
      </UnstyledButton>
    </div>
  )
}
