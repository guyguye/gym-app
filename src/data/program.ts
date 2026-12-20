import type { Exercise } from '../types'

const base = { warmupSets: 1, workSets: 2, reps: 10, restSec: 120, step: 2.5 }

export const DEFAULT_PROGRAM: Exercise[] = [
  { id: 'leg-press', muscle: 'רגליים', name: 'לחיצת רגליים', machine: '36', ...base },
  { id: 'leg-curl', muscle: 'רגליים', name: 'כפיפת ברכיים', machine: '34', ...base },
  { id: 'calf-raise', muscle: 'רגליים', name: 'הרמות עקב', machine: '36', ...base },
  { id: 'shoulder-press', muscle: 'כתפיים', name: 'לחיצת כתפיים', machine: '1', ...base },
  { id: 'chest-press', muscle: 'חזה', name: 'לחיצת חזה במכונה', machine: '4', ...base },
  { id: 'lat-pulldown', muscle: 'גב', name: 'משיכת מוט לחזה (פולי עליון)', ...base },
  { id: 'seated-row', muscle: 'גב', name: 'חתירה בישיבה', ...base },
  { id: 'triceps-pushdown', muscle: 'יד אחורית', name: 'פשיטת מרפק בקרוס כבל', ...base },
  { id: 'biceps-curl', muscle: 'יד קדמית', name: 'כפיפת מרפק בפולי תחתון', ...base },
]

/** Demo images (free-exercise-db ids, public domain) for the built-in exercises. */
export const DEFAULT_DEMOS: Record<string, string> = {
  'leg-press': 'Leg_Press',
  'leg-curl': 'Seated_Leg_Curl',
  'calf-raise': 'Calf_Press_On_The_Leg_Press_Machine',
  'shoulder-press': 'Leverage_Shoulder_Press',
  'chest-press': 'Leverage_Chest_Press',
  'lat-pulldown': 'Wide-Grip_Lat_Pulldown',
  'seated-row': 'Seated_Cable_Rows',
  'triceps-pushdown': 'Triceps_Pushdown',
  'biceps-curl': 'Standing_Biceps_Cable_Curl',
}
for (const e of DEFAULT_PROGRAM) e.demo = DEFAULT_DEMOS[e.id]

/** Fill in demo ids for programs saved before demos existed. */
export const withDemos = (list: Exercise[]): Exercise[] =>
  list.map((e) => (e.demo === undefined && DEFAULT_DEMOS[e.id] ? { ...e, demo: DEFAULT_DEMOS[e.id] } : e))
