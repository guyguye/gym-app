import { useCallback, useEffect, useRef, useState } from 'react'
import { RestTimer } from '../components/RestTimer'
import { WarmupTimer } from '../components/WarmupTimer'
import { SortableList } from '../components/SortableList'
import { SpotifyBar } from '../components/SpotifyBar'
import { ExerciseDemo } from '../components/ExerciseDemo'
import { ExerciseForm } from '../components/ExerciseForm'
import { Sheet, Stepper } from '../components/ui'
import { unlockAudio } from '../lib/chime'
import { prefetchDemos } from '../lib/demos'
import { markOverlayClosed } from '../lib/ghost'
import { cancelPush, schedulePush } from '../lib/push'
import { uid } from '../lib/storage'
import {
  allComplete,
  doneCount,
  exById,
  fmtClock,
  fmtDate,
  fmtKg,
  isComplete,
  isWarmingUp,
  kindOf,
  nextIncomplete,
  recentFor,
  remainingSets,
  setLabel,
  suggestWeight,
  totalSets,
} from '../lib/session'
import { useWakeLock } from '../lib/wakeLock'
import type { ActiveSession, Exercise, Session, Settings } from '../types'

type Props = {
  active: ActiveSession
  setActive: (a: ActiveSession) => void
  history: Session[]
  settings: Settings
  onSettings: (s: Settings) => void
  onFinish: () => void
  onDiscard: () => void
  onHome: () => void
}

const IDLE_DIM_MS = 90000

