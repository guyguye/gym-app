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
