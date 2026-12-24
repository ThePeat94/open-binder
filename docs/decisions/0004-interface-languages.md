# 0004: Interface languages

As of 24 December 2026

## Decision

The interface is in English by default. German is a choice that each device keeps in the local storage of its browser.
The app does not detect the language of the browser. The texts are typed TypeScript objects in the repo, without a
library.

- **Texts of the interface:** `defineMessages` in `web/i18n.ts` takes both languages side by side and returns the chosen
  one. The German object must have the same type as the English one, so the compiler reports a missing translation.
- **Messages of the server:** The server sends an id with values instead of a text, for example
  `{ id: 'collectionExists', name: 'Binder' }`. The interface picks the text from the catalog in `shared/messages.ts`.
- **Changing the language** reloads the page. A text can therefore be read once and never has to change while the page
  is open.

## Options considered

| Option        | Assessment                                                                                                                       |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| i18next       | made for many languages, translation services and lazy loading, keys are strings that the compiler only checks after extra setup |
| Lingui        | plural rules for many languages and files for translators, needs another build step                                              |
| Paraglide     | typed messages, needs another build step                                                                                         |
| Typed objects | no dependency, no build step, checked by the compiler                                                                            |

The libraries have more features than the app needs with two languages that are maintained in the repo: plural rules for
many languages, translation services and lazy loading. The price would be another build step or untyped keys.

## Consequences

- Both languages are in the bundle. The German texts add about 10 kB (gzipped).
- A third language would mean touching every `messages.ts` file.
- Plural forms are written by hand, as a condition in the text.
- The output in the terminal and the page that asks for the access key are only in English, because the server does not
  know which language was chosen.

## When to reconsider

If a third language is added, or if people who do not work in the repo translate the texts.
