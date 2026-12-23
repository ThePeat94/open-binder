import { Button, Text } from '@mantine/core'

export function LoadError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  return (
    <>
      <Text mb="sm">
        {error instanceof TypeError ? 'Der Server antwortet nicht. Läuft die App noch im Terminal?' : error.message}
      </Text>
      <Button variant="default" onClick={onRetry}>
        Noch einmal versuchen
      </Button>
    </>
  )
}
