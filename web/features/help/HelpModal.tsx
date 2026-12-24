import { Button, Kbd, Modal, Stack, Table, Title } from '@mantine/core'
import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { useInstall } from '../../install.ts'
import { t } from './messages.ts'

export function HelpModal({ opened, onClose }: { opened: boolean; onClose: () => void }) {
  const { isInstalled } = useInstall()
  return (
    <Modal opened={opened} onClose={onClose} title={t.help} size="lg">
      <Stack gap="md">
        {!isInstalled && (
          <Button variant="default" component={Link} to="/install" onClick={onClose} style={{ alignSelf: 'start' }}>
            {t.installAsApp}
          </Button>
        )}
        <Section
          title={t.searchFields}
          rows={t.syntax.map(([example, meaning]) => [<code key={example}>{example}</code>, meaning])}
        />
        <Section title={t.decks} rows={t.deckTerms} />
        <Section title={t.scanning} rows={t.scanTips} />
        <Section title={t.keyboard} rows={t.shortcuts.map(([key, meaning]) => [<Kbd key={key}>{key}</Kbd>, meaning])} />
      </Stack>
    </Modal>
  )
}

export function ScanTipsModal({ opened, onClose }: { opened: boolean; onClose: () => void }) {
  return (
    <Modal opened={opened} onClose={onClose} title={t.scanTipsTitle}>
      <Terms rows={t.scanTips} />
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