export function Workout({ active, setActive, history, settings, onSettings, onFinish, onDiscard, onHome }: Props) {
  const cur = exById(active, active.currentExerciseId) ?? active.exercises[0]
  const setIdx = Math.min(doneCount(active, cur.id), totalSets(cur) - 1)
  const finishedAll = allComplete(active)
  const resting = !!active.restEndsAt && !finishedAll
  const warming = isWarmingUp(active)

  // ---- draft weight / reps for the current set ----
  const key = `${cur.id}:${setIdx}`
  const d = active.draft?.key === key ? active.draft : { key, weight: suggestWeight(active, cur, setIdx, history), reps: cur.reps }
  const setDraft = (draft: NonNullable<ActiveSession['draft']>) => setActive({ ...active, draft })

  // ---- clock / idle dim ----
  const [now, setNow] = useState(Date.now())
  const [lastTouch, setLastTouch] = useState(Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])
  const idleDim = settings.screenMode === 'on' && !resting && !warming && now - lastTouch > IDLE_DIM_MS
  useWakeLock(settings.screenMode === 'on')

  // ---- undo ----
  const [undo, setUndo] = useState<{ prev: ActiveSession; label: string }>()
  const undoTimer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(undoTimer.current), [])

  const [listOpen, setListOpen] = useState(false)
  const [recentOpen, setRecentOpen] = useState(false)

  const done = () => {
    unlockAudio()
    const prev = active
    const sets = [
      ...active.sets,
      {
        exerciseId: cur.id,
        exerciseName: cur.name,
        setIdx,
        kind: kindOf(cur, setIdx),
        weight: d.weight,
        reps: d.reps,
        doneAt: Date.now(),
      },
    ]
    let next: ActiveSession = { ...active, sets, draft: undefined, restEndsAt: undefined, restTotalSec: undefined }
    if (isComplete(next, cur.id)) next.currentExerciseId = nextIncomplete(next, cur.id) ?? cur.id
    if (!allComplete(next)) {
      next = { ...next, restEndsAt: Date.now() + cur.restSec * 1000, restTotalSec: cur.restSec }
    }
    setActive(next)
    setUndo({ prev, label: `${cur.name}: ${fmtKg(d.weight)} ק״ג × ${d.reps}` })
    window.clearTimeout(undoTimer.current)
    undoTimer.current = window.setTimeout(() => setUndo(undefined), 7000)
  }

  const endRest = useCallback(() => {
    markOverlayClosed()
    setActive({ ...active, restEndsAt: undefined, restTotalSec: undefined })
    setLastTouch(Date.now())
  }, [active, setActive])

  // ---- lock-screen alert: the worker pushes a notification at the rest end ----
  const nextLabel = `${cur.name} · ${setLabel(cur, setIdx)} · ${fmtKg(d.weight)} ק״ג`
  const scheduledFor = useRef<number | undefined>(undefined)
  useEffect(() => {
    const at = resting ? active.restEndsAt : undefined
    if (at === scheduledFor.current) return
    if (at && at > Date.now() + 2000) void schedulePush(at, `הבא: ${nextLabel}`)
    else if (scheduledFor.current) void cancelPush()
    scheduledFor.current = at
    // nextLabel is read at scheduling time only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resting, active.restEndsAt])

  // Next exercise / weight changed during the rest → refresh the pending notification (debounced)
  const pushedLabel = useRef<string>(nextLabel)
  useEffect(() => {
    const at = resting ? active.restEndsAt : undefined
    if (!at || at <= Date.now() + 2000 || nextLabel === pushedLabel.current) {
      if (!resting) pushedLabel.current = nextLabel
      return
    }
    const t = window.setTimeout(() => {
      pushedLabel.current = nextLabel
      void schedulePush(at, `הבא: ${nextLabel}`)
    }, 800)
    return () => window.clearTimeout(t)
  }, [nextLabel, resting, active.restEndsAt])

  useEffect(() => prefetchDemos(active.exercises.map((e) => e.demo)), [active.exercises])

  // ---- edit exercises during the workout (session copy only) ----
  const [editId, setEditId] = useState<string>()
  const editing = editId ? exById(active, editId) : undefined
  const updateEx = (e: Exercise) => setActive({ ...active, exercises: active.exercises.map((x) => (x.id === e.id ? e : x)) })
  const removeEx = (id: string) => {
    const next: ActiveSession = { ...active, exercises: active.exercises.filter((x) => x.id !== id), order: active.order.filter((x) => x !== id) }
    if (next.currentExerciseId === id) next.currentExerciseId = next.order.find((x) => !isComplete(next, x)) ?? next.order[0]
    setActive(next)
    setEditId(undefined)
  }
  const addEx = () => {
    const e: Exercise = { id: uid(), muscle: '', name: 'תרגיל חדש', warmupSets: 1, workSets: 2, reps: 10, restSec: settings.defaultRestSec, step: 2.5 }
    setActive({ ...active, exercises: [...active.exercises, e], order: [...active.order, e.id] })
    setEditId(e.id)
  }

  const jumpTo = (id: string) => {
    setActive({ ...active, currentExerciseId: id })
    setListOpen(false)
  }

  const setNextWeight = (weight: number) => setDraft({ ...d, weight })
  const lastSet = active.sets[active.sets.length - 1]
  const lastEx = lastSet && exById(active, lastSet.exerciseId)
  const setLastWeight = (weight: number) => {
    const sets = active.sets.slice()
    sets[sets.length - 1] = { ...lastSet, weight }
    setActive({ ...active, sets })
    setUndo(undefined)
  }
  const endWarmup = () => {
    markOverlayClosed()
    cancelPush()
    setActive({ ...active, warmup: active.warmup && { ...active.warmup, endedAt: Date.now() } })
    setLastTouch(Date.now())
  }

  const postpone = () => {
    const order = [...active.order.filter((x) => x !== cur.id), cur.id]
    const nextId = order.find((x) => x !== cur.id && !isComplete(active, x)) ?? cur.id
    setActive({ ...active, order, currentExerciseId: nextId })
  }

  const finish = () => {
    const msg = active.sets.length === 0
      ? 'לא נרשם אף סט. למחוק את האימון?'
      : finishedAll
        ? 'לסיים ולשמור את האימון?'
        : 'יש תרגילים שלא הושלמו. לסיים ולשמור בכל זאת?'
    if (!confirm(msg)) return
    if (active.sets.length === 0) onDiscard()
    else onFinish()
  }

  const nextAfterCur = nextIncomplete(active, cur.id)
  const nextEx = nextAfterCur && nextAfterCur !== cur.id ? exById(active, nextAfterCur) : undefined
  const completedCount = active.order.filter((id) => isComplete(active, id)).length
  const recent = recentOpen ? recentFor(history, cur.id) : []

  return (
    <div className="screen with-bar" onPointerDownCapture={() => !idleDim && setLastTouch(Date.now())} style={{ paddingBottom: 'calc(200px + var(--safe-b))' }}>
      <div className="w-top">
        <button className="btn small" onClick={() => setListOpen(true)}>☰ תרגילים</button>
        <div className="clock">
          {fmtClock((now - active.startedAt) / 1000)} · {completedCount}/{active.order.length}
        </div>
        <button className="btn small ghost" onClick={finish}>סיים</button>
      </div>

      {finishedAll ? (
        <div className="card center stack" style={{ padding: 28 }}>
          <div style={{ fontSize: 56 }}>🎉</div>
          <div style={{ fontSize: 26, fontWeight: 800 }}>כל התרגילים הושלמו!</div>
          <div className="muted">{active.sets.length} סטים · {fmtClock((now - active.startedAt) / 1000)}</div>
        </div>
      ) : (
        <>
          <button className="ex-card" onClick={() => setRecentOpen(true)}>
            <ExerciseDemo id={cur.demo} />
            <div className="info">
              <div className="muscle">{cur.muscle}</div>
              <div className="name">{cur.name}</div>
              <div className="hint">הקש להדגמה והיסטוריה</div>
            </div>
            {cur.machine && (
              <div className="machine">
                <small>מכשיר</small>
                <b>{cur.machine}</b>
              </div>
            )}
          </button>

          <div className="set-head">
            <div className={`set-label ${kindOf(cur, setIdx) === 'warmup' ? 'warm' : ''}`}>{setLabel(cur, setIdx)}</div>
            <div className="dots">
              {Array.from({ length: totalSets(cur) }, (_, i) => (
                <div key={i} className={`dot ${i < doneCount(active, cur.id) ? 'done' : i === setIdx ? 'cur' : ''}`} />
              ))}
            </div>
          </div>

          <Stepper value={d.weight} step={cur.step} unit="ק״ג" onChange={(weight) => setDraft({ ...d, weight })} />
          <Stepper small value={d.reps} step={1} unit="חזרות" allowDecimal={false} onChange={(reps) => setDraft({ ...d, reps })} />

          <div className="w-tools">
            <button className="btn" onClick={() => setEditId(cur.id)}>✎ ערוך</button>
            <button className="btn" onClick={postpone} disabled={!nextEx}>⤓ דחה לסוף</button>
          </div>
          {nextEx && <div className="next-up">אחר כך: {nextEx.name}{nextEx.machine ? ` (מכשיר ${nextEx.machine})` : ''}</div>}
        </>
      )}

      <div className="done-dock">
        {finishedAll ? (
          <button className="btn primary huge" onClick={onFinish}>סיים ושמור ✓</button>
        ) : (
          <button className="btn primary huge" onClick={done}>בוצע ✓</button>
        )}
      </div>

      {undo && !idleDim && (
        <div className="undo-toast" style={resting ? { zIndex: 50 } : undefined}>
          <span className="grow" style={{ flex: 1 }}>✓ {undo.label}</span>
          <button
            className="btn small"
            onClick={() => {
              setActive(undo.prev)
              setUndo(undefined)
            }}
          >
            בטל
          </button>
        </div>
      )}

      {resting && (
        <RestTimer
          endsAt={active.restEndsAt!}
          totalSec={active.restTotalSec ?? cur.restSec}
          settings={settings}
          nextLabel={nextLabel}
          next={{
            text: `${cur.name}${cur.machine ? ` (${cur.machine})` : ''}`,
            sub: setLabel(cur, setIdx),
            weight: d.weight,
            step: cur.step,
            demo: cur.demo,
            onWeight: setNextWeight,
          }}
          prev={
            lastSet && lastEx
              ? { text: `${lastSet.exerciseName} · ×${lastSet.reps}`, weight: lastSet.weight, step: lastEx.step, onWeight: setLastWeight }
              : undefined
          }
          progressText={`${completedCount}/${active.order.length} תרגילים · נשארו ${remainingSets(active)} סטים`}
          onOpenList={() => setListOpen(true)}
          onAdd={(s) => setActive({ ...active, restEndsAt: active.restEndsAt! + s * 1000, restTotalSec: (active.restTotalSec ?? cur.restSec) + s })}
          onDone={endRest}
        />
      )}

      {warming && active.warmup && (
        <WarmupTimer
          startedAt={active.warmup.startedAt}
          settings={settings}
          nextLabel={nextLabel}
          bandRecords={settings.bandRecords}
          onTarget={(m) => onSettings({ ...settings, warmupTargetMin: m })}
          onDone={endWarmup}
        />
      )}

      <SpotifyBar settings={settings} onSettings={onSettings} />

      {idleDim && (
        <div
          className="dim-screen"
          // Dismiss on click (not pointerdown) so the tap isn't delivered to the control underneath
          onClick={(e) => {
            e.stopPropagation()
            markOverlayClosed()
            setLastTouch(Date.now())
          }}
        >
          <div className="big">{cur.name}</div>
          <div>{setLabel(cur, setIdx)}</div>
          <div style={{ marginTop: 30, fontSize: 14 }}>גע במסך כדי להמשיך</div>
        </div>
      )}

      {listOpen && (
        <Sheet title={resting ? 'בחר את התרגיל הבא' : 'תרגילים באימון'} onClose={() => setListOpen(false)}>
          <p className="note" style={{ margin: 0 }}>הקש על תרגיל כדי לעבור אליו. גרור את ☰ כדי לשנות את הסדר (רק לאימון הזה).</p>
          <SortableList
            ids={active.order}
            onReorder={(order) => setActive({ ...active, order })}
            rowClass={(id) => (id === cur.id ? 'current' : '')}
            renderItem={(id) => {
              const e = exById(active, id)!
              const n = doneCount(active, id)
              const complete = n >= totalSets(e)
              return (
                <>
                  <button className="main" onClick={() => jumpTo(id)}>
                    <div className="t">{e.name}</div>
                    <div className="s">{e.muscle}{e.machine ? ` · מכשיר ${e.machine}` : ''}{id === cur.id ? (resting ? ' · הבא' : ' · עכשיו') : ''}</div>
                  </button>
                  <span className={`badge ${complete ? 'ok' : ''}`}>{complete ? '✓' : `${n}/${totalSets(e)}`}</span>
                  {!complete && (
                    <button className="icon-btn" aria-label={`ערוך ${e.name}`} onClick={() => setEditId(id)}>✎</button>
                  )}
                </>
              )
            }}
          />
          <button className="btn block" onClick={addEx}>+ הוסף תרגיל לאימון</button>
          <button className="btn ghost block" style={{ marginTop: 12 }} onClick={onHome}>⌂ מסך הבית (האימון נשאר פתוח)</button>
          <button className="btn danger ghost block" onClick={() => confirm('למחוק את האימון בלי לשמור?') && onDiscard()}>
            מחק אימון בלי לשמור
          </button>
        </Sheet>
      )}

      {editing && (
        <Sheet title="עריכת תרגיל (לאימון הזה)" onClose={() => setEditId(undefined)}>
          <ExerciseForm
            ex={editing}
            onChange={updateEx}
            minSets={doneCount(active, editing.id)}
            deleteLabel="הסר מהאימון הזה"
            onDelete={
              doneCount(active, editing.id) === 0 && active.order.length > 1
                ? () => confirm(`להסיר את "${editing.name}" מהאימון הזה?`) && removeEx(editing.id)
                : undefined
            }
          />
          <p className="note" style={{ margin: 0 }}>השינויים חלים על האימון הזה. בסיום תישאל אם לעדכן גם את התוכנית הקבועה.</p>
        </Sheet>
      )}

      {recentOpen && (
        <Sheet title={cur.name} onClose={() => setRecentOpen(false)}>
          {cur.demo && <ExerciseDemo id={cur.demo} size="large" />}
          {recent.length > 0 && <div className="section-title">פעמים קודמות</div>}
          {recent.length === 0 && <p className="muted center">עוד אין היסטוריה לתרגיל הזה</p>}
          {recent.map((r) => (
            <div key={r.date} className="card">
              <div className="row"><b>{fmtDate(r.date)}</b></div>
              <div className="sets-line" dir="ltr" style={{ textAlign: 'right', marginTop: 6 }}>
                {r.sets.map((s) => `${fmtKg(s.weight)}×${s.reps}`).join('   ')}
              </div>
            </div>
          ))}
        </Sheet>
      )}
    </div>
  )
}
