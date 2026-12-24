import { Button, Checkbox, FileButton, Modal, Select, Stack, Text, Textarea, TextInput } from '@mantine/core'
import { useDebouncedValue, useDisclosure } from '@mantine/hooks'
import { IconFileImport } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { type Collection, UNSORTED } from '../../../shared/collections.ts'
import type { ListFolder, ListInput, ListPreview, ListProblem } from '../../../shared/listImport.ts'
import { type CardList, listPreviewQuery, useImportList } from '../../api/listImport.ts'
import { collectionsQuery } from '../../api/queries.ts'
import { describeError } from '../../api/request.ts'
import { DialogActions } from '../../components/DialogActions.tsx'
import { ProblemLine, ProblemLines } from '../../components/ProblemLines.tsx'
import { formatCards, formatCount } from '../../format.ts'
import { textOf } from '../../i18n.ts'
import { readTextFile } from '../../readTextFile.ts'
import { useIsWide } from '../../useIsWide.ts'
import classes from './ImportDialog.module.css'

const MAX_PROBLEMS = 100
const AS_IN_FILE = 'file'
const NEW = 'new'

let lists = 0

export function ImportCards() {
  const [isOpen, { open, close }] = useDisclosure(false)
  return (
    <div className={classes.open}>
      <Button variant="default" leftSection={<IconFileImport size={18} />} onClick={open}>
        Karten importieren
      </Button>
      <span>aus ManaBox, Moxfield, Archidekt und anderen Apps</span>
      <ImportDialog opened={isOpen} onClose={close} />
    </div>
  )
}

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
      title={collection ? `In „${collection.name}“ importieren` : 'Karten importieren'}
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
      <Text>
        Exportiere deine Karten in der anderen App als CSV und wähl die Datei hier aus. In ManaBox geht das im Bereich{' '}
        <strong>Collection</strong> über das Menü oben rechts.
      </Text>
      {/* Without a filter for CSV files, because Android would not let the user choose some of them. */}
      <FileButton onChange={read}>
        {(props) => (
          <Button {...props} size="md" leftSection={<IconFileImport size={20} />}>
            Datei auswählen
          </Button>
        )}
      </FileButton>
      {error && (
        <Text role="alert" c="var(--problem)">
          {error}
        </Text>
      )}
      <Textarea
        label="Oder eine Liste einfügen"
        description="Eine Karte pro Zeile. Set und Nummer dürfen fehlen, *F* steht für Foil."
        placeholder={'4 Lightning Bolt\n1 Sol Ring (MSC) 211 *F*'}
        autosize
        minRows={5}
        maxRows={14}
        spellCheck={false}
        value={draft}
        onChange={(event) => onDraftChange(event.currentTarget.value)}
      />
      <Button variant="default" ml="auto" disabled={!draft.trim()} onClick={() => onChoose(draft)}>
        Liste prüfen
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
  const [target, setTarget] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [folders, setFolders] = useState<string[] | null>(null)
  const [onlyMissing, setOnlyMissing] = useState(true)
  const newName = name.trim()
  const [settledName] = useDebouncedValue(newName, 250)

  const toCollection = (newCollection: string) => {
    if (collection) return collection.id
    if (target === null || target === AS_IN_FILE) return null
    return target === NEW ? newCollection || UNSORTED : Number(target)
  }
  const preview = useQuery(listPreviewQuery(list, { to: toCollection(settledName), folders }))

  if (preview.isError) {
    return (
      <Stack align="flex-start">
        <Text role="alert">{describeError(preview.error)}</Text>
        <Button variant="default" onClick={onBack}>
          Zurück
        </Button>
      </Stack>
    )
  }
  if (!preview.data) return <Text>Die Karten werden gesucht …</Text>

  const { source, cards, present, problems } = preview.data
  const chosen = folders ?? preview.data.folders.filter(({ isChosen }) => isChosen).map(({ id }) => id)
  const count = onlyMissing ? cards - present : cards
  const isNameMissing = target === NEW && !newName
  return (
    <Stack gap="lg">
      <div className={classes.summary}>
        <Text fw={700} fz="lg">
          {describeList(preview.data)}
        </Text>
        <Button variant="subtle" px={8} onClick={onBack}>
          Andere wählen
        </Button>
      </div>
      {!collection && (
        <Target
          hasFolders={preview.data.folders.length > 0}
          value={target}
          onChange={setTarget}
          name={name}
          onNameChange={setName}
        />
      )}
      {preview.data.folders.length > 0 && (
        <Folders
          folders={preview.data.folders}
          chosen={chosen}
          onChange={setFolders}
          areCollections={!collection && (target ?? AS_IN_FILE) === AS_IN_FILE}
        />
      )}
      {present > 0 && (
        <Checkbox
          label="Vorhandene Karten nicht doppelt zählen"
          description={`${formatCards(present)} aus ${source ? 'der Datei' : 'der Liste'} ${present === 1 ? 'liegt' : 'liegen'} schon dort.`}
          checked={onlyMissing}
          onChange={(event) => setOnlyMissing(event.currentTarget.checked)}
        />
      )}
      <Problems problems={problems} />
      <DialogActions>
        <Button
          size="md"
          disabled={count === 0 || isNameMissing || preview.isPlaceholderData}
          loading={isPending}
          onClick={() => onImport({ text: list.text, to: toCollection(newName), folders: chosen, onlyMissing })}
        >
          {count === 0 && cards > 0 ? 'Alle Karten sind schon da' : `${formatCards(count)} importieren`}
        </Button>
      </DialogActions>
    </Stack>
  )
}

