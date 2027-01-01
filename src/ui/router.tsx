/**
 * Local boards live at /b/<id>. A shared ranking lives in a fragment
 * on the home path so its contents stay in the browser.
 * Cloudflare Pages rewrites /b/* to index.html (see public/_redirects).
 */
import { type AnchorHTMLAttributes, type MouseEvent, useSyncExternalStore } from 'react'

export type Route =
  { name: 'home' } | { name: 'board'; id: string } | { name: 'shared'; payload: string }

const SHARE_HASH = '#share='
export const sharePath = (payload: string): string => `/${SHARE_HASH}${payload}`

const BOARD_RE = /^\/b\/([\w-]{1,64})\/?$/

export function parseRoute(pathname: string, hash = ''): Route {
  if (pathname === '/' && hash.startsWith(SHARE_HASH)) {
    return { name: 'shared', payload: hash.slice(SHARE_HASH.length) }
  }
  const m = BOARD_RE.exec(pathname)
  return m?.[1] ? { name: 'board', id: m[1] } : { name: 'home' }
}

export const boardPath = (id: string): string => `/b/${encodeURIComponent(id)}`

const listeners = new Set<() => void>()
const notify = () => {
  for (const l of listeners) l()
}

function subscribe(cb: () => void) {
  listeners.add(cb)
  window.addEventListener('popstate', cb)
  window.addEventListener('hashchange', cb)
  return () => {
    listeners.delete(cb)
    window.removeEventListener('popstate', cb)
    window.removeEventListener('hashchange', cb)
  }
}

let cachedPath = ''
let cachedRoute: Route = { name: 'home' }
function snapshot(): Route {
  // Return a stable object per path so React doesn't re-render needlessly.
  const path = location.pathname + location.hash
  if (path !== cachedPath) {
    cachedPath = path
    cachedRoute = parseRoute(location.pathname, location.hash)
  }
  return cachedRoute
}

export function useRoute(): Route {
  return useSyncExternalStore(subscribe, snapshot, () => cachedRoute)
}

export function navigate(path: string, opts: { replace?: boolean } = {}): void {
  if (path === location.pathname + location.hash) return
  if (opts.replace) history.replaceState(null, '', path)
  else history.pushState(null, '', path)
  window.scrollTo({ top: 0 })
  notify()
}

/** An <a> that navigates client-side but still opens new tabs normally. */
export function Link({
  to,
  onClick,
  ...rest
}: AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }) {
  const handle = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e)
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
      return
    e.preventDefault()
    navigate(to)
  }
  return <a href={to} onClick={handle} {...rest} />
}
