import { Button, Checkbox, FileButton, Modal, Select, Stack, Text, Textarea, TextInput } from '@mantine/core'
import { useDebouncedValue } from '@mantine/hooks'
import { IconFileImport } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { collectionsQuery } from '../../api/collections.ts'
import { type CardList, listPreviewQuery, useImportList } from '../../api/listImport.ts'
import { describeError } from '../../api/request.ts'
import { DialogActions } from '../../components/DialogActions.tsx'
import { formatCards } from '../../format.ts'
import { locale } from '../../i18n.ts'
import { readTextFile } from '../../readTextFile.ts'
import { type Collection, MAX_COLLECTION_NAME, UNSORTED, UNSORTED_NAME } from '../../shared/collections.ts'
import type { ListInput, ListPreview } from '../../shared/listImport.ts'
import { useIsWide } from '../../useIsWide.ts'
import classes from './ImportDialog.module.css'
import { ListFolders } from './ListFolders.tsx'
import { ListProblems } from './ListProblems.tsx'
import { t } from './messages.tsx'

const AS_IN_FILE = 'file'
const NEW = 'new'

let lists = 0

type Props = { opened: boolean; onClose: () => void; collection?: Collection }

/** Without a collection it asks where the cards should go. */
export function ImportDialog({ opened, onClose, collection }: Props) {
  const importList = useImportList(onClose)
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      size="lg"
      fullScreen={!useIsWide()}
      title={collection ? t.importInto(collection.name) : t.importCards}
    >
      <Steps collection={collection} isPending={importList.isPending} onImport={importList.mutate} />
    </Modal>
  )
}

type StepsProps = { collection: Collection | undefined; isPending: boolean; onImport: (input: ListInput) => void }

function Steps(props: StepsProps) {
  const [draft, setDraft] = useState('')
  const [list, setList] = useState<CardList | null>(null)
  if (list) return <Preview {...props} list={list} onBack={() => setList(null)} />
  return (
    <Source
      draft={draft}
      onDraftChange={setDraft}
      onChoose={(text) => {
        lists += 1
        setList({ id: lists, text })
      }}
    />
  )
}

type SourceProps = { draft: string; onDraftChange: (text: string) => void; onChoose: (text: string) => void }

function Source({ draft, onDraftChange, onChoose }: SourceProps) {
  const [error, setError] = useState<string | null>(null)
  const read = (file: File | null) => {
    if (!file) return
    setError(null)
    readTextFile(file).then(onChoose, (reason: Error) => setError(reason.message))
  }
  return (
    <Stack gap="md">
      <Text>{t.howToExport}</Text>
      {/* Without a filter for CSV files, because Android would not let the user choose some of them. */}
      <FileButton onChange={read}>
        {(props) => (
          <Button {...props} size="md" leftSection={<IconFileImport size={20} />}>
            {t.chooseFile}
          </Button>
        )}
      </FileButton>
      {error && (
        <Text role="alert" c="var(--problem)">
          {error}
        </Text>
      )}
      <Textarea
        label={t.pasteList}
        description={t.listFormat}
        placeholder={t.listExample}
        autosize
        minRows={5}
        maxRows={14}
        spellCheck={false}
        value={draft}
        onChange={(event) => onDraftChange(event.currentTarget.value)}
      />
      <Button variant="default" ml="auto" disabled={!draft.trim()} onClick={() => onChoose(draft)}>
        {t.checkList}
      </Button>
    </Stack>
  )
}

