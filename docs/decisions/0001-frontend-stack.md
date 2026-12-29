# 0001: Frontend stack

As of 23 December 2026

## Decision

Mantine 9 as the UI toolkit, with TanStack Router and Query, Zod, Biome, Vitest and Playwright.

## Comparison of the UI toolkits

Measured with the same ten components (button, text field, autocomplete, dialog, drawer, slider, switch, tooltip, tabs,
menu), including React, gzipped.

| Toolkit                              | JS     | CSS             | Packages | Assessment                                                                              |
| ------------------------------------ | ------ | --------------- | -------- | --------------------------------------------------------------------------------------- |
| Mantine 9.9                          | 139 kB | 38 kB           | 38       | tags input, charts, upload, forms and notifications from one source, all in one version |
| Base UI 1.10 (the base of shadcn/ui) | 163 kB | without styling | 27       | full freedom, but styling and copied component code are ours to maintain                |
| HeroUI 3.2                           | 165 kB | not measured    | 37       | no charts                                                                               |
| MUI 9.6                              | 166 kB | in the JS       | 99       | very common, but the Material look would need many overrides                            |

## Rules

- The search in the URL (`q`) is the only source for filters. The filter panel and the search bar read and write the
  same text, and the server understands it with the same parser.
- Colors come from the variables in `frontend/src/styles.css`, Mantine defaults from `frontend/src/theme.ts`.
- Custom CSS goes into CSS modules next to the component. No Tailwind, no PostCSS.

## When to reconsider

If Mantine has no release for more than six months or does not support a new React version.
