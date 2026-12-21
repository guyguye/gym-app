import type { Exercise, Session } from '../types'
import { fmtKg, topWeight } from './session'

export type ReportLang = 'he' | 'en'

const LB = 2.20462
const num = (n: number) => Math.round(n).toLocaleString('en-US')

/** Plain-text workout summary for sharing. he = Hebrew + kg, en = English + lb. */
export function buildReport(session: Session, exercises: Exercise[], previous: Session[], lang: ReportLang): string {
  const en = lang === 'en'
  const w = (kg: number) => (en ? `${Math.round(kg * LB)}` : fmtKg(kg))
  const unit = en ? 'lb' : 'ק״ג'
  const date = new Date(session.startedAt).toLocaleDateString(en ? 'en-GB' : 'he-IL', { weekday: 'short', day: 'numeric', month: 'numeric' })
  const min = Math.round((session.endedAt - session.startedAt) / 60000)
  const volume = session.sets.filter((s) => s.kind === 'work').reduce((a, s) => a + s.weight * s.reps, 0)
  const workSets = session.sets.filter((s) => s.kind === 'work').length

  const head = [en ? `💪 Strength workout · ${date}` : `💪 אימון כוח · ${date}`]
  const meta = [`⏱ ${min} ${en ? 'min' : 'דק׳'}`]
  if (session.warmupSec) meta.push(`🚴 ${en ? 'warm-up' : 'חימום'} ${Math.round(session.warmupSec / 60)} ${en ? 'min' : 'דק׳'}`)
  meta.push(en ? `${workSets} work ${workSets === 1 ? 'set' : 'sets'}` : `${workSets} סטי עבודה`)
  head.push(meta.join(' · '))
  head.push(`${en ? 'Total volume' : 'נפח כולל'}: ${num(en ? volume * LB : volume)} ${unit}`)

  const ids = [...new Set(session.sets.map((s) => s.exerciseId))]
  const lines = ids.map((id) => {
    const ex = exercises.find((e) => e.id === id)
    const sets = session.sets.filter((s) => s.exerciseId === id)
    const name = en ? (ex?.nameEn || ex?.name || sets[0].exerciseName) : ex?.name || sets[0].exerciseName
    const work = sets.filter((s) => s.kind === 'work')
    const shown = work.length ? work : sets
    const now = topWeight(session.sets, id)!
    const prev = previous.find((p) => p.sets.some((x) => x.exerciseId === id))
    const before = prev ? topWeight(prev.sets, id) : undefined
    const up = before !== undefined && now > before ? ' ▲' : ''
    return `• ${name}: ${shown.map((s) => `${w(s.weight)}×${s.reps}`).join(', ')}${up}`
  })
  return [...head, '', ...lines].join('\n')
}
