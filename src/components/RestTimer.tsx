import { useEffect, useRef, useState } from 'react'
import { playChime, playTick } from '../lib/chime'
import { cancelPush } from '../lib/push'
import { fmtClock, fmtKg } from '../lib/session'
import type { Settings } from '../types'
import { ExerciseDemo } from './ExerciseDemo'
import { MiniStep } from './ui'

const DIM_AFTER_MS = 30000 // dim this long after the last touch
const BRIGHT_LAST_SEC = 10 // brighten again for the last seconds

export type WeightLine = { text: string; sub?: string; weight: number; step: number; demo?: string; onWeight: (w: number) => void }

type Props = {
  endsAt: number
  totalSec: number
  settings: Settings
  /** Lock-screen / fallback label (unused text is shown via `next`). */
  nextLabel: string
  next?: WeightLine
  prev?: WeightLine
  progressText: string
  onOpenList: () => void
  onAdd: (sec: number) => void
  onDone: () => void
}

export function RestTimer({ endsAt, totalSec, settings, next, prev, progressText, onOpenList, onAdd, onDone }: Props) {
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
  const R = 84
  const C = 2 * Math.PI * R

  return (
    <div
      className={`rest ${dimmed ? 'dimmed' : ''}`}
      onPointerDown={() => setLastTouch(Date.now())}
    >
      <div className="ring small">
        <svg viewBox="0 0 180 180">
          <circle cx="90" cy="90" r={R} fill="none" stroke="#1a1a1a" strokeWidth="8" />
          <circle
            className="prog"
            cx="90"
            cy="90"
            r={R}
            fill="none"
            stroke="var(--accent)"
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - frac)}
            style={{ transition: 'stroke-dashoffset .25s linear, stroke .6s' }}
          />
        </svg>
        <div className="label">מנוחה</div>
        <div className="count">{fmtClock(left)}</div>
      </div>
      {next && (
        <div className="rest-line fade">
          <ExerciseDemo id={next.demo} />
          <div className="txt">
            <small>הבא · {next.sub}</small>
            <b>{next.text}</b>
          </div>
          <MiniStep value={next.weight} step={next.step} fmt={(v) => `${fmtKg(v)} ק״ג`} onChange={next.onWeight} />
        </div>
      )}
      <button className="rest-progress fade" onClick={onOpenList}>{progressText} ▾</button>
      {prev && (
        <div className="rest-line prev fade">
          <div className="txt">
            <small>קודם</small>
            <b>{prev.text}</b>
          </div>
          <MiniStep value={prev.weight} step={prev.step} fmt={(v) => `${fmtKg(v)} ק״ג`} onChange={prev.onWeight} />
        </div>
      )}
      <div className="actions">
        <button className="btn" onClick={() => onAdd(30)}>+30 שנ׳</button>
        <button className="btn primary" onClick={onDone}>דלג ←</button>
      </div>
      {dimmed && <div className="wake-hint">גע במסך להצגה מלאה</div>}
    </div>
  )
}
