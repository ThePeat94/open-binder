import '@fontsource-variable/figtree/wght.css'
import '@fontsource-variable/gabarito/wght.css'
import '@fontsource-variable/recursive/mono.css'
import '@mantine/core/styles.css'
import '@mantine/notifications/styles.css'
import 'mana-font/css/mana.css'
import './styles.css'
import { MantineProvider } from '@mantine/core'
import { Notifications } from '@mantine/notifications'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { locale } from './i18n.ts'
import { prepareInstall } from './install.ts'
import { router } from './router.tsx'
import { theme } from './theme.ts'

document.documentElement.lang = locale
prepareInstall()

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 60_000, retry: 1 } } })

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <MantineProvider theme={theme} defaultColorScheme="dark">
      <Notifications position="bottom-center" limit={3} autoClose={3000} />
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </MantineProvider>
  </StrictMode>,
)
