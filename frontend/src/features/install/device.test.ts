import { expect, it } from 'vitest'
import { deviceOf } from './device.ts'

it('tells phones and computers apart', () => {
  const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/26.0 Safari/605.1.15'
  expect(deviceOf({ userAgent: 'Mozilla/5.0 (Linux; Android 16; Pixel 7)', maxTouchPoints: 5 })).toBe('android')
  expect(deviceOf({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)', maxTouchPoints: 5 })).toBe(
    'iphone',
  )
  expect(deviceOf({ userAgent: mac, maxTouchPoints: 5 })).toBe('iphone')
  expect(deviceOf({ userAgent: mac, maxTouchPoints: 0 })).toBe('computer')
})
