import { useEffect, useRef, useState } from 'react'
import { playChime, playTick } from '../lib/chime'
import { cancelPush } from '../lib/push'
import { fmtClock } from '../lib/session'
import type { Settings } from '../types'

const DIM_AFTER_MS = 6000 // dim this long after the last touch
const BRIGHT_LAST_SEC = 10 // brighten again for the last seconds

type Props = {
  endsAt: number
  totalSec: number
  settings: Settings
  nextLabel: string
  onAdd: (sec: number) => void
  onDone: () => void
}

export function RestTimer({ endsAt, totalSec, settings, nextLabel, onAdd, onDone }: Props) {
  const [now, setNow] = useState(Date.now())
  const [lastTouch, setLastTouch] = useState(Date.now())
  const ticked = useRef<number | undefined>(undefined)
  const chimed = useRef<number | undefined>(undefined)
  const pushCancelled = useRef<number | undefined>(undefined)

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 200)
    return () => window.clearInterval(id)
  }, [])

  const left = (endsAt - now) / 1000

  useEffect(() => {
    if (left <= BRIGHT_LAST_SEC && left > BRIGHT_LAST_SEC - 1.5 && ticked.current !== endsAt) {
      ticked.current = endsAt
      playTick(settings.volume)
    }
    // App is open at the end of the rest → our chime plays; drop the lock-screen push
    if (left <= 1.5 && left > 0 && pushCancelled.current !== endsAt && document.visibilityState === 'visible') {
      pushCancelled.current = endsAt
      void cancelPush()
    }
    if (left <= 0 && chimed.current !== endsAt) {
      chimed.current = endsAt
      // Only chime if we're on time (not when reopening the app long after the rest ended)
      if (left > -3) playChime(settings.chime, settings.volume)
      onDone()
    }
  }, [left, endsAt, settings.chime, settings.volume, onDone])

  const dimmed = now - lastTouch > DIM_AFTER_MS && left > BRIGHT_LAST_SEC
  const frac = Math.max(0, Math.min(1, left / Math.max(1, totalSec)))
  const R = 130
  const C = 2 * Math.PI * R

  return (
    <div
      className={`rest ${dimmed ? 'dimmed' : ''}`}
      onPointerDown={() => setLastTouch(Date.now())}
    >
      <div className="label">מנוחה</div>
      <div className="ring">
        <svg viewBox="0 0 280 280">
          <circle cx="140" cy="140" r={R} fill="none" stroke="#1a1a1a" strokeWidth="10" />
          <circle
            className="prog"
            cx="140"
            cy="140"
            r={R}
            fill="none"
            stroke="var(--accent)"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - frac)}
            style={{ transition: 'stroke-dashoffset .25s linear, stroke .6s' }}
          />
        </svg>
        <div className="count">{fmtClock(left)}</div>
      </div>
      <div className="next">
        הבא: <b>{nextLabel}</b>
      </div>
      <div className="actions">
        <button className="btn" onClick={() => onAdd(30)}>+30 שנ׳</button>
        <button className="btn primary" onClick={onDone}>דלג ←</button>
      </div>
      {dimmed && <div className="wake-hint">גע במסך להצגה מלאה</div>}
    </div>
  )
}
