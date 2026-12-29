import { ActionIcon, Button, Text } from '@mantine/core'
import { IconPencil, IconTrash } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import type { Tag } from '../../../shared/collections.ts'
import { setTerms } from '../../../shared/query.ts'
import { tagsQuery } from '../../api/queries.ts'
import { AppFrame } from '../../components/AppFrame.tsx'
import { LoadError } from '../../components/LoadError.tsx'
import { PageTitle } from '../../components/PageTitle.tsx'
import { formatCards } from '../../format.ts'
import { DeleteTag } from './DeleteTag.tsx'
import { cardsLink } from './links.ts'
import { t } from './messages.ts'
import { RenameTag } from './RenameTag.tsx'
import classes from './TagsPage.module.css'

export function TagsPage() {
  const tags = useQuery(tagsQuery)
  return (
    <AppFrame
      title={t.tags}
      header={<PageTitle back={{ to: '/collections', label: t.backToCollections }}>{t.tags}</PageTitle>}
    >
      <div className={classes.page}>
        {tags.isError && <LoadError error={tags.error} onRetry={() => void tags.refetch()} />}
        {tags.data?.length === 0 && (
          <>
            <Text mb="lg">{t.noTags}</Text>
            <Button
              renderRoot={(props) => (
                <Link {...props} to="/collections/$collectionId" params={{ collectionId: 'all' }} />
              )}
            >
              {t.toYourCards}
            </Button>
          </>
        )}
        {tags.data && tags.data.length > 0 && (
          <ul className={classes.list}>
            {tags.data.map((tag) => (
              <Row key={tag.name} tag={tag} tags={tags.data} />
            ))}
          </ul>
        )}
      </div>
    </AppFrame>
  )
}

function Row({ tag, tags }: { tag: Tag; tags: Tag[] }) {
  const { name, cards, missing } = tag
  const [dialog, setDialog] = useState<'rename' | 'delete'>()
  const close = () => setDialog(undefined)
  return (
    <li className={classes.row}>
      <div className={classes.text}>
        <Link className={classes.name} {...cardsLink(tag)}>
          {name}
        </Link>
        <span className={classes.cards}>
          {cards > 0 && <span>{formatCards(cards)}</span>}
          {missing > 0 && (
            <Link to="/cards" search={{ q: setTerms('-is:owned', 'tag', [{ value: name }]) }}>
              {t.notOwned(formatCards(missing))}
            </Link>
          )}
        </span>
      </div>
      <ActionIcon size={40} aria-label={t.rename(name)} onClick={() => setDialog('rename')}>
        <IconPencil size={19} />
      </ActionIcon>
      <ActionIcon size={40} aria-label={t.delete(name)} onClick={() => setDialog('delete')}>
        <IconTrash size={19} />
      </ActionIcon>
      <RenameTag tag={tag} tags={tags} opened={dialog === 'rename'} onClose={close} />
      <DeleteTag tag={tag} opened={dialog === 'delete'} onClose={close} />
    </li>
  )
}
