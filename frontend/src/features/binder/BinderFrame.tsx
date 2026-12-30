import { ActionIcon, Box, Button, Center, CloseButton, Drawer, Loader } from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { IconLayoutGrid } from '@tabler/icons-react'
import type { ReactNode } from 'react'
import { AppFrame } from '../../components/AppFrame.tsx'
import { useIsWide } from '../../useIsWide.ts'
import classes from './BinderFrame.module.css'
import { t } from './messages.ts'

type Props = {
  name: string | undefined
  /** Leads to the list with the same cards. */
  back: ReactNode
  setup: ReactNode
  /** The details of the open card. */
  panel: ReactNode
  /** Nothing while the cards load. */
  children: ReactNode
}

/** The binder gets the whole screen. While it is set up, it stays visible and shows every change. */
export function BinderFrame({ name, back, setup, panel, children }: Props) {
  const isWide = useIsWide()
  const [isSettingUp, { toggle, close }] = useDisclosure(false)
  const besideBinder = isWide && isSettingUp && (
    <section aria-label={t.setUpBinder}>
      <div className={classes.heading}>
        <h2>{t.setUpBinder}</h2>
        <CloseButton aria-label={t.close} onClick={close} />
      </div>
      {setup}
    </section>
  )
  return (
    <AppFrame
      isFullScreen
      title={name && t.binderOf(name)}
      header={
        <>
          {back}
          <h1 className={classes.name}>{name}</h1>
          <Button visibleFrom="sm" variant="default" aria-expanded={isSettingUp} onClick={toggle}>
            <IconLayoutGrid size={19} />
            <span className={classes.setUp}>{t.setUp}</span>
          </Button>
          <ActionIcon hiddenFrom="sm" aria-label={t.setUpBinder} aria-expanded={isSettingUp} onClick={toggle}>
            <IconLayoutGrid size={22} />
          </ActionIcon>
        </>
      }
      aside={panel || besideBinder}
    >
      <div data-covered={(isSettingUp && !isWide) || undefined}>
        {children || (
          <Center h="60dvh">
            <Loader size="sm" />
          </Center>
        )}
      </div>
      <Drawer
        opened={isSettingUp && !isWide}
        onClose={close}
        position="bottom"
        size="auto"
        title={t.setUpBinder}
        closeButtonProps={{ 'aria-label': t.close }}
        overlayProps={{ backgroundOpacity: 0 }}
        classNames={{ content: classes.drawer, title: classes.title }}
      >
        <Box pb="env(safe-area-inset-bottom)">{setup}</Box>
      </Drawer>
    </AppFrame>
  )
}
