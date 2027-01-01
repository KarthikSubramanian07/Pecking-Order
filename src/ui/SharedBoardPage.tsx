import { useEffect, useState } from 'react'
import { cloneBoard } from '@/core/board'
import { readableTextOn } from '@/core/palette'
import { type Board, COOP } from '@/core/types'
import { decodeBoardLink } from '@/export/boardLink'
import { boardActions } from '@/state/boardStore'
import { ui } from '@/state/uiStore'
import app from './App.module.css'
import btn from './primitives/Button.module.css'
import { boardPath, Link, navigate } from './router'
import styles from './SharedBoardPage.module.css'

// Keep the snapshot outside the editor and its autosave history until a remix.
export default function SharedBoardPage({ payload }: { payload: string }) {
  const [board, setBoard] = useState<Board | null>(null)
  const [failed, setFailed] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let live = true
    decodeBoardLink(payload).then(
      (snapshot) => {
        if (!live) return
        document.title = `${snapshot.title} · Pecking Order`
        setBoard(snapshot)
      },
      () => live && setFailed(true),
    )
    return () => {
      live = false
    }
  }, [payload])

  if (failed) {
    return (
      <main id="main" className={app.missing} tabIndex={-1}>
        <h1>Could not open this ranking.</h1>
        <p>Check that you copied the entire link, or ask for a .peck backup.</p>
        <Link to="/" className={btn.button} data-variant="primary">
          Back home
        </Link>
      </main>
    )
  }
  if (!board)
    return (
      <p className={app.hatching} role="status">
        Opening ranking…
      </p>
    )

  async function remix() {
    if (!board || saving) return
    setSaving(true)
    try {
      const id = await boardActions().openBoard(cloneBoard(board, board.title))
      navigate(boardPath(id))
    } catch {
      ui().toast({ message: 'Could not save a copy on this device.', tone: 'error' })
      setSaving(false)
    }
  }

  const rows = [...board.tiers]
  if (board.placement[COOP]?.length) rows.push({ id: COOP, label: 'Unranked', color: '' })
  return (
    <main id="main" className={styles.page} tabIndex={-1}>
      <div className={styles.header}>
        <div>
          <p className="label">Shared ranking · Read only</p>
          <h1>{board.title}</h1>
        </div>
        <button
          type="button"
          className={btn.button}
          data-variant="accent"
          onClick={remix}
          disabled={saving}
        >
          {saving ? 'Saving…' : 'Remix this'}
        </button>
      </div>
      {rows.map(({ id, label, color }) => (
        <section className={styles.row} key={id} aria-label={id === COOP ? label : `Tier ${label}`}>
          <h2 style={color ? { background: color, color: readableTextOn(color) } : undefined}>
            {label}
          </h2>
          {board.placement[id]?.length ? (
            <ol>
              {board.placement[id]?.map((key) => (
                <li key={key}>{board.items[key]?.label || 'Untitled'}</li>
              ))}
            </ol>
          ) : (
            <span className={styles.empty}>Empty</span>
          )}
        </section>
      ))}
    </main>
  )
}
