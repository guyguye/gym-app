import { useEffect, useMemo, useState } from 'react'
import { demoImages, loadDemoIndex, type DemoEntry } from '../lib/demos'
import { Sheet } from './ui'

/** Search free-exercise-db (English names) and pick a demo. */
export function DemoPicker({ initialQuery, onPick, onClose }: { initialQuery?: string; onPick: (id: string | undefined) => void; onClose: () => void }) {
  const [list, setList] = useState<DemoEntry[]>()
  const [err, setErr] = useState<string>()
  const [q, setQ] = useState(initialQuery ?? '')
  useEffect(() => {
    loadDemoIndex().then(setList, (e: Error) => setErr(e.message))
  }, [])
  const results = useMemo(() => {
    if (!list) return []
    const words = q.toLowerCase().split(/\s+/).filter(Boolean)
    if (!words.length) return []
    return list.filter((e) => words.every((w) => e.name.toLowerCase().includes(w))).slice(0, 40)
  }, [list, q])
  return (
    <Sheet title="בחירת הדגמה" onClose={onClose}>
      <div className="field">
        <label>חיפוש באנגלית (למשל: leg press, curl, row)</label>
        <input type="search" dir="ltr" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      </div>
      {err && <div className="err">טעינת רשימת התרגילים נכשלה: {err}</div>}
      {!list && !err && <p className="muted center">טוען…</p>}
      {list && q && results.length === 0 && <p className="muted center">לא נמצא</p>}
      <div className="stack">
        {results.map((e) => (
          <button key={e.id} className="list-item demo-pick" onClick={() => onPick(e.id)}>
            <img src={demoImages(e.id)[1]} alt="" loading="lazy" />
            <div className="grow" dir="ltr" style={{ textAlign: 'left' }}>
              <div className="t">{e.name}</div>
              <div className="s muted">{[e.equipment, ...(e.primaryMuscles ?? [])].filter(Boolean).join(' · ')}</div>
            </div>
          </button>
        ))}
      </div>
      <button className="btn ghost block" onClick={() => onPick(undefined)}>בלי הדגמה</button>
    </Sheet>
  )
}
