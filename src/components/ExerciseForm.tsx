import { useState, type ReactNode } from 'react'
import { fmtClock, fmtKg } from '../lib/session'
import type { Exercise } from '../types'
import { DemoPicker } from './DemoPicker'
import { ExerciseDemo } from './ExerciseDemo'
import { MiniStep, Seg } from './ui'

type Props = {
  ex: Exercise
  onChange: (e: Exercise) => void
  onDelete?: () => void
  deleteLabel?: string
  /** Sets already logged (during a workout): total sets can't go below this. */
  minSets?: number
}

export function ExerciseForm({ ex, onChange, onDelete, deleteLabel = 'מחק תרגיל', minSets = 0 }: Props) {
  const [picking, setPicking] = useState(false)
  const set = <K extends keyof Exercise>(k: K, v: Exercise[K]) => onChange({ ...ex, [k]: v })
  const row = (label: string, el: ReactNode) => (
    <div className="setting-row">
      <span>{label}</span>
      {el}
    </div>
  )
  return (
    <>
      <div className="field">
        <label>שם התרגיל</label>
        <input type="text" value={ex.name} onChange={(e) => set('name', e.target.value)} />
      </div>
      <div className="field">
        <label>שם באנגלית (לדוח)</label>
        <input type="text" dir="ltr" value={ex.nameEn ?? ''} onChange={(e) => set('nameEn', e.target.value || undefined)} />
      </div>
      <div className="row">
        <div className="field" style={{ flex: 2 }}>
          <label>קבוצת שריר</label>
          <input type="text" value={ex.muscle} onChange={(e) => set('muscle', e.target.value)} />
        </div>
        <div className="field" style={{ flex: 1 }}>
          <label>מס׳ מכשיר</label>
          <input type="text" inputMode="numeric" value={ex.machine ?? ''} onChange={(e) => set('machine', e.target.value || undefined)} />
        </div>
      </div>
      {row('סטי חימום', <MiniStep value={ex.warmupSets} min={Math.max(0, minSets - ex.workSets)} max={5} onChange={(v) => set('warmupSets', v)} />)}
      {row('סטי עבודה', <MiniStep value={ex.workSets} min={Math.max(1, minSets - ex.warmupSets)} max={10} onChange={(v) => set('workSets', v)} />)}
      {row('חזרות', <MiniStep value={ex.reps} min={1} max={50} onChange={(v) => set('reps', v)} />)}
      {row('מנוחה', <MiniStep value={ex.restSec} step={15} min={15} max={600} fmt={fmtClock} onChange={(v) => set('restSec', v)} />)}
      <div className="field">
        <label>קפיצת משקל בכפתורי +/−</label>
        <Seg<string>
          value={String(ex.step)}
          onChange={(v) => set('step', Number(v))}
          options={[1, 2.5, 5, 10].map((n) => ({ id: String(n), label: `${fmtKg(n)} ק״ג` }))}
        />
      </div>
      <div className="field">
        <label>הדגמה</label>
        <div className="row" style={{ alignItems: 'center' }}>
          {ex.demo ? <ExerciseDemo id={ex.demo} /> : <span className="muted">אין</span>}
          <button className="btn small" style={{ flex: 1 }} onClick={() => setPicking(true)}>{ex.demo ? 'החלף הדגמה' : 'בחר הדגמה'}</button>
        </div>
      </div>
      {onDelete && <button className="btn danger ghost block" onClick={onDelete}>{deleteLabel}</button>}
      {picking && (
        <DemoPicker
          initialQuery={ex.demo?.replace(/_/g, ' ')}
          onClose={() => setPicking(false)}
          onPick={(demo) => {
            onChange({ ...ex, demo, nameEn: ex.nameEn || demo?.replace(/_/g, ' ') })
            setPicking(false)
          }}
        />
      )}
    </>
  )
}
