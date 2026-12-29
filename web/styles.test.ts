import { globSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { expect, test } from 'vitest'

test('every class that a component takes from its CSS module exists there', () => {
  const missing = globSync('web/**/*.tsx').flatMap((file) => {
    const code = readFileSync(file, 'utf8')
    return [...code.matchAll(/import (\w+) from '([^']+\.module\.css)'/g)].flatMap(([, name = '', path = '']) => {
      const css = readFileSync(join(dirname(file), path), 'utf8')
      const used = new Set([...code.matchAll(new RegExp(`(?<![\\w./])${name}\\.(\\w+)`, 'g'))].map(([, key]) => key))
      return [...used].filter((key) => !new RegExp(`\\.${key}(?![\\w-])`).test(css)).map((key) => `${file}: ${key}`)
    })
  })
  expect(missing).toEqual([])
})
