import { forceCloseDatabase } from 'fake-indexeddb'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createBoard, opAddItems } from '@/core/board'
import { collectGarbage, getImage, listBoards, putBoard, putImage, resetDbForTests } from './db'

const HOUR = 60 * 60 * 1000

const wipe = async () => {
  await resetDbForTests()
  await new Promise((r) => {
    const req = indexedDB.deleteDatabase('pecking-order')
    req.onsuccess = req.onerror = r
  })
}

const image = (letter: string, age: number) => ({
  hash: letter.repeat(64),
  blob: new Blob([letter]),
  width: 1,
  height: 1,
  createdAt: Date.now() - age,
})

beforeEach(wipe)

describe('collectGarbage', () => {
  it('removes only old images that no board uses', async () => {
    const [used, kept, orphan] = [image('a', 2 * HOUR), image('b', 2 * HOUR), image('c', 2 * HOUR)]
    for (const i of [used, kept, orphan]) await putImage(i)
    const board = createBoard()
    opAddItems(board, [{ label: 'Used', image: used.hash }])
    await putBoard(board)

    expect(await collectGarbage([kept.hash])).toBe(1)
    expect(await getImage(used.hash)).toBeDefined()
    expect(await getImage(kept.hash)).toBeDefined()
    expect(await getImage(orphan.hash)).toBeUndefined()
  })

  it('keeps images an import has stored before saving its board', async () => {
    await putImage(image('d', 0))
    // Already on the device from an earlier board, and now picked up again.
    await putImage(image('e', 2 * HOUR))
    await putImage(image('e', 0))

    expect(await collectGarbage()).toBe(0)
    expect(await getImage('d'.repeat(64))).toBeDefined()
    expect(await getImage('e'.repeat(64))).toBeDefined()
  })
})

describe('connection', () => {
  const openRaw = (version?: number) =>
    new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('pecking-order', version)
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })

  it('opens again after a failed attempt', async () => {
    const newer = await openRaw(2)
    await expect(listBoards()).rejects.toThrow()
    newer.close()
    await new Promise((r) => {
      indexedDB.deleteDatabase('pecking-order').onsuccess = r
    })
    expect(await listBoards()).toEqual([])
  })

  it('opens again after the browser drops the connection', async () => {
    const spy = vi.spyOn(IDBDatabase.prototype, 'transaction')
    await listBoards()
    const connection = spy.mock.contexts[0]
    spy.mockRestore()
    forceCloseDatabase(connection as never)
    await new Promise((r) => setTimeout(r))
    expect(await listBoards()).toEqual([])
  })
})
