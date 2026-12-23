import { Button, Kbd, Modal, Stack, Table, Title } from '@mantine/core'
import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { useInstall } from '../../install.ts'

const SYNTAX = [
  ['bolt', 'Name enthält „bolt“'],
  ['t:goblin', 'Typ enthält „Goblin“'],
  ['o:"draw a card"', 'Regeltext enthält den Satz'],
  ['c:rg', 'Rot und Grün, weitere Farben erlaubt'],
  ['c=rg', 'genau Rot und Grün'],
  ['id:izzet', 'passt in ein Izzet-Commander-Deck'],
  ['mv<=2', 'Manawert höchstens 2'],
  ['r:rare,mythic', 'Rare oder Mythic'],
  ['s:blb', 'aus dem Set mit Kürzel BLB'],
  ['f:modern', 'spielbar in Modern'],
  ['-t:creature', 'alles außer Kreaturen'],
  ['is:owned', 'hast du in deiner Sammlung'],
  ['owned>=4', 'hast du mindestens viermal'],
  ['tag:trade', 'mit deinem Tag „trade“'],
  ['in:ordner', 'liegt in einer Kollektion mit „ordner“ im Namen'],
]

const DECK_TERMS = [
  ['Gebaut', 'Das Deck liegt fertig vor dir. Seine Karten sind für andere Decks belegt.'],
  ['Idee', 'Das Deck ist nur geplant und belegt keine Karten.'],
  [
    '2 fehlen',
    'So viele Exemplare hast du nicht in deiner Sammlung, egal von welchem Druck. Standardländer zählen nicht.',
  ],
  ['Vielleicht', 'Merkliste für Karten, die noch nicht zum Deck zählen.'],
  ['Nur passende', 'Die Suche zeigt nur Karten, die Format und Commander erlauben.'],
  ['Andere Quellen', 'Karten außer Ländern, die Mana dieser Farbe machen.'],
]

const SCAN_TIPS = [
  ['Abstand', 'Die Karte soll den Rahmen ausfüllen. Wird es unscharf, geh etwas weiter weg und stell den Zoom höher.'],
  [
    'Halterung',
    'Hängt das Handy fest, stell den Zoom so ein, dass die Karte genau in den Rahmen passt. Die App merkt sich das.',
  ],
  ['Licht', 'Hell und ohne Spiegelung. Bei Foils und Hüllen hilft es, die Karte leicht zu kippen.'],
  ['Untergrund', 'Einfarbig, am besten deutlich heller oder dunkler als der Kartenrand.'],
  [
    'Gleiche Karten',
    'Jede Karte zählt einmal, solange sie im Rahmen liegt. Nimm sie kurz weg oder tipp in der Liste auf +.',
  ],
  ['Foil', 'Die App erkennt nicht, ob eine Karte foil ist. Stell das vor dem Scannen um.'],
  [
    'Druck geraten',
    'Das Kleingedruckte war nicht lesbar. Tipp auf den richtigen Druck: Kürzel und Nummer stehen bei neueren Karten unten links.',
  ],
]

const SHORTCUTS = [
  ['/', 'Suchen'],
  ['F', 'Filter ein- und ausblenden'],
  ['V', 'Bilder oder Tabelle'],
  ['← →', 'durch die Karten blättern'],
  ['+', 'offene Karte zur Sammlung hinzufügen'],
  ['D', 'offene Karte zum Deck hinzufügen'],
  ['Z', 'letzte Änderung am Deck zurücknehmen'],
  ['Esc', 'Karte schließen'],
  ['?', 'diese Hilfe'],
]

export function HelpModal({ opened, onClose }: { opened: boolean; onClose: () => void }) {
  const { isInstalled } = useInstall()
  return (
    <Modal opened={opened} onClose={onClose} title="Hilfe" size="lg">
      <Stack gap="md">
        {!isInstalled && (
          <Button
            variant="default"
            component={Link}
            to="/installieren"
            onClick={onClose}
            style={{ alignSelf: 'start' }}
          >
            Als App installieren
          </Button>
        )}
        <Section
          title="Suchfelder"
          rows={SYNTAX.map(([example, meaning]) => [<code key={example}>{example}</code>, meaning])}
        />
        <Section title="Decks" rows={DECK_TERMS} />
        <Section title="Scannen" rows={SCAN_TIPS} />
        <Section title="Tastenkürzel" rows={SHORTCUTS.map(([key, meaning]) => [<Kbd key={key}>{key}</Kbd>, meaning])} />
      </Stack>
    </Modal>
  )
}

export function ScanTipsModal({ opened, onClose }: { opened: boolean; onClose: () => void }) {
  return (
    <Modal opened={opened} onClose={onClose} title="Tipps zum Scannen">
      <Terms rows={SCAN_TIPS} />
    </Modal>
  )
}

function Section({ title, rows }: { title: string; rows: ReactNode[][] }) {
  return (
    <section>
      <Title order={3} size="h5" mb="xs">
        {title}
      </Title>
      <Terms rows={rows} />
    </section>
  )
}

function Terms({ rows }: { rows: ReactNode[][] }) {
  return (
    <Table withRowBorders={false}>
      <Table.Tbody>
        {rows.map(([term, meaning]) => (
          <Table.Tr key={String(meaning)}>
            <Table.Td style={{ whiteSpace: 'nowrap' }}>{term}</Table.Td>
            <Table.Td>{meaning}</Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  )
}
