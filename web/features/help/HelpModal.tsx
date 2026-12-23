import { Kbd, Modal, Table, Title } from '@mantine/core'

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

const SHORTCUTS = [
  ['/', 'Suchen'],
  ['F', 'Filter ein- und ausblenden'],
  ['V', 'Bilder oder Tabelle'],
  ['← →', 'durch die Karten blättern'],
  ['+', 'offene Karte zur Sammlung hinzufügen'],
  ['Esc', 'Karte schließen'],
  ['?', 'diese Hilfe'],
]

export function HelpModal({ opened, onClose }: { opened: boolean; onClose: () => void }) {
  return (
    <Modal opened={opened} onClose={onClose} title="Suche und Tastenkürzel" size="lg">
      <Title order={3} size="h5" mb="xs">
        Suchfelder
      </Title>
      <Table withRowBorders={false}>
        <Table.Tbody>
          {SYNTAX.map(([example, meaning]) => (
            <Table.Tr key={example}>
              <Table.Td>
                <code>{example}</code>
              </Table.Td>
              <Table.Td>{meaning}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      <Title order={3} size="h5" mt="md" mb="xs">
        Tastenkürzel
      </Title>
      <Table withRowBorders={false}>
        <Table.Tbody>
          {SHORTCUTS.map(([key, meaning]) => (
            <Table.Tr key={key}>
              <Table.Td>
                <Kbd>{key}</Kbd>
              </Table.Td>
              <Table.Td>{meaning}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Modal>
  )
}
