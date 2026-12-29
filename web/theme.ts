import { ActionIcon, Button, Checkbox, createTheme, Kbd, type MantineColorsTuple, Modal, Tooltip } from '@mantine/core'

const teal: MantineColorsTuple = [
  '#e2f7f3',
  '#c3ede6',
  '#97dfd4',
  '#6dd3c4',
  '#45c9b6',
  '#25ab99',
  '#12907f',
  '#0a7669',
  '#086257',
  '#06463f',
]

const red: MantineColorsTuple = [
  '#fdeeec',
  '#f9d5d0',
  '#f3aca3',
  '#f08d80',
  '#ef8170',
  '#d9503f',
  '#bd3828',
  '#b03324',
  '#962a1d',
  '#7a2117',
]

const gray: MantineColorsTuple = [
  '#f5f6f4',
  '#eceeeb',
  '#dcdfdb',
  '#cbcfca',
  '#b3b8b3',
  '#929994',
  '#6a726f',
  '#4a514f',
  '#323836',
  '#191d1c',
]

const dark: MantineColorsTuple = [
  '#f2f1ed',
  '#cfd2cf',
  '#a2a7a5',
  '#7c8280',
  '#363b3c',
  '#2b2f30',
  '#1d2021',
  '#141617',
  '#101213',
  '#0b0d0d',
]

export const theme = createTheme({
  primaryColor: 'teal',
  primaryShade: { light: 7, dark: 4 },
  autoContrast: true,
  black: '#191d1c',
  colors: { teal, red, gray, dark },
  fontFamily: "'Figtree Variable', system-ui, sans-serif",
  fontFamilyMonospace: "'Recursive Variable', ui-monospace, monospace",
  headings: { fontFamily: "'Gabarito Variable', system-ui, sans-serif", fontWeight: '700', textWrap: 'balance' },
  defaultRadius: 'md',
  cursorType: 'pointer',
  respectReducedMotion: true,
  components: {
    Button: Button.extend({
      vars: (_theme, { variant = 'filled' }) => ({
        root: variant === 'filled' ? { '--button-color': 'var(--mantine-primary-color-contrast)' } : {},
      }),
    }),
    Checkbox: Checkbox.extend({
      vars: () => ({ root: { '--checkbox-icon-color': 'var(--mantine-primary-color-contrast)' } }),
    }),
    ActionIcon: ActionIcon.extend({ defaultProps: { variant: 'subtle', color: 'gray', size: 'lg' } }),
    Modal: Modal.extend({
      styles: {
        title: { fontFamily: 'var(--heading-font)', fontWeight: 700, fontSize: 'var(--mantine-font-size-xl)' },
      },
    }),
    Kbd: Kbd.extend({ defaultProps: { size: 'xs' } }),
    Tooltip: Tooltip.extend({ defaultProps: { openDelay: 400, withArrow: true } }),
  },
})
