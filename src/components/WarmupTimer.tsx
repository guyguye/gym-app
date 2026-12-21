import { useEffect, useRef, useState } from 'react'
import { playChime } from '../lib/chime'
import { cancelPush, schedulePush } from '../lib/push'
import { fmtClock } from '../lib/session'
import type { Settings } from '../types'
import { MiniStep } from './ui'

const DIM_AFTER_MS = 20000

type Props = {
  startedAt: number
  settings: Settings
  nextLabel: string
  bandRecords: boolean
  onTarget: (min: number) => void
  onDone: () => void
}

/** Count-up bike warm-up. Chimes (and pushes, if locked) once when the target is reached, then keeps counting. */
export function WarmupTimer({ startedAt, settings, nextLabel, bandRecords, onTarget, onDone }: Props) {
  const [now, setNow] = useState(Date.now())
  const [lastTouch, setLastTouch] = useState(Date.now())
  const chimed = useRef(false)
  const pushCancelled = useRef(false)
  const labelRef = useRef(nextLabel)
  labelRef.current = nextLabel

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 200)
    return () => window.clearInterval(id)
  }, [])

  const targetSec = settings.warmupTargetMin * 60
  const elapsed = (now - startedAt) / 1000
  const reached = elapsed >= targetSec

  // Lock-screen alert at the target; re-armed whenever the target changes
  useEffect(() => {
    chimed.current = false
    pushCancelled.current = false
    const at = startedAt + settings.warmupTargetMin * 60000
    if (at > Date.now() + 2000) void schedulePush(at, `הבא: ${labelRef.current}`, 'החימום הושלם 💪')
    else void cancelPush()
  }, [startedAt, settings.warmupTargetMin])
  useEffect(() => () => void cancelPush(), [])

  useEffect(() => {
    const left = targetSec - elapsed
    if (left <= 1.5 && left > 0 && !pushCancelled.current && document.visibilityState === 'visible') {
      pushCancelled.current = true
      void cancelPush()
    }
    if (left <= 0 && !chimed.current) {
      chimed.current = true
      if (left > -3) playChime(settings.chime, settings.volume)
    }
  }, [elapsed, targetSec, settings.chime, settings.volume])

  const dimmed = now - lastTouch > DIM_AFTER_MS && !reached
  const frac = Math.max(0, Math.min(1, elapsed / Math.max(1, targetSec)))
  const R = 130
  const C = 2 * Math.PI * R

  return (
    <div className={`rest warmup ${dimmed ? 'dimmed' : ''}`} onPointerDown={() => setLastTouch(Date.now())}>
      <div className="label">חימום · אופניים 🚴</div>
      <div className="ring">
        <svg viewBox="0 0 280 280">
          <circle cx="140" cy="140" r={R} fill="none" stroke="#1a1a1a" strokeWidth="10" />
          <circle
            className="prog"
            cx="140"
            cy="140"
            r={R}
            fill="none"
            stroke={reached ? 'var(--ok)' : 'var(--accent)'}
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - frac)}
            style={{ transition: 'stroke-dashoffset .25s linear, stroke .6s' }}
          />
        </svg>
        <div className="count" style={reached ? { color: 'var(--ok)' } : undefined}>{fmtClock(elapsed)}</div>
      </div>
      <div className="rest-row">
        <span className="muted">יעד</span>
        <MiniStep value={settings.warmupTargetMin} min={1} max={60} fmt={(v) => `${v} דק׳`} onChange={onTarget} />
      </div>
      {bandRecords && <div className="band-tip">⌚ הפעל "Weights" בצמיד</div>}
      <div className="next">
        אחר כך: <b>{nextLabel}</b>
      </div>
      <div className="actions">
        <button className="btn primary" onClick={onDone}>סיימתי חימום ←</button>
      </div>
      {dimmed && <div className="wake-hint">גע במסך להצגה מלאה</div>}
    </div>
  )
}
