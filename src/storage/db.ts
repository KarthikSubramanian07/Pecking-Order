/**
 * IndexedDB persistence. Three object stores:
 *   boards: Board JSON keyed by board id
 *   images: processed image Blobs keyed by SHA-256 hash (content-addressed,
 *           so the same picture used on five boards is stored once)
 *   meta:   reserved for small key/value data; kept so existing databases
 *           never need a version bump
 *
 * localStorage is never used for images: it is synchronous, string-only and
 * capped at ~5 MB, which is the #1 way tier-list apps lose people's work.
 */
import { type DBSchema, type IDBPDatabase, openDB } from 'idb'
import { referencedImages, summarize } from '@/core/board'
import type { Board, BoardSummary, ImageHash } from '@/core/types'
import { parseBoard } from '@/core/validate'

export interface StoredImage {
  hash: ImageHash
  blob: Blob
  width: number
  height: number
  createdAt: number
}

interface PeckDB extends DBSchema {
  boards: { key: string; value: Board }
  images: { key: ImageHash; value: StoredImage }
  meta: { key: string; value: unknown }
}

const DB_NAME = 'pecking-order'
const DB_VERSION = 1
/** Imports store their images first and save the board that uses them last. */
const UNSAVED_IMAGE_GRACE_MS = 60 * 60 * 1000

let dbPromise: Promise<IDBPDatabase<PeckDB>> | null = null

function db(): Promise<IDBPDatabase<PeckDB>> {
  if (dbPromise) return dbPromise
  const opening = openDB<PeckDB>(DB_NAME, DB_VERSION, {
    upgrade(database) {
      database.createObjectStore('boards', { keyPath: 'id' })
      database.createObjectStore('images', { keyPath: 'hash' })
      database.createObjectStore('meta')
    },
    blocking() {
      // Another tab wants to upgrade: step aside so it can.
      void opening.then((d) => d.close())
      forget()
    },
    terminated: forget,
  })
  // A connection that failed to open or died must not be handed out again.
  function forget() {
    if (dbPromise === opening) dbPromise = null
  }
  opening.catch(forget)
  dbPromise = opening
  return opening
}

/** Test hook: close and forget the cached connection. */
export async function resetDbForTests(): Promise<void> {
  const open = dbPromise
  dbPromise = null
  if (open) (await open).close()
}

// ─── Boards ───────────────────────────────────────────────────────────────

export async function listBoards(): Promise<BoardSummary[]> {
  const all = await (await db()).getAll('boards')
  return all.map(summarize).sort((a, b) => b.updatedAt - a.updatedAt)
}

export async function getBoard(id: string): Promise<Board | undefined> {
  const raw = await (await db()).get('boards', id)
  if (!raw) return undefined
  try {
    return parseBoard(raw)
  } catch (err) {
    console.error('Stored board failed validation', err)
    return undefined
  }
}

export async function putBoard(board: Board): Promise<void> {
  await (await db()).put('boards', board)
}

export async function deleteBoard(id: string): Promise<void> {
  await (await db()).delete('boards', id)
}

// ─── Images ───────────────────────────────────────────────────────────────

/** Storing a known image again renews its `createdAt`, which protects it from garbage collection. */
export async function putImage(image: StoredImage): Promise<void> {
  await (await db()).put('images', image)
}

export async function getImage(hash: ImageHash): Promise<StoredImage | undefined> {
  return (await db()).get('images', hash)
}

/**
 * Deletes images no board references. `extraKeep` protects images that are
 * referenced only by unsaved in-memory state (e.g. the undo stack). Recent
 * images stay too: a template or backup may still be on its way to a board.
 */
export async function collectGarbage(extraKeep: Iterable<ImageHash> = []): Promise<number> {
  const d = await db()
  const keep = new Set(extraKeep)
  for (const board of await d.getAll('boards')) {
    for (const h of referencedImages(board)) keep.add(h)
  }
  const tx = d.transaction('images', 'readwrite')
  const cutoff = Date.now() - UNSAVED_IMAGE_GRACE_MS
  let removed = 0
  for (const key of await tx.store.getAllKeys()) {
    if (keep.has(key)) continue
    const image = await tx.store.get(key)
    if (image && image.createdAt > cutoff) continue
    await tx.store.delete(key)
    removed++
  }
  await tx.done
  return removed
}

// ─── Meta ─────────────────────────────────────────────────────────────────

/**
 * Asks the browser not to evict our data under storage pressure.
 * Safari otherwise deletes script-written storage after 7 days without a visit.
 */
export async function requestPersistence(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false
    if (await navigator.storage.persisted()) return true
    return await navigator.storage.persist()
  } catch {
    return false
  }
}
