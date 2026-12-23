# 0001: Frontend-Stack

Stand: 23.12.2026

## Entscheidung

Mantine 9 als UI-Toolkit, dazu TanStack Router und Query, Zod, Biome, Vitest und Playwright.

## Vergleich der UI-Toolkits

Gemessen mit denselben zehn Bausteinen (Button, Textfeld, Autocomplete, Dialog, Drawer, Slider, Umschalter, Tooltip,
Tabs, Menü), React eingerechnet, gzip.

| Toolkit                            | JS     | CSS            | Pakete | Einschätzung                                                                                   |
| ---------------------------------- | ------ | -------------- | ------ | ---------------------------------------------------------------------------------------------- |
| Mantine 9.9                        | 139 kB | 38 kB          | 38     | Tags-Eingabe, Charts, Upload, Formulare und Benachrichtigungen aus einer Hand, gleiche Version |
| Base UI 1.10 (Basis von shadcn/ui) | 163 kB | ohne Styling   | 27     | volle Freiheit, aber Styling und kopierter Komponenten-Code müssen selbst gepflegt werden      |
| HeroUI 3.2                         | 165 kB | nicht gemessen | 37     | keine Charts                                                                                   |
| MUI 9.6                            | 166 kB | im JS          | 99     | sehr verbreitet, Material-Look müsste stark überschrieben werden                               |

## Regeln

- Die Suche in der URL (`q`) ist die einzige Quelle für Filter. Filterleiste und Suchleiste lesen und schreiben
  denselben Text, der Server versteht ihn mit demselben Parser.
- Farben kommen aus den Variablen in `web/styles.css`, Mantine-Vorgaben aus `web/theme.ts`.
- Eigenes CSS als CSS-Module neben der Komponente. Kein Tailwind, kein PostCSS.

## Wann neu bewerten

Wenn Mantine länger als sechs Monate kein Release bekommt oder eine neue React-Version nicht unterstützt.