function Preview({
  list,
  collection,
  isPending,
  onImport,
  onBack,
}: StepsProps & { list: CardList; onBack: () => void }) {
  const [target, setTarget] = useState(AS_IN_FILE)
  const [name, setName] = useState('')
  const [chosenFolders, setChosenFolders] = useState<string[] | null>(null)
  const [onlyMissing, setOnlyMissing] = useState(true)
  const newName = name.trim()
  const [settledName] = useDebouncedValue(newName, 250)

  const toCollection = (newCollection: string) => {
    if (collection) return collection.id
    if (target === AS_IN_FILE) return null
    return target === NEW ? newCollection || UNSORTED : Number(target)
  }
  const preview = useQuery(listPreviewQuery(list, { to: toCollection(settledName), folders: chosenFolders }))

  if (preview.isError) {
    return (
      <Stack align="flex-start">
        <Text role="alert">{describeError(preview.error)}</Text>
        <Button variant="default" onClick={onBack}>
          {t.back}
        </Button>
      </Stack>
    )
  }
  if (!preview.data) return <Text>{t.searching}</Text>

  const { source, folders, cards, present, redated, problems } = preview.data
  const hasFolders = folders.length > 0
  const chosen = chosenFolders ?? folders.filter(({ isChosen }) => isChosen).map(({ id }) => id)
  const count = onlyMissing ? cards - present : cards
  const takesDates = onlyMissing && redated > 0
  const isNameMissing = target === NEW && !newName
  return (
    <Stack gap="lg">
      <div className={classes.summary}>
        <Text fw={700} fz="lg">
          {describeList(preview.data)}
        </Text>
        <Button variant="subtle" px={8} onClick={onBack}>
          {t.chooseOther}
        </Button>
      </div>
      {!collection && (
        <Target hasFolders={hasFolders} value={target} onChange={setTarget} name={name} onNameChange={setName} />
      )}
      {hasFolders && (
        <ListFolders
          folders={folders}
          chosen={chosen}
          onChange={setChosenFolders}
          areCollections={!collection && target === AS_IN_FILE}
        />
      )}
      {present > 0 && (
        <Checkbox
          label={t.onlyMissing}
          description={[
            (source ? t.presentInFile : t.presentInList)(formatCards(present), present),
            takesDates && t.earlierDates(formatCards(redated)),
          ]
            .filter(Boolean)
            .join(' ')}
          checked={onlyMissing}
          onChange={(event) => setOnlyMissing(event.currentTarget.checked)}
        />
      )}
      <ListProblems problems={problems} />
      <DialogActions>
        <Button
          size="md"
          disabled={(count === 0 && !takesDates) || isNameMissing || preview.isPlaceholderData}
          loading={isPending}
          onClick={() => onImport({ text: list.text, to: toCollection(newName), folders: chosen, onlyMissing })}
        >
          {importLabel(count, cards, takesDates)}
        </Button>
      </DialogActions>
    </Stack>
  )
}

function importLabel(count: number, cards: number, takesDates: boolean) {
  if (count > 0 || cards === 0) return t.importCount(formatCards(count))
  return takesDates ? t.takeDates : t.allPresent
}

function describeList({ source, folders, cards }: ListPreview) {
  const all = folders.length > 0 ? folders.reduce((sum, folder) => sum + folder.cards, 0) : cards
  return source ? t.cardsFrom(formatCards(all), source) : t.cardsFound(formatCards(all))
}

type TargetProps = {
  hasFolders: boolean
  value: string
  onChange: (value: string) => void
  name: string
  onNameChange: (name: string) => void
}

function Target({ hasFolders, value, onChange, name, onNameChange }: TargetProps) {
  const own = (useQuery(collectionsQuery).data ?? []).filter(({ id }) => id !== UNSORTED)
  return (
    <Stack gap="sm">
      <Select
        label={t.whereTo}
        allowDeselect={false}
        data={[
          ...(hasFolders ? [{ value: AS_IN_FILE, label: t.onePerFolder }] : []),
          { value: String(UNSORTED), label: UNSORTED_NAME[locale] },
          ...own.map((collection) => ({ value: String(collection.id), label: collection.name })),
          { value: NEW, label: t.toNewCollection },
        ]}
        // Without folders, all cards of the file stay unsorted.
        value={value === AS_IN_FILE && !hasFolders ? String(UNSORTED) : value}
        onChange={(next) => next && onChange(next)}
      />
      {value === NEW && (
        <TextInput
          label={t.newCollectionName}
          autoFocus
          maxLength={MAX_COLLECTION_NAME}
          value={name}
          onChange={(event) => onNameChange(event.currentTarget.value)}
        />
      )}
    </Stack>
  )
}
