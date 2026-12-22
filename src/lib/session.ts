import type { ActiveSession, Exercise, Session, SetKind, SetLog } from '../types'
import { uid } from './storage'

export const totalSets = (e: Exercise) => e.warmupSets + e.workSets

export const kindOf = (e: Exercise, setIdx: number): SetKind =>
  setIdx < e.warmupSets ? 'warmup' : 'work'

export function startSession(program: Exercise[], withWarmup = false): ActiveSession {
  const exercises = structuredClone(program)
  return {
    id: uid(),
    startedAt: Date.now(),
    exercises,
    order: exercises.map((e) => e.id),
    currentExerciseId: exercises[0]?.id ?? '',
    sets: [],
    warmup: withWarmup ? { startedAt: Date.now() } : undefined,
  }
}

export const isWarmingUp = (a: ActiveSession) => !!a.warmup && !a.warmup.endedAt

export const remainingSets = (a: ActiveSession) =>
  a.order.reduce((n, id) => {
    const e = exById(a, id)
    return e ? n + Math.max(0, totalSets(e) - doneCount(a, id)) : n
  }, 0)

export const exById = (a: ActiveSession, id: string) => a.exercises.find((e) => e.id === id)

export const doneCount = (a: ActiveSession, id: string) =>
  a.sets.filter((s) => s.exerciseId === id).length

export const isComplete = (a: ActiveSession, id: string) => {
  const e = exById(a, id)
  return !!e && doneCount(a, id) >= totalSets(e)
}

export const allComplete = (a: ActiveSession) => a.order.every((id) => isComplete(a, id))

/** Next incomplete exercise after `fromId` in order (wrapping around), or undefined. */
export function nextIncomplete(a: ActiveSession, fromId: string): string | undefined {
  const i = a.order.indexOf(fromId)
  const n = a.order.length
  for (let k = 1; k <= n; k++) {
    const id = a.order[(i + k) % n]
    if (!isComplete(a, id)) return id
  }
  return undefined
}

/** Label for set `setIdx` of exercise: "חימום" / "סט 1 מתוך 2" */
export function setLabel(e: Exercise, setIdx: number) {
  if (setIdx < e.warmupSets)
    return e.warmupSets > 1 ? `חימום ${setIdx + 1}/${e.warmupSets}` : 'סט חימום'
  return `סט ${setIdx - e.warmupSets + 1} מתוך ${e.workSets}`
}

/**
 * Suggested weight for a set: the same set (index) of this exercise last time,
 * otherwise the previous same-kind set in this session, otherwise history.
 */
export function suggestWeight(
  a: ActiveSession,
  e: Exercise,
  setIdx: number,
  history: Session[],
): number {
  const kind = kindOf(e, setIdx)
  const last = history.find((h) => h.sets.some((s) => s.exerciseId === e.id))
  const exact = last?.sets.find((s) => s.exerciseId === e.id && s.setIdx === setIdx && s.kind === kind)
  if (exact) return exact.weight
  const inSession = a.sets.filter((s) => s.exerciseId === e.id)
  const sameKind = inSession.filter((s) => s.kind === kind)
  if (sameKind.length) return sameKind[sameKind.length - 1].weight
  for (const h of history) {
    const k = h.sets.filter((s) => s.exerciseId === e.id && s.kind === kind)
    if (k.length) return k[k.length - 1].weight
  }
  // warm-up falls through to nothing; work sets may start from the warm-up weight
  if (inSession.length) return inSession[inSession.length - 1].weight
  return 0
}

/** Last N appearances of an exercise in history: work-set weights/reps per session. */
export function recentFor(history: Session[], exerciseId: string, n = 3) {
  const out: { date: number; sets: SetLog[] }[] = []
  for (const h of history) {
    const s = h.sets.filter((x) => x.exerciseId === exerciseId)
    if (s.length) out.push({ date: h.startedAt, sets: s })
    if (out.length >= n) break
  }
  return out
}

/** Top work-set weight of an exercise in a session (falls back to any set). */
export function topWeight(sets: SetLog[], exerciseId: string): number | undefined {
  const s = sets.filter((x) => x.exerciseId === exerciseId)
  if (!s.length) return undefined
  const work = s.filter((x) => x.kind === 'work')
  return Math.max(...(work.length ? work : s).map((x) => x.weight))
}

/**
 * Move the sets of `fromId` in a saved session to exercise `to`.
 * If `to` already has sets there, the two exercises swap their sets.
 */
export function relabelExercise(s: Session, fromId: string, to: { id: string; name: string }): Session {
  const fromName = s.sets.find((x) => x.exerciseId === fromId)?.exerciseName ?? ''
  const sets = s.sets.map((x) =>
    x.exerciseId === fromId
      ? { ...x, exerciseId: to.id, exerciseName: to.name }
      : x.exerciseId === to.id
        ? { ...x, exerciseId: fromId, exerciseName: fromName }
        : x,
  )
  return { ...s, sets }
}

export const fmtKg = (w: number) => (Number.isInteger(w) ? `${w}` : w.toFixed(1))

export function fmtDuration(ms: number) {
  const m = Math.round(ms / 60000)
  if (m < 60) return `${m} דק׳`
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} שע׳`
}

export function fmtClock(sec: number) {
  const s = Math.max(0, Math.ceil(sec))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function fmtDate(ts: number) {
  return new Date(ts).toLocaleDateString('he-IL', {
    weekday: 'short',
    day: 'numeric',
    month: 'numeric',
    year: '2-digit',
  })
}
