import { ActionIcon, Button, Checkbox, createTheme, Kbd, type MantineColorsTuple, Tooltip } from '@mantine/core'

const iris: MantineColorsTuple = [
  '#f1eefb',
  '#ddd6f3',
  '#c9bee9',
  '#b39adf',
  '#9f84d3',
  '#8b6dc6',
  '#7757b4',
  '#64469c',
  '#513882',
  '#3f2b67',
]

const dark: MantineColorsTuple = [
  '#e6e3f1',
  '#c5c0d8',
  '#a09bb8',
  '#7d7898',
  '#3a3752',
  '#302d46',
  '#262438',
  '#1d1b2a',
  '#181624',
  '#13111d',
]

export const theme = createTheme({
  primaryColor: 'iris',
  primaryShade: { light: 6, dark: 3 },
  autoContrast: true,
  colors: { iris, dark },
  fontFamily: "'Recursive Variable', system-ui, sans-serif",
  fontFamilyMonospace: "'Recursive Variable', ui-monospace, monospace",
  headings: { fontFamily: "'Recursive Variable', system-ui, sans-serif", fontWeight: '700', textWrap: 'balance' },
  defaultRadius: 'sm',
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
    Kbd: Kbd.extend({ defaultProps: { size: 'xs' } }),
    Tooltip: Tooltip.extend({ defaultProps: { openDelay: 400, withArrow: true } }),
  },
})
