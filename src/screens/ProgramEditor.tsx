import { useState, type ReactNode } from 'react'
import { SortableList } from '../components/SortableList'
import { MiniStep, Seg, Sheet } from '../components/ui'
import { fmtClock, fmtKg } from '../lib/session'
import { uid } from '../lib/storage'
import type { Exercise } from '../types'

type Props = {
  program: Exercise[]
  onChange: (p: Exercise[]) => void
  onReset: () => void
  defaultRestSec: number
  hasActive: boolean
  onBack: () => void
}

export function ProgramEditor({ program, onChange, onReset, defaultRestSec, hasActive, onBack }: Props) {
  const [editId, setEditId] = useState<string>()
  const editing = program.find((e) => e.id === editId)

  const update = (e: Exercise) => onChange(program.map((x) => (x.id === e.id ? e : x)))
  const add = () => {
    const e: Exercise = {
      id: uid(),
      muscle: '',
      name: 'תרגיל חדש',
      warmupSets: 1,
      workSets: 2,
      reps: 10,
      restSec: defaultRestSec,
      step: 2.5,
    }
    onChange([...program, e])
    setEditId(e.id)
  }

  return (
    <div className="screen">
      <div className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="חזרה">→</button>
        <h1 className="spacer">עריכת תוכנית</h1>
      </div>
      {hasActive && <div className="banner">יש אימון פתוח. השינויים ייכנסו לתוקף באימון הבא.</div>}
      <p className="note" style={{ margin: 0 }}>הקש על תרגיל כדי לערוך אותו. גרור את ☰ כדי לשנות את הסדר.</p>

      <SortableList
        ids={program.map((e) => e.id)}
        onReorder={(ids) => onChange(ids.map((id) => program.find((e) => e.id === id)!))}
        renderItem={(id) => {
          const e = program.find((x) => x.id === id)!
          return (
            <button className="main" onClick={() => setEditId(id)}>
              <div className="t">{e.name}</div>
              <div className="s">
                {e.muscle}
                {e.machine ? ` · מכשיר ${e.machine}` : ''} · {e.warmupSets ? `${e.warmupSets} חימום + ` : ''}
                {e.workSets}×{e.reps} · מנוחה {fmtClock(e.restSec)}
              </div>
            </button>
          )
        }}
      />

      <button className="btn primary block" onClick={add}>+ הוסף תרגיל</button>
      <button className="btn ghost block" onClick={() => confirm('לשחזר את התוכנית המקורית? השינויים יימחקו.') && onReset()}>
        שחזר תוכנית מקורית
      </button>

      {editing && (
        <Sheet title="עריכת תרגיל" onClose={() => setEditId(undefined)}>
          <ExerciseForm
            ex={editing}
            onChange={update}
            onDelete={() => {
              if (confirm(`למחוק את "${editing.name}"?`)) {
                onChange(program.filter((x) => x.id !== editing.id))
                setEditId(undefined)
              }
            }}
          />
        </Sheet>
      )}
    </div>
  )
}

function ExerciseForm({ ex, onChange, onDelete }: { ex: Exercise; onChange: (e: Exercise) => void; onDelete: () => void }) {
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
      {row('סטי חימום', <MiniStep value={ex.warmupSets} max={5} onChange={(v) => set('warmupSets', v)} />)}
      {row('סטי עבודה', <MiniStep value={ex.workSets} min={1} max={10} onChange={(v) => set('workSets', v)} />)}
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
      <button className="btn danger ghost block" onClick={onDelete}>מחק תרגיל</button>
    </>
  )
}
