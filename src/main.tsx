import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './ui/App'
import app from './ui/App.module.css'
import { LOAD_FAILED, LoadBoundary, ReloadButton } from './ui/primitives/LoadBoundary'
import './styles/index.css'

const root = document.getElementById('root')
if (!root) throw new Error('#root missing')
createRoot(root).render(
  <StrictMode>
    <LoadBoundary
      fallback={() => (
        <div className={app.app}>
          <main className={app.missing}>
            <h1>This page didn't load.</h1>
            <p>{LOAD_FAILED}</p>
            <ReloadButton />
          </main>
        </div>
      )}
    >
      <App />
    </LoadBoundary>
  </StrictMode>,
)

// Agent tools are optional and off the critical path.
void import('./agent/webmcp').then((m) => m.registerAgentTools())
