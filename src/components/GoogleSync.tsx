import { useEffect, useRef, useState } from 'react'
import { connectGoogle, hasValidToken, writeWorkout } from '../lib/googleHealth'
import type { Session } from '../types'

/** "Save to Google Health" button with status; auto-saves when a valid token exists. */
export function GoogleSync({ session, onSynced, auto }: { session: Session; onSynced: (s: Session) => void; auto?: boolean }) {
  const [state, setState] = useState<'idle' | 'saving' | 'ok' | 'error'>(session.googleSynced ? 'ok' : 'idle')
  const [err, setErr] = useState<string>()
  const tried = useRef(false)

  const write = async () => {
    setState('saving')
    const r = await writeWorkout(session)
    if (r.ok) {
      setState('ok')
      onSynced({ ...session, googleSynced: true })
    } else {
      setState('error')
      setErr(r.error)
    }
  }

  useEffect(() => {
    if (auto && !tried.current && !session.googleSynced && hasValidToken()) {
      tried.current = true
      void write()
    }
  }, [])

  const click = () => {
    setErr(undefined)
    // connectGoogle opens the popup synchronously inside this tap when possible
    connectGoogle().then(write, (e: Error) => {
      setState('error')
      setErr(`התחברות לגוגל נכשלה: ${e.message}`)
    })
  }

  if (state === 'ok') return <div className="okmsg">✓ נשמר ב-Google Health</div>
  return (
    <div className="stack">
      <button className="btn block" style={{ background: '#fff', color: '#111' }} onClick={click} disabled={state === 'saving'}>
        {state === 'saving' ? 'שומר…' : 'שמור ב-Google Health'}
      </button>
      {err && <div className="err">{err}</div>}
    </div>
  )
}
