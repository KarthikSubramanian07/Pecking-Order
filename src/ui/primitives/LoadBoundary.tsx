import { Component, type ReactNode } from 'react'
import { boardActions } from '@/state/boardStore'
import btn from './Button.module.css'

interface LoadBoundaryProps {
  children: ReactNode
  /** `retry` shows the children again. */
  fallback: (retry: () => void) => ReactNode
}

/**
 * Catches parts of the app that fail to load, most often because a tab stayed
 * open across a deploy and asks for files that no longer exist.
 */
export class LoadBoundary extends Component<LoadBoundaryProps, { failed: boolean }> {
  override state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  retry = () => this.setState({ failed: false })

  override render() {
    return this.state.failed ? this.props.fallback(this.retry) : this.props.children
  }
}

const reload = async () => {
  await boardActions().flush()
  location.reload()
}

export const LOAD_FAILED =
  'There may be a newer version, or your connection dropped. Check that you are online, then reload. Your boards are saved on this device.'

export function ReloadButton() {
  return (
    <button
      type="button"
      className={btn.button}
      data-variant="primary"
      onClick={() => void reload()}
    >
      Reload
    </button>
  )
}
