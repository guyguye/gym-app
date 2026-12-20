import { useEffect, useState } from 'react'
import { demoImages } from '../lib/demos'

/** Two-frame animation (start ↔ end position) with a crossfade. */
export function ExerciseDemo({ id, size = 'small' }: { id?: string; size?: 'small' | 'large' }) {
  const [frame, setFrame] = useState(0)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    setFailed(false)
    const t = window.setInterval(() => setFrame((f) => 1 - f), 1100)
    return () => window.clearInterval(t)
  }, [id])
  if (!id || failed) return size === 'large' && id ? <p className="muted center">ההדגמה לא נטענה (אין חיבור?)</p> : null
  const [a, b] = demoImages(id)
  return (
    <div className={`demo ${size}`} aria-label="הדגמת התרגיל">
      <img src={a} alt="" style={{ opacity: frame === 0 ? 1 : 0 }} onError={() => setFailed(true)} draggable={false} />
      <img src={b} alt="" style={{ opacity: frame === 1 ? 1 : 0 }} draggable={false} />
    </div>
  )
}
