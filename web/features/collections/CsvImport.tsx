import { Button, FileInput, Group, ScrollArea, Table, Text } from '@mantine/core'
import { IconFileTypeCsv } from '@tabler/icons-react'
import { useImportCsv } from '../../api/collections.ts'
import { formatCards } from '../../format.ts'

export function CsvImport({ collectionId, onDone }: { collectionId: number; onDone: () => void }) {
  const importCsv = useImportCsv(collectionId)
  const result = importCsv.data

  if (!result) {
    return (
      <FileInput
        label="CSV-Datei"
        description="Zum Beispiel ein Export aus ManaBox, Moxfield, Archidekt oder Deckbox. Vorhandene Karten bleiben, die neuen kommen dazu."
        placeholder="Datei auswählen"
        accept=".csv,.txt,text/csv"
        leftSection={<IconFileTypeCsv size={18} />}
        disabled={importCsv.isPending}
        onChange={(file) => file && importCsv.mutate(file)}
      />
    )
  }
  return (
    <>
      <Text fw={700}>{formatCards(result.added)} importiert</Text>
      {result.problems.length > 0 && (
        <>
          <Text mt="md" mb="xs">
            {result.problems.length === 1
              ? 'Eine Zeile wurde ausgelassen:'
              : `${result.problems.length} Zeilen wurden ausgelassen:`}
          </Text>
          <ScrollArea.Autosize mah={280}>
            <Table>
              <Table.Tbody>
                {result.problems.map((problem) => (
                  <Table.Tr key={problem.line}>
                    <Table.Td style={{ whiteSpace: 'nowrap' }}>Zeile {problem.line}</Table.Td>
                    <Table.Td fw={600}>{problem.text}</Table.Td>
                    <Table.Td>{problem.message}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </ScrollArea.Autosize>
        </>
      )}
      <Group justify="flex-end" mt="lg">
        <Button onClick={onDone}>Fertig</Button>
      </Group>
    </>
  )
}
