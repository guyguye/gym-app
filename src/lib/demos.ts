// Exercise demos from free-exercise-db (https://github.com/yuhonas/free-exercise-db, public domain).
// Each exercise has a start and an end photo; alternating them makes a simple animation.
const BASE = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main'

export const demoImages = (id: string) => [`${BASE}/exercises/${id}/0.jpg`, `${BASE}/exercises/${id}/1.jpg`]

/** Warm the cache so demos work in the gym without signal. */
export function prefetchDemos(ids: (string | undefined)[]) {
  for (const id of ids) if (id) for (const src of demoImages(id)) new Image().src = src
}

export type DemoEntry = { id: string; name: string; equipment?: string; primaryMuscles?: string[] }
let index: Promise<DemoEntry[]> | undefined
export function loadDemoIndex(): Promise<DemoEntry[]> {
  index ??= fetch(`${BASE}/dist/exercises.json`)
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return r.json() as Promise<DemoEntry[]>
    })
    .then((list) => list.map(({ id, name, equipment, primaryMuscles }) => ({ id, name, equipment, primaryMuscles })))
    .catch((e: unknown) => {
      index = undefined
      throw e
    })
  return index
}
