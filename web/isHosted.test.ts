import { expect, it } from 'vitest'
import { isHomeName } from './isHosted.ts'

it.each(['localhost', '127.0.0.1', '192.168.178.20', '[::1]', 'my-mac.local'])('%s is at home', (name) => {
  expect(isHomeName(name)).toBe(true)
})

it.each(['karten.example.de', 'local.example.de', '10.example.com'])('%s is on the internet', (name) => {
  expect(isHomeName(name)).toBe(false)
})
