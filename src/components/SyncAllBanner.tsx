import { useState } from 'react'
import { connectGoogle, writeWorkout } from '../lib/googleHealth'
import type { Session } from '../types'

/** One tap: log in to Google (popup opens inside the tap) and save every unsynced workout. */
export function SyncAllBanner({ unsynced, onSynced }: { unsynced: Session[]; onSynced: (s: Session) => Promise<void> }) {
  const [state, setState] = useState<{ kind: 'idle' | 'saving' | 'done' | 'error'; text?: string }>({ kind: 'idle' })
  if (!unsynced.length && state.kind !== 'done') return null

  const run = () => {
    setState({ kind: 'saving', text: 'מתחבר לגוגל…' })
    connectGoogle().then(
      async () => {
        let ok = 0
        for (const s of [...unsynced].reverse()) {
          setState({ kind: 'saving', text: `שומר ${ok + 1}/${unsynced.length}…` })
          const r = await writeWorkout(s)
          if (!r.ok) return setState({ kind: 'error', text: ok ? `נשמרו ${ok}. ${r.error}` : r.error })
          await onSynced({ ...s, googleSynced: true })
          ok++
        }
        setState({ kind: 'done', text: `✓ ${ok === 1 ? 'האימון נשמר' : `${ok} אימונים נשמרו`} ב-Google Health` })
      },
      (e: Error) => setState({ kind: 'error', text: e.message }),
    )
  }

  if (state.kind === 'done') return <div className="banner ok-banner">{state.text}</div>
  return (
    <button className="banner" onClick={run} disabled={state.kind === 'saving'} style={{ flexDirection: 'column', alignItems: 'stretch' }}>
      <span className="row" style={{ gap: 10 }}>
        <span>⚠︎</span>
        <span style={{ flex: 1, textAlign: 'start' }}>
          {state.kind === 'saving'
            ? state.text
            : `${unsynced.length === 1 ? 'אימון אחד לא נשמר' : `${unsynced.length} אימונים לא נשמרו`} ב-Google Health. ${state.kind === 'error' ? 'הקש לנסות שוב' : 'הקש לשמירה'}`}
        </span>
      </span>
      {state.kind === 'error' && <span className="err" style={{ textAlign: 'start' }}>{state.text}</span>}
    </button>
  )
}
