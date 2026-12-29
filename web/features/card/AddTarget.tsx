import { UnstyledButton } from '@mantine/core'
import { IconChevronDown, IconPlus } from '@tabler/icons-react'
import { CollectionMark } from '../../components/CollectionMark.tsx'
import { collectionName, describeCopyShort } from '../../format.ts'
import { AddOptions } from './AddOptions.tsx'
import classes from './AddTarget.module.css'
import { t } from './messages.ts'
import { useAddCard } from './useAddCard.ts'

/** Says where the plus buttons of a list of cards put them, and changes it. */
export function AddTarget() {
  const { target, defaults } = useAddCard()
  if (!target) return null
  const kind = describeCopyShort(defaults, { unusualOnly: true })
  return (
    <AddOptions>
      {(toggle) => (
        <UnstyledButton className={classes.target} onClick={toggle}>
          <IconPlus className={classes.plus} size={16} stroke={2.4} aria-hidden />
          <span className={classes.label}>{t.addsTo}</span>
          <CollectionMark color={target.color} />
          <span className={classes.name}>{collectionName(target)}</span>
          {kind && <span className={classes.label}>{kind}</span>}
          <IconChevronDown className={classes.label} size={16} aria-hidden />
        </UnstyledButton>
      )}
    </AddOptions>
  )
}
