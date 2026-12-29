import { dirname, join } from 'node:path'

export const dbPath = process.env.DB_PATH ?? join(import.meta.dirname, '..', 'data', 'cards.db')
export const accessKeyPath = join(dirname(dbPath), 'access-key.txt')
