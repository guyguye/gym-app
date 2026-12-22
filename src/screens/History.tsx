import { useMemo, useState } from 'react'
import { GoogleSync } from '../components/GoogleSync'
import { ProgressChart } from '../components/ProgressChart'
import { ShareReport } from '../components/ShareReport'
import { Seg, Sheet } from '../components/ui'
import { fmtDate, fmtDuration, fmtKg, relabelExercise, topWeight } from '../lib/session'
import type { Exercise, Session, Settings } from '../types'

type Props = {
  history: Session[]
  /** Saved program (for English exercise names in the report). */
  program: Exercise[]
  settings: Settings
  onUpdate: (s: Session) => void
  onDelete: (id: string) => void
  onBack: () => void
}

type Tab = 'sessions' | 'exercises'

export function History({ history, program, settings, onUpdate, onDelete, onBack }: Props) {
  const [tab, setTab] = useState<Tab>('sessions')
  const [openId, setOpenId] = useState<string>()
  const [exId, setExId] = useState<string>()
  /** Exercise in the open session whose sets are being moved to another exercise. */
  const [moveId, setMoveId] = useState<string>()
  const open = history.find((h) => h.id === openId)
  const showGoogle = settings.googleEnabled && !settings.bandRecords

  const exercises = useMemo(() => {
    // history is newest-first, so the first name seen is the latest one
    const m = new Map<string, { name: string; count: number }>()
    for (const h of history)
      for (const id of new Set(h.sets.map((s) => s.exerciseId))) {
        const e = m.get(id)
        if (e) e.count++
        else m.set(id, { name: h.sets.find((s) => s.exerciseId === id)!.exerciseName, count: 1 })
      }
    return [...m.entries()]
  }, [history])

  const exSessions = exId ? [...history].filter((h) => h.sets.some((s) => s.exerciseId === exId)) : []

  return (
    <div className="screen">
      <div className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="חזרה">→</button>
        <h1 className="spacer">היסטוריה</h1>
      </div>
      <Seg<Tab> value={tab} onChange={setTab} options={[{ id: 'sessions', label: 'אימונים' }, { id: 'exercises', label: 'לפי תרגיל' }]} />

      {history.length === 0 && <p className="muted center">עוד אין אימונים שמורים</p>}

      {tab === 'sessions' &&
        history.map((h) => (
          <button key={h.id} className="list-item" onClick={() => setOpenId(h.id)}>
            <div className="grow">
              <div className="title">{fmtDate(h.startedAt)}</div>
              <div className="sub">
                {fmtDuration(h.endedAt - h.startedAt)} · {h.sets.length} סטים · {new Set(h.sets.map((s) => s.exerciseId)).size} תרגילים
              </div>
            </div>
            {showGoogle && <span className={`badge ${h.googleSynced ? 'ok' : ''}`}>{h.googleSynced ? 'G ✓' : 'G ⚠︎'}</span>}
          </button>
        ))}

      {tab === 'exercises' &&
        exercises.map(([id, e]) => (
          <button key={id} className="list-item" onClick={() => setExId(id)}>
            <div className="grow">
              <div className="title">{e.name}</div>
              <div className="sub">{e.count} אימונים</div>
            </div>
            <span className="muted">‹</span>
          </button>
        ))}

      {open && (
        <Sheet title={fmtDate(open.startedAt)} onClose={() => setOpenId(undefined)}>
          <div className="muted">
            {new Date(open.startedAt).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })} · {fmtDuration(open.endedAt - open.startedAt)}
          </div>
          {[...new Set(open.sets.map((s) => s.exerciseId))].map((id) => {
            const sets = open.sets.filter((s) => s.exerciseId === id)
            return (
              <div key={id} className="card">
                <div className="row">
                  <b className="grow" style={{ flex: 1 }}>{sets[0].exerciseName}</b>
                  <button className="icon-btn" aria-label={`החלף את ${sets[0].exerciseName}`} onClick={() => setMoveId(id)}>⇄</button>
                </div>
                <div className="sets-line" dir="ltr" style={{ textAlign: 'right', marginTop: 6 }}>
                  {sets.map((s) => `${fmtKg(s.weight)}×${s.reps}`).join('   ')}
                </div>
              </div>
            )
          })}
          <div className="section-title">שתף סיכום</div>
          <ShareReport session={open} exercises={program} previous={history.filter((h) => h.startedAt < open.startedAt)} />
          {showGoogle && <GoogleSync session={open} onSynced={onUpdate} />}
          <button
            className="btn danger ghost block"
            onClick={() => {
              if (confirm('למחוק את האימון מההיסטוריה?')) {
                onDelete(open.id)
                setOpenId(undefined)
              }
            }}
          >
            מחק אימון
          </button>
        </Sheet>
      )}

      {open && moveId && (
        <Sheet title="זה היה בעצם…" onClose={() => setMoveId(undefined)}>
          <p className="note" style={{ margin: 0 }}>
            הסטים של "{open.sets.find((s) => s.exerciseId === moveId)?.exerciseName}" יעברו לתרגיל שתבחר. אם הוא כבר באימון, השניים יתחלפו.
          </p>
          {[
            ...program.map((e) => ({ id: e.id, name: e.name })),
            ...[...new Map(open.sets.map((s) => [s.exerciseId, s.exerciseName])).entries()]
              .filter(([id]) => !program.some((e) => e.id === id))
              .map(([id, name]) => ({ id, name })),
          ]
            .filter((e) => e.id !== moveId)
            .map((e) => {
              const inSession = open.sets.some((s) => s.exerciseId === e.id)
              return (
                <button
                  key={e.id}
                  className="list-item"
                  onClick={() => {
                    const from = open.sets.find((s) => s.exerciseId === moveId)!.exerciseName
                    if (!confirm(inSession ? `להחליף בין "${from}" ל-"${e.name}" באימון הזה?` : `להעביר את הסטים של "${from}" ל-"${e.name}"?`)) return
                    onUpdate(relabelExercise(open, moveId, e))
                    setMoveId(undefined)
                  }}
                >
                  <div className="grow"><div className="title">{e.name}</div></div>
                  {inSession && <span className="badge">⇄ החלפה</span>}
                </button>
              )
            })}
        </Sheet>
      )}

      {exId && (
        <Sheet title={exercises.find(([id]) => id === exId)?.[1].name ?? ''} onClose={() => setExId(undefined)}>
          <div className="section-title">משקל עבודה מקסימלי</div>
          <ProgressChart
            points={[...exSessions].reverse().map((h) => ({ date: h.startedAt, value: topWeight(h.sets, exId)! }))}
          />
          {exSessions.map((h) => (
            <div key={h.id} className="card">
              <b>{fmtDate(h.startedAt)}</b>
              <div className="sets-line" dir="ltr" style={{ textAlign: 'right', marginTop: 6 }}>
                {h.sets.filter((s) => s.exerciseId === exId).map((s) => `${fmtKg(s.weight)}×${s.reps}`).join('   ')}
              </div>
            </div>
          ))}
        </Sheet>
      )}
    </div>
  )
}
