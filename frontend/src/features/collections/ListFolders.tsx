import { Checkbox, Text } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import { collectionsQuery } from '../../api/collections.ts'
import { formatCards } from '../../format.ts'
import { isSameName } from '../../isSameName.ts'
import type { ListFolder } from '../../shared/listImport.ts'
import classes from './ListFolders.module.css'
import { t } from './messages.tsx'

type Props = {
  folders: ListFolder[]
  chosen: string[]
  onChange: (chosen: string[]) => void
  areCollections: boolean
}

const isListOrDeck = ({ kind }: ListFolder) => kind === 'list' || kind === 'deck'

export function ListFolders({ folders, chosen, onChange, areCollections }: Props) {
  const collections = useQuery(collectionsQuery).data ?? []
  const describe = (folder: ListFolder) => {
    const notes = [folder.kind === 'list' && t.list, folder.kind === 'deck' && t.deck]
    if (areCollections && folder.name) {
      const exists = collections.some(({ name }) => isSameName(name, folder.name))
      notes.push(exists ? t.toExisting : t.becomesNew)
    }
    return notes.filter(Boolean).join(', ')
  }
  return (
    <div>
      <ul className={classes.folders} aria-label={t.foldersInFile}>
        {folders.map((folder) => (
          <li key={folder.id}>
            <Checkbox
              classNames={{ body: classes.checkbox, labelWrapper: classes.label }}
              checked={chosen.includes(folder.id)}
              onChange={(event) =>
                onChange(
                  event.currentTarget.checked
                    ? [...chosen, folder.id]
                    : chosen.filter((candidate) => candidate !== folder.id),
                )
              }
              label={
                <span className={classes.folder}>
                  <span className={classes.name}>
                    <strong>{folder.name || t.noFolder}</strong>
                    <span className={classes.note}>{describe(folder)}</span>
                  </span>
                  <span className={classes.cards}>{formatCards(folder.cards)}</span>
                </span>
              }
            />
          </li>
        ))}
      </ul>
      {folders.some((folder) => isListOrDeck(folder) && !chosen.includes(folder.id)) && (
        <Text mt="xs" className={classes.note}>
          {t.listsAndDecks}
        </Text>
      )}
    </div>
  )
}
