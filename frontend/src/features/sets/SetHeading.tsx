import { ActionIcon } from '@mantine/core'
import { IconArrowLeft } from '@tabler/icons-react'
import { Link } from '@tanstack/react-router'
import { Mat } from '../../components/Mat.tsx'
import { formatDate } from '../../format.ts'
import type { SetInfo } from '../../shared/api.ts'
import { t } from './messages.ts'
import classes from './SetHeading.module.css'
import { SetProgress } from './SetProgress.tsx'

export function SetHeading({ set }: { set: SetInfo }) {
  const missing = set.cards - set.owned
  return (
    <Mat color="gray" covers={[set.cover]}>
      <div className={classes.heading}>
        <ActionIcon component={Link} to="/sets" className={classes.back} aria-label={t.backToSets}>
          <IconArrowLeft size={22} />
        </ActionIcon>
        <h1>{set.name}</h1>
        <p>{t.released(set.code.toUpperCase(), formatDate(set.releasedAt))}</p>
        <div className={classes.progress}>
          <strong>{t.progress(set.owned, set.cards)}</strong>
          <span>{missing === 0 ? t.complete : set.owned > 0 && t.stillMissing(missing)}</span>
          <SetProgress set={set} />
        </div>
      </div>
    </Mat>
  )
}
