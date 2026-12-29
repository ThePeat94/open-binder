import { afterEach, describe, expect, it, vi } from 'vitest'

describe('the list that is stored on the device', () => {
  const shown = (id: string, collectorNumber: string) => ({
    id,
    name: 'Lightning Bolt',
    flavorName: null,
    thumb: `/${id}.jpg`,
    setCode: id,
    setName: `Set ${id}`,
    collectorNumber,
    releasedAt: '2010-07-16',
    finishes: ['nonfoil', 'foil'],
    prices: { nonfoil: 1.5, foil: 4, etched: null },
  })
  const [m10, m11] = [shown('m10', '146'), shown('m11', '149')]
  const inPile = {
    id: 1798570001500,
    card: m10,
    printings: [m10, m11],
    isCertain: true,
    isReading: false,
    finish: 'nonfoil',
    language: 'en',
    condition: 'near_mint',
    quantity: 2,
    scans: [1798570000000, 1798570001500],
  }
  const beingRead = {
    id: 1798570003000,
    card: m11,
    printings: [m11, m10],
    isCertain: false,
    isReading: true,
    finish: 'foil',
    language: 'de',
    condition: 'near_mint',
    quantity: 1,
    scans: [1798570003000],
    chosen: { finish: 'foil', language: 'de' },
  }
  const question = {
    id: 1798570004000,
    candidates: [{ oracleId: 'bolt', name: 'Lightning Bolt', distance: 12, hash: 0, printings: [m11, m10] }],
    texts: ['14?'],
  }

  /** Reads the list like the app does after a start and answers what it writes back. */
  async function readAndWrite(stored: string) {
    vi.resetModules()
    const setItem = vi.fn()
    vi.stubGlobal('localStorage', { getItem: (key: string) => (key === 'scanned-cards' ? stored : null), setItem })
    const { updateSession } = await import('./session.ts')
    updateSession(() => ({}))
    const [key, value] = setItem.mock.lastCall as [string, string]
    expect(key).toBe('scanned-cards')
    return JSON.parse(value)
  }
  afterEach(() => vi.unstubAllGlobals())

  it('is still there with everything that was set, and nobody waits for small print any more', async () => {
    const { chosen, ...read } = beingRead
    expect(await readAndWrite(JSON.stringify({ rows: [beingRead, inPile], questions: [question] }))).toEqual({
      rows: [{ ...read, isReading: false }, inPile],
      questions: [question],
    })
  })

  it('may be from the first version, which stored less', async () => {
    const { isReading, scans, ...row } = inPile
    expect(await readAndWrite(JSON.stringify({ rows: [row] }))).toEqual({ rows: [row], questions: [] })
  })

  it('is empty when it cannot be read', async () => {
    expect(await readAndWrite('{"rows":')).toEqual({ rows: [], questions: [] })
  })
})
