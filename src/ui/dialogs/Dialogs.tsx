import { lazy, Suspense } from 'react'
import { useUiStore } from '@/state/uiStore'
import { Dialog } from '../primitives/Dialog'
import { LOAD_FAILED, LoadBoundary, ReloadButton } from '../primitives/LoadBoundary'
import { ItemDialog } from './ItemDialog'
import { NewBoardDialog } from './NewBoardDialog'
import { ShortcutsDialog } from './ShortcutsDialog'

// Heavier dialogs load on demand to keep first paint lean.
const SearchDialog = lazy(() => import('./SearchDialog'))
const ExportDialog = lazy(() => import('./ExportDialog'))
const PeckOffDialog = lazy(() => import('./PeckOffDialog'))

export function Dialogs() {
  const dialog = useUiStore((s) => s.dialog)
  const close = useUiStore((s) => s.close)
  return (
    <LoadBoundary
      fallback={(retry) => {
        const dismiss = () => {
          close()
          retry()
        }
        return (
          <Dialog
            open
            onClose={dismiss}
            title="This part didn't load"
            size="sm"
            footer={<ReloadButton />}
          >
            <p>{LOAD_FAILED}</p>
          </Dialog>
        )
      }}
    >
      <NewBoardDialog open={dialog === 'new'} onClose={close} />
      <ShortcutsDialog open={dialog === 'shortcuts'} onClose={close} />
      <ItemDialog open={dialog === 'item'} onClose={close} />
      <Suspense fallback={null}>
        {dialog === 'search' && <SearchDialog open onClose={close} />}
        {dialog === 'export' && <ExportDialog open onClose={close} />}
        {dialog === 'peckoff' && <PeckOffDialog open onClose={close} />}
      </Suspense>
    </LoadBoundary>
  )
}
