// @vitest-environment node
import { deflateRawSync, inflateRawSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { createBoard, MAX_ITEMS, opAddItems } from '@/core/board'
import { COOP } from '@/core/types'
import { decodeBoardLink, encodeBoardLink } from './boardLink'

describe('board links', () => {
  it('round-trips tier order, duplicate labels, template ids and the unranked pool as text', async () => {
    const board = createBoard({ title: 'Café 🐣' })
    const tier = board.tiers[0]
    if (!tier) throw new Error('Missing first tier')
    board.pack = { id: 'fruit', version: '1' }
    opAddItems(
      board,
      [
        { label: '桃', packItemId: 'peach' },
        {
          label: '桃',
          image: 'a'.repeat(64),
          credit: { provider: 'url', sourceUrl: 'https://example.org/photo' },
        },
        { label: 'Pear' },
      ],
      tier.id,
    )
    opAddItems(board, [{ label: 'Plum' }])
    const payload = await encodeBoardLink(board)
    expect(payload).toMatch(/^[\w-]+$/)
    const json = inflateRawSync(Buffer.from(payload, 'base64url')).toString()
    expect(json).not.toContain(board.id)
    expect(json).not.toContain('example.org')
    expect(json).not.toContain('a'.repeat(64))

    const copy = await decodeBoardLink(payload)
    expect(copy.id).not.toBe(board.id)
    expect(copy.title).toBe(board.title)
    expect(copy.pack).toEqual(board.pack)
    expect(copy.tiers.map(({ label, color }) => [label, color])).toEqual(
      board.tiers.map(({ label, color }) => [label, color]),
    )
    const row = (id: string) => copy.placement[id]?.map((key) => copy.items[key])
    const ranked = row(copy.tiers[0]?.id ?? '')
    expect(ranked?.map((item) => item?.label)).toEqual(['桃', '桃', 'Pear'])
    expect(ranked?.[0]?.packItemId).toBe('peach')
    expect(ranked?.[1]?.image).toBeUndefined()
    expect(row(COOP)?.[0]?.label).toBe('Plum')
  })

  it('shares 300 text items in a compact fragment', async () => {
    const board = createBoard()
    opAddItems(
      board,
      Array.from({ length: 300 }, (_, i) => ({ label: `Item ${i}` })),
    )
    const payload = await encodeBoardLink(board)
    expect(payload.length).toBeLessThan(2000)
    expect((await decodeBoardLink(payload)).placement[COOP]).toHaveLength(300)
  })

  it('rejects malformed, unsupported and oversized input before creating a board', async () => {
    const encode = (input: unknown) => deflateRawSync(JSON.stringify(input)).toString('base64url')
    const valid = { v: 1, title: 'Fruit', tiers: [], coop: [] }
    for (const input of [
      '',
      'bad!',
      'a'.repeat(32769),
      'abc',
      encode({ ...valid, v: 2 }),
      encode({ ...valid, coop: [{ image: 'a'.repeat(64) }] }),
      encode({ ...valid, coop: Array(MAX_ITEMS + 1).fill('x') }),
      encode({ ...valid, title: 'a'.repeat(1_048_577) }),
    ]) {
      await expect(decodeBoardLink(input)).rejects.toThrow()
    }
  })
})
