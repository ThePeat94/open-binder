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

  /** Holds as many characters as there is space for. */
  function stubStorage(stored?: string, space = Number.POSITIVE_INFINITY) {
    const items = new Map(stored === undefined ? [] : [['scanned-cards', stored]])
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => items.get(key) ?? null,
      setItem(key: string, value: string) {
        const others = [...items].filter(([other]) => other !== key).map(([, text]) => text.length)
        if (others.reduce((sum, length) => sum + length, value.length) > space)
          throw new DOMException('', 'QuotaExceededError')
        items.set(key, value)
      },
    })
    return (key = 'scanned-cards') => JSON.parse(items.get(key) ?? 'null')
  }
  /** Like the app after a start, or in another window. */
  async function openWindow() {
    vi.resetModules()
    const { updateSession } = await import('./session.ts')
    return (...rows: object[]) =>
      updateSession((session) => ({ rows: [...(rows as typeof session.rows), ...session.rows] }))
  }
  /** Reads the list and answers what the app writes back. */
  async function readAndWrite(stored: string) {
    const read = stubStorage(stored)
    await (await openWindow())()
    return read()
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

  it('keeps what two windows add at the same time', async () => {
    const read = stubStorage()
    const windows = [await openWindow(), await openWindow()]
    const ids = [1, 2, 3]
    await Promise.all(ids.flatMap((id) => windows.map((add, window) => add({ ...inPile, id: 10 * window + id }))))
    expect(read().rows.map(({ id }: { id: number }) => id)).toEqual([13, 3, 12, 2, 11, 1])
  })

  it('does not count what there is no space for, and keeps everything else', async () => {
    const stored = JSON.stringify({ rows: [inPile], questions: [] })
    const read = stubStorage(stored, stored.length + 10)
    const add = await openWindow()
    expect(await add({ ...inPile, id: 1 })).toBeNull()
    expect((await add())?.rows).toEqual([inPile])
    expect(read().rows).toEqual([inPile])
  })

  describe('with cards on their way to a collection', () => {
    const pile = { id: '0192', to: { id: 3, name: 'Red binder', binderSheets: null }, rows: [inPile] }

    async function sendAll(stored: string, space?: number) {
      const read = stubStorage(stored, space)
      await openWindow()
      const { updateSession } = await import('./session.ts')
      const toPile = () => updateSession(() => ({ rows: [], piles: [pile as never] }), { mayUseReserve: true })
      return { read, updateSession, wasSent: (await toPile()) !== null }
    }

    it('keeps them, even when an older version of the app stores its list', async () => {
      const { read } = await sendAll(JSON.stringify({ rows: [inPile], questions: [] }))
      expect(read()).toEqual({ rows: [], questions: [] })
      localStorage.setItem('scanned-cards', JSON.stringify({ rows: [beingRead], questions: [] }))
      await (await openWindow())()
      expect(read('scanned-piles')).toEqual([pile])
    })

    it('has space for that when the storage is full', async () => {
      const full = JSON.stringify({ rows: [inPile], questions: [] }) + ' '.repeat(1000)
      const { read, wasSent } = await sendAll(full, full.length)
      expect(wasSent).toBe(true)
      expect([read().rows, read('scanned-piles')]).toEqual([[], [pile]])
    })

    it('changes nothing when there is only space for half of the change', async () => {
      const list = JSON.stringify({ rows: [inPile], questions: [] })
      const { read, wasSent } = await sendAll(list, list.length)
      expect(wasSent).toBe(false)
      expect([read().rows, read('scanned-piles')]).toEqual([[inPile], null])
    })
  })

  it('lasts until the window is closed when the browser stores nothing', async () => {
    vi.stubGlobal('localStorage', undefined)
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('', 'SecurityError')
      },
    })
    const add = await openWindow()
    await add({ ...inPile, id: 1 })
    expect((await add({ ...inPile, id: 2 }))?.rows).toMatchObject([{ id: 2 }, { id: 1 }])
  })
})
