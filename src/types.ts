export type Exercise = {
  id: string
  muscle: string
  name: string
  /** English name, used in the shareable report. */
  nameEn?: string
  machine?: string
  warmupSets: number
  workSets: number
  reps: number
  restSec: number
  /** Weight increment for the +/- buttons (kg). */
  step: number
  /** free-exercise-db id used for the demo animation. */
  demo?: string
}

export type Program = { exercises: Exercise[] }

export type SetKind = 'warmup' | 'work'

export type SetLog = {
  exerciseId: string
  exerciseName: string
  setIdx: number
  kind: SetKind
  weight: number
  reps: number
  doneAt: number
}

export type ActiveSession = {
  id: string
  startedAt: number
  /** Snapshot of the program at start, so program edits don't affect a running workout. */
  exercises: Exercise[]
  order: string[]
  currentExerciseId: string
  sets: SetLog[]
  restEndsAt?: number
  restTotalSec?: number
  /** Bike warm-up before the first exercise (counts up). */
  warmup?: { startedAt: number; endedAt?: number }
  /** Edited weight/reps for the upcoming set (key = exerciseId:setIdx), kept across app reloads. */
  draft?: { key: string; weight: number; reps: number }
}

export type Session = {
  id: string
  startedAt: number
  endedAt: number
  sets: SetLog[]
  googleSynced: boolean
  warmupSec?: number
}

export type Favorite = {
  uri: string
  name: string
  image?: string
  kind: 'playlist' | 'show'
}

export type ScreenMode = 'on' | 'lock'
export type ChimeId = 'bell' | 'soft' | 'marimba'

export type Settings = {
  screenMode: ScreenMode
  chime: ChimeId
  volume: number // 0..1
  defaultRestSec: number
  googleEnabled: boolean
  /** When the band records the workout itself, don't write a session to Google Health. */
  bandRecords: boolean
  /** Start each workout with a bike warm-up stopwatch. */
  bikeWarmup: boolean
  warmupTargetMin: number
  favorites: Favorite[]
}
