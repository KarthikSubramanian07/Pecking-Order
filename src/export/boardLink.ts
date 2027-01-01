import { MAX_ITEMS, MAX_TIERS } from '@/core/board'
import { newId } from '@/core/ids'
import { type Board, COOP, type Item } from '@/core/types'
import { parseBoard } from '@/core/validate'

// Bound both what we put on the clipboard and what an untrusted link can expand to.
const MAX_PAYLOAD = 32_768
const MAX_BYTES = 1_048_576
const tooBig = 'This board is too large for a link. Try a .peck backup instead.'
const invalid = 'This link is incomplete or invalid.'

/** Placement is implicit. An item is a label or a [label, template item id] pair. */
export async function encodeBoardLink(board: Board): Promise<string> {
  const row = (id: string) =>
    board.placement[id]?.map((key) => {
      const item = board.items[key]
      if (!item) throw new Error(invalid)
      return item.packItemId ? [item.label, item.packItemId] : item.label
    })
  const data = {
    v: 1,
    title: board.title,
    pack: board.pack && { id: board.pack.id, version: board.pack.version },
    tiers: board.tiers.map(({ id, label, color }) => ({ label, color, items: row(id) })),
    coop: row(COOP),
  }
  const blob = new Blob([JSON.stringify(data)])
  if (blob.size > MAX_BYTES) throw new RangeError(tooBig)
  const stream = blob.stream().pipeThrough(new CompressionStream('deflate-raw'))
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer())
  if (bytes.length > (MAX_PAYLOAD * 3) / 4) throw new RangeError(tooBig)
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
}

async function readPayload(payload: string): Promise<unknown> {
  if (payload.length > MAX_PAYLOAD || !/^[\w-]+$/.test(payload)) throw new Error(invalid)
  const binary = atob(payload.replaceAll('-', '+').replaceAll('_', '/'))
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
  const reader = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream('deflate-raw'))
    .getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let json = ''
  let size = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) return JSON.parse(json + decoder.decode())
    size += value.byteLength
    if (size > MAX_BYTES) {
      await reader.cancel()
      throw new Error(invalid)
    }
    json += decoder.decode(value, { stream: true })
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export async function decodeBoardLink(payload: string): Promise<Board> {
  const data = await readPayload(payload)
  if (
    !isRecord(data) ||
    data.v !== 1 ||
    typeof data.title !== 'string' ||
    !Array.isArray(data.tiers) ||
    data.tiers.length > MAX_TIERS
  ) {
    throw new Error(invalid)
  }

  // Never accept storage keys, image hashes, URLs or credits from a link.
  const items: Record<string, Item> = {}
  const placement: Board['placement'] = {}
  let count = 0
  function addRow(id: string, row: unknown) {
    if (!Array.isArray(row) || count + row.length > MAX_ITEMS) throw new Error(invalid)
    placement[id] = row.map((entry) => {
      const key = newId('i')
      count++
      if (typeof entry === 'string') items[key] = { id: key, label: entry }
      else if (
        Array.isArray(entry) &&
        entry.length === 2 &&
        typeof entry[0] === 'string' &&
        typeof entry[1] === 'string'
      ) {
        items[key] = { id: key, label: entry[0], packItemId: entry[1] }
      } else throw new Error(invalid)
      return key
    })
  }

  const tiers = data.tiers.map((tier) => {
    if (!isRecord(tier) || typeof tier.label !== 'string' || typeof tier.color !== 'string')
      throw new Error(invalid)
    const id = newId('t')
    addRow(id, tier.items)
    return { id, label: tier.label, color: tier.color }
  })
  addRow(COOP, data.coop)
  return parseBoard({ v: 1, title: data.title, pack: data.pack, tiers, items, placement })
}
