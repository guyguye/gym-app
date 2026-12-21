import { get, set } from 'idb-keyval'
import { DEFAULT_PROGRAM, withDemos } from '../data/program'
import type { ActiveSession, Exercise, Session, Settings } from '../types'

const K = {
  program: 'gym.program.v1',
  settings: 'gym.settings.v1',
  active: 'gym.active.v1',
  history: 'gym.history.v1', // IndexedDB key
}

function readJSON<T>(key: string): T | undefined {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : undefined
  } catch {
    return undefined
  }
}

function writeJSON(key: string, value: unknown) {
  if (value === undefined) localStorage.removeItem(key)
  else localStorage.setItem(key, JSON.stringify(value))
}

// ---------- program ----------
export function loadProgram(): Exercise[] {
  const p = readJSON<Exercise[]>(K.program)
  return p ? withDemos(p) : structuredClone(DEFAULT_PROGRAM)
}
export function saveProgram(p: Exercise[]) {
  writeJSON(K.program, p)
}
export function resetProgram(): Exercise[] {
  localStorage.removeItem(K.program)
  return structuredClone(DEFAULT_PROGRAM)
}

// ---------- settings ----------
export const DEFAULT_SETTINGS: Settings = {
  screenMode: 'on',
  chime: 'bell',
  volume: 0.7,
  defaultRestSec: 120,
  googleEnabled: true,
  bandRecords: false,
  bikeWarmup: true,
  warmupTargetMin: 10,
  favorites: [],
}
export function loadSettings(): Settings {
  return { ...DEFAULT_SETTINGS, ...(readJSON<Partial<Settings>>(K.settings) ?? {}) }
}
export function saveSettings(s: Settings) {
  writeJSON(K.settings, s)
}

// ---------- active session ----------
export function loadActive(): ActiveSession | undefined {
  const a = readJSON<ActiveSession>(K.active)
  return a && { ...a, exercises: withDemos(a.exercises) }
}
export function saveActive(a: ActiveSession | undefined) {
  writeJSON(K.active, a)
}

// ---------- history (IndexedDB) ----------
export async function loadHistory(): Promise<Session[]> {
  return ((await get<Session[]>(K.history)) ?? []).sort((a, b) => b.startedAt - a.startedAt)
}
export async function saveHistory(h: Session[]) {
  await set(K.history, h)
}
export async function addSession(s: Session) {
  const h = await loadHistory()
  await saveHistory([s, ...h.filter((x) => x.id !== s.id)])
}
export async function updateSession(s: Session) {
  const h = await loadHistory()
  await saveHistory(h.map((x) => (x.id === s.id ? s : x)))
}
export async function deleteSession(id: string) {
  const h = await loadHistory()
  await saveHistory(h.filter((x) => x.id !== id))
}

// ---------- backup ----------
export type Backup = {
  app: 'gym-app'
  version: 1
  exportedAt: string
  program: Exercise[]
  settings: Settings
  history: Session[]
}
export async function exportBackup(): Promise<Backup> {
  return {
    app: 'gym-app',
    version: 1,
    exportedAt: new Date().toISOString(),
    program: loadProgram(),
    settings: loadSettings(),
    history: await loadHistory(),
  }
}
export async function importBackup(b: Backup) {
  if (b.app !== 'gym-app') throw new Error('קובץ גיבוי לא תקין')
  if (b.program?.length) saveProgram(b.program)
  if (b.settings) saveSettings({ ...DEFAULT_SETTINGS, ...b.settings })
  if (b.history) {
    // merge, keeping imported entries for duplicate ids
    const current = await loadHistory()
    const ids = new Set(b.history.map((s) => s.id))
    await saveHistory([...b.history, ...current.filter((s) => !ids.has(s.id))])
  }
}

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
}
