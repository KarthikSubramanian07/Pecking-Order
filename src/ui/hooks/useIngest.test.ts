import { beforeEach, expect, it, vi } from 'vitest'
import { type IngestResult, ingestDataTransfer } from '@/images/ingest'
import { useBoardStore } from '@/state/boardStore'
import { useUiStore } from '@/state/uiStore'
import { getBoard } from '@/storage/db'
import { ingestTransfer } from './useIngest'

vi.mock('@/images/ingest', () => ({ ingestDataTransfer: vi.fn() }))

const s = () => useBoardStore.getState()
const labels = (board = s().board) => Object.values(board?.items ?? {}).map((i) => i.label)
const toast = () => useUiStore.getState().toasts.at(-1)?.message

/** Starts a drop whose pictures are ready only once `finish` is called. */
function drop() {
  let finish = (_: IngestResult) => {}
  vi.mocked(ingestDataTransfer).mockReturnValue(
    new Promise((resolve) => {
      finish = resolve
    }),
  )
  ingestTransfer({} as DataTransfer)
  return async (result: Partial<IngestResult>) => {
    finish({ items: [], failed: [], ...result })
    await vi.waitFor(() => expect(useUiStore.getState().busy).toBeNull())
  }
}

beforeEach(async () => {
  window.scrollTo = vi.fn()
  history.replaceState(null, '', '/')
  await s().closeBoard()
  for (const b of s().boards) await s().deleteBoard(b.id)
  useUiStore.setState({ toasts: [] })
})

it('adds slow imports to the board they were dropped on', async () => {
  const first = await s().newBoard({ title: 'First' })
  const finish = drop()
  await s().newBoard({ title: 'Second' })
  await finish({ items: [{ label: 'Egg' }] })

  expect(labels()).toEqual([])
  expect(labels(await getBoard(first))).toEqual(['Egg'])
  expect(toast()).toBe('Added 1 item to “First”')
})

it('says so when that board was deleted in the meantime', async () => {
  const gone = await s().newBoard({ title: 'Gone' })
  const finish = drop()
  await s().newBoard({ title: 'Other' })
  await s().deleteBoard(gone)
  await finish({ items: [{ label: 'Egg' }] })

  expect(labels()).toEqual([])
  expect(toast()).toMatch(/was deleted/)
})

it('starts a board for a drop on the home page', async () => {
  await drop()({ items: [{ label: 'Egg' }] })
  expect(labels()).toEqual(['Egg'])
  expect(location.pathname).toBe(`/b/${s().board?.id}`)
  expect(toast()).toBe('Added 1 item to the Coop')
})

it('explains a drop with nothing usable instead of opening an empty board', async () => {
  await drop()({})
  expect(s().boards).toEqual([])
  expect(location.pathname).toBe('/')
  expect(toast()).toBe('No pictures or text in there to add.')
})
