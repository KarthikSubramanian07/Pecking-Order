import { useEffect, useRef, useState } from 'react'
import { encodeBoardLink } from '@/export/boardLink'
import { useBoardStore } from '@/state/boardStore'
import { ui } from '@/state/uiStore'
import { Copy } from '@/ui/icons'
import btn from '../primitives/Button.module.css'
import { Dialog } from '../primitives/Dialog'
import { sharePath } from '../router'
import styles from './dialogs.module.css'

export default function ShareDialog({ onClose }: { onClose: () => void }) {
  const board = useBoardStore((s) => s.board)
  const field = useRef<HTMLInputElement>(null)
  const [link, setLink] = useState('')
  const [message, setMessage] = useState('Preparing link…')

  useEffect(() => {
    if (!board) return
    let live = true
    setLink('')
    encodeBoardLink(board).then(
      (payload) => {
        if (!live) return
        setLink(location.origin + sharePath(payload))
        setMessage('')
      },
      (err: unknown) => {
        if (!live) return
        setMessage(
          err instanceof RangeError
            ? err.message
            : 'Could not make a link. Try a .peck backup instead.',
        )
      },
    )
    return () => {
      live = false
    }
  }, [board])

  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
      onClose()
      ui().toast({ message: 'Board link copied.' })
    } catch {
      field.current?.select()
      setMessage('Copy the selected link to share it.')
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title="Share as a link"
      subtitle="Anyone with this link can read a snapshot of all tiers and unranked items. Pictures appear as text labels."
      footer={
        <button
          type="button"
          className={btn.button}
          data-variant="accent"
          onClick={copy}
          disabled={!link}
        >
          <Copy size={18} aria-hidden /> Copy link
        </button>
      }
    >
      <label className={styles.field}>
        <span className="label">Board link</span>
        <input
          ref={field}
          className={styles.input}
          readOnly
          value={link}
          onFocus={(e) => e.currentTarget.select()}
        />
      </label>
      <p className={styles.note} role="status">
        {message}
      </p>
    </Dialog>
  )
}