function describeList({ source, folders, cards }: ListPreview) {
  const all = folders.length > 0 ? folders.reduce((sum, folder) => sum + folder.cards, 0) : cards
  return source ? `${formatCards(all)} aus ${source}` : `${formatCards(all)} gefunden`
}

type TargetProps = {
  hasFolders: boolean
  value: string | null
  onChange: (value: string | null) => void
  name: string
  onNameChange: (name: string) => void
}

function Target({ hasFolders, value, onChange, name, onNameChange }: TargetProps) {
  const own = (useQuery(collectionsQuery).data ?? []).filter(({ id }) => id !== UNSORTED)
  return (
    <Stack gap="sm">
      <Select
        label="Wohin damit?"
        allowDeselect={false}
        data={[
          ...(hasFolders ? [{ value: AS_IN_FILE, label: 'Eine Kollektion pro Ordner' }] : []),
          { value: String(UNSORTED), label: 'Ohne Kollektion' },
          ...own.map((collection) => ({ value: String(collection.id), label: collection.name })),
          { value: NEW, label: 'Neue Kollektion …' },
        ]}
        value={value ?? (hasFolders ? AS_IN_FILE : String(UNSORTED))}
        onChange={onChange}
      />
      {value === NEW && (
        <TextInput
          label="Name der neuen Kollektion"
          autoFocus
          maxLength={80}
          value={name}
          onChange={(event) => onNameChange(event.currentTarget.value)}
        />
      )}
    </Stack>
  )
}

type FoldersProps = {
  folders: ListFolder[]
  chosen: string[]
  onChange: (chosen: string[]) => void
  areCollections: boolean
}

const isListOrDeck = ({ kind }: ListFolder) => kind === 'list' || kind === 'deck'

function Folders({ folders, chosen, onChange, areCollections }: FoldersProps) {
  const collections = useQuery(collectionsQuery).data ?? []
  const describe = (folder: ListFolder) => {
    const notes = [folder.kind === 'list' && 'Liste', folder.kind === 'deck' && 'Deck']
    if (areCollections && folder.name) {
      const exists = collections.some(({ name }) => name.toLowerCase() === folder.name.toLowerCase())
      notes.push(exists ? 'kommt zur vorhandenen Kollektion' : 'neue Kollektion')
    }
    return notes.filter(Boolean).join(', ')
  }
  return (
    <div>
      <ul className={classes.folders} aria-label="Ordner in der Datei">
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
                    <strong>{folder.name || 'Ohne Ordner'}</strong>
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
          Wähl Listen und Decks nur dazu, wenn du ihre Karten besitzt und sie nicht schon in einem Ordner stehen.
        </Text>
      )}
    </div>
  )
}

function Problems({ problems }: { problems: ListProblem[] }) {
  const leftOut = problems.filter(({ added }) => !added)
  const changed = problems.filter(({ added }) => added)
  return (
    <>
      <ProblemSection
        title={leftOut.length === 1 ? 'Eine Zeile fehlt' : `${formatCount(leftOut.length)} Zeilen fehlen`}
        problems={leftOut}
      />
      <ProblemSection
        title={
          changed.length === 1
            ? 'Bei einer Karte solltest du den Druck prüfen'
            : `Bei ${formatCount(changed.length)} Karten solltest du den Druck prüfen`
        }
        problems={changed}
      />
    </>
  )
}

function ProblemSection({ title, problems }: { title: string; problems: ListProblem[] }) {
  if (problems.length === 0) return null
  return (
    <section>
      <Text fw={700}>{title}</Text>
      <ProblemLines>
        {problems.slice(0, MAX_PROBLEMS).map(({ line, text, message, added }) => (
          <ProblemLine key={line} line={line} text={text} message={textOf(message)} isSolved={added} />
        ))}
      </ProblemLines>
      {problems.length > MAX_PROBLEMS && (
        <Text mt="xs" className={classes.note}>
          und {formatCount(problems.length - MAX_PROBLEMS)} weitere
        </Text>
      )}
    </section>
  )
}
