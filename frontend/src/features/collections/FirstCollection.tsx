import { Button } from '@mantine/core'
import { IconFileImport, IconPlus } from '@tabler/icons-react'
import { Mat } from '../../components/Mat.tsx'
import buttons from '../../components/matButtons.module.css'
import classes from './FirstCollection.module.css'
import { t } from './messages.tsx'

type Props = { onCreate: () => void; onImport: () => void }

export const FirstCollection = ({ onCreate, onImport }: Props) => (
  <Mat color="teal">
    <h2 className={classes.title}>{t.firstCollection}</h2>
    <p className={classes.hint}>{t.firstCollectionHint}</p>
    <div className={classes.actions}>
      <Button className={buttons.main} leftSection={<IconPlus size={18} />} onClick={onCreate}>
        {t.newCollection}
      </Button>
      <Button className={buttons.other} leftSection={<IconFileImport size={18} />} onClick={onImport}>
        {t.importCards}
      </Button>
    </div>
  </Mat>
)
