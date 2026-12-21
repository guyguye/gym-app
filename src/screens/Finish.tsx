import { useState } from 'react'
import { GoogleSync } from '../components/GoogleSync'
import { fmtDuration, fmtKg, topWeight } from '../lib/session'
import { buildReport, type ReportLang } from '../lib/report'
import type { Exercise, Session, Settings } from '../types'

type Props = {
  session: Session
  previous: Session[] // history before this session (newest first)
  /** What changed vs the saved program during this workout (empty = nothing). */
  changes: string[]
  onSaveProgram: () => void
  /** Exercises as performed (for English names in the report). */
  exercises: Exercise[]
  settings: Settings
  onSessionUpdate: (s: Session) => void
  onHome: () => void
}

export function Finish({ session, previous, changes, onSaveProgram, exercises, settings, onSessionUpdate, onHome }: Props) {
  const [orderAnswered, setOrderAnswered] = useState(changes.length === 0)
  const [s, setS] = useState(session)
  const [copied, setCopied] = useState(false)
  const share = async (lang: ReportLang) => {
    const text = buildReport(session, exercises, previous, lang)
    try {
      if (navigator.share) await navigator.share({ text })
      else throw new Error('no share')
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
      await navigator.clipboard?.writeText(text).catch(() => undefined)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2500)
    }
  }

  // Exercises in the order performed
  const exIds = [...new Set(session.sets.map((x) => x.exerciseId))]
  const rows = exIds.map((id) => {
    const name = session.sets.find((x) => x.exerciseId === id)!.exerciseName
    const now = topWeight(session.sets, id)!
    const prevSession = previous.find((p) => p.sets.some((x) => x.exerciseId === id))
    const before = prevSession ? topWeight(prevSession.sets, id) : undefined
    return { id, name, now, before }
  })
  const totalKg = session.sets.reduce((a, x) => a + x.weight * x.reps, 0)

  return (
    <div className="screen">
      <div className="topbar"><h1>🎉 כל הכבוד!</h1></div>

      <div className="stat-row">
        <div className="stat"><b>{fmtDuration(session.endedAt - session.startedAt)}</b><span>משך</span></div>
        <div className="stat"><b>{session.sets.length}</b><span>סטים</span></div>
        <div className="stat"><b>{Math.round(totalKg).toLocaleString('he-IL')}</b><span>ק״ג סה״כ</span></div>
      </div>

      {!orderAnswered && (
        <div className="card stack">
          <b>היו שינויים באימון: {changes.join(', ')}. לעדכן גם את התוכנית הקבועה?</b>
          <div className="row">
            <button className="btn primary" style={{ flex: 1 }} onClick={() => { onSaveProgram(); setOrderAnswered(true) }}>כן, עדכן</button>
            <button className="btn" style={{ flex: 1 }} onClick={() => setOrderAnswered(true)}>לא</button>
          </div>
        </div>
      )}

      {settings.googleEnabled && (
        <div className="card stack">
          {settings.bandRecords ? (
            <div className="note">הצמיד רושם את האימון בעצמו, ולכן לא נשלח אימון ל-Google Health (אפשר לשנות בהגדרות).</div>
          ) : (
            <GoogleSync
              auto
              session={s}
              onSynced={(n) => {
                setS(n)
                onSessionUpdate(n)
              }}
            />
          )}
        </div>
      )}

      <div className="section-title">שתף סיכום</div>
      <div className="card stack">
        <div className="row">
          <button className="btn" style={{ flex: 1 }} onClick={() => void share('he')}>עברית (ק״ג)</button>
          <button className="btn" style={{ flex: 1 }} onClick={() => void share('en')}>English (lb)</button>
        </div>
        {copied && <div className="note" style={{ margin: 0 }}>הועתק ✓</div>}
      </div>

      <div className="section-title">משקל עבודה לעומת הפעם הקודמת</div>
      <div className="card">
        {rows.map((r) => {
          const diff = r.before === undefined ? undefined : r.now - r.before
          return (
            <div key={r.id} className="cmp-row">
              <span>{r.name}</span>
              <span className="row" style={{ gap: 8 }}>
                <b>{fmtKg(r.now)}</b>
                {diff === undefined ? (
                  <span className="muted">חדש</span>
                ) : diff > 0 ? (
                  <span className="up">▲ {fmtKg(diff)}</span>
                ) : diff < 0 ? (
                  <span className="down">▼ {fmtKg(-diff)}</span>
                ) : (
                  <span className="muted">=</span>
                )}
              </span>
            </div>
          )
        })}
      </div>

      <div className="spacer" />
      <button className="btn primary huge" onClick={onHome}>חזרה לבית</button>
    </div>
  )
}
