import { beforeEach, describe, expect, it } from 'vitest'
import { createBoard, opAddItems } from '@/core/board'
import { collectGarbage, getImage, putBoard, putImage, resetDbForTests } from './db'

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
