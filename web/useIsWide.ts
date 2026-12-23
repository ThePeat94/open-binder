import { useMediaQuery } from '@mantine/hooks'

/** Wide screens show navigation, filters and details beside the content, phones one after the other. */
export const useIsWide = () => useMediaQuery('(min-width: 62em)', undefined, { getInitialValueInEffect: false })
