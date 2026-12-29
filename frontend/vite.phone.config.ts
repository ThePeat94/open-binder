import { readFileSync } from 'node:fs'
import { defineConfig, mergeConfig } from 'vitest/config'
import config from './vite.config.ts'

const { key, cert } = JSON.parse(readFileSync('../data/phone/certificate.json', 'utf8'))

/** Opens the finished interface for phones on the same Wi-Fi. `deck-tracker phone` has made the certificate. */
export default mergeConfig(
  config,
  defineConfig({
    preview: { host: true, port: 4643, https: { key, cert }, proxy: { '/api': 'http://127.0.0.1:4603' } },
  }),
)
