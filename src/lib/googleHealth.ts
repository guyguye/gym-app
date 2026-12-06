import { GOOGLE_CLIENT_ID } from '../config'
import type { Session } from '../types'

// Google Health API (successor of the Fitbit Web API).
// Browser-only: Google Identity Services token client (popup), no backend, no refresh token.
// An access token lasts ~1h, so a gesture ("save to Google") may be needed to get a new one.

const SCOPE = 'https://www.googleapis.com/auth/googlehealth.activity_and_fitness.writeonly'
const ENDPOINT = 'https://health.googleapis.com/v4/users/me/dataTypes/exercise/dataPoints'
const K = { token: 'gym.google.token.v1', consented: 'gym.google.consented' }

type TokenResp = { access_token?: string; expires_in?: number; error?: string; error_description?: string }
type TokenClient = { requestAccessToken: (o?: { prompt?: string }) => void }
type GIS = {
  accounts: {
    oauth2: {
      initTokenClient: (cfg: {
        client_id: string
        scope: string
        callback: (r: TokenResp) => void
        error_callback?: (e: { type: string; message?: string }) => void
      }) => TokenClient
    }
  }
}

let gisLoading: Promise<GIS> | undefined
function loadGis(): Promise<GIS> {
  const w = window as unknown as { google?: GIS }
  if (w.google?.accounts?.oauth2) return Promise.resolve(w.google)
  gisLoading ??= new Promise<GIS>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = () => resolve((window as unknown as { google: GIS }).google)
    s.onerror = () => reject(new Error('Google script failed to load'))
    document.head.appendChild(s)
  })
  return gisLoading
}

/** Preload the GIS script so the later popup opens synchronously within the tap. */
export function preloadGoogle() {
  void loadGis().catch(() => {})
}

function validToken(): string | undefined {
  try {
    const t = JSON.parse(localStorage.getItem(K.token) ?? '') as { access: string; expiresAt: number }
    return Date.now() < t.expiresAt ? t.access : undefined
  } catch {
    return undefined
  }
}

export const hasValidToken = () => !!validToken()
export const hasConsented = () => localStorage.getItem(K.consented) === '1'
export function disconnectGoogle() {
  localStorage.removeItem(K.token)
  localStorage.removeItem(K.consented)
}

/**
 * Must be called from a user gesture (opens Google's popup). When the GIS script is
 * already loaded the popup is opened synchronously inside the tap, which iOS requires.
 */
export function connectGoogle(): Promise<string> {
  const existing = validToken()
  if (existing) return Promise.resolve(existing)
  const w = window as unknown as { google?: GIS }
  if (w.google?.accounts?.oauth2) return requestToken(w.google)
  return loadGis().then(requestToken)
}

function requestToken(gis: GIS): Promise<string> {
  return new Promise((resolve, reject) => {
    const client = gis.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: SCOPE,
      callback: (r) => {
        if (!r.access_token) return reject(new Error(r.error_description ?? r.error ?? 'Google login failed'))
        localStorage.setItem(
          K.token,
          JSON.stringify({ access: r.access_token, expiresAt: Date.now() + ((r.expires_in ?? 3600) - 60) * 1000 }),
        )
        localStorage.setItem(K.consented, '1')
        resolve(r.access_token)
      },
      error_callback: (e) => reject(new Error(e.message ?? e.type)),
    })
    client.requestAccessToken({ prompt: hasConsented() ? '' : 'consent' })
  })
}

const offset = (ts: number) => `${-new Date(ts).getTimezoneOffset() * 60}s`

function notesFor(s: Session) {
  const byEx = new Map<string, { name: string; sets: string[] }>()
  for (const x of s.sets) {
    const e = byEx.get(x.exerciseId) ?? { name: x.exerciseName, sets: [] }
    e.sets.push(`${x.weight}×${x.reps}${x.kind === 'warmup' ? ' (חימום)' : ''}`)
    byEx.set(x.exerciseId, e)
  }
  return [...byEx.values()].map((e) => `${e.name}: ${e.sets.join(', ')}`).join('\n')
}

export type GoogleResult = { ok: true } | { ok: false; error: string; needsLogin?: boolean }

/** Write the workout as an exercise session. Needs a valid token (see connectGoogle). */
export async function writeWorkout(s: Session): Promise<GoogleResult> {
  const token = validToken()
  if (!token) return { ok: false, error: 'נדרשת התחברות לגוגל', needsLogin: true }
  const body = {
    dataSource: { recordingMethod: 'ACTIVELY_MEASURED', platform: 'GOOGLE_WEB_API' },
    exercise: {
      interval: {
        startTime: new Date(s.startedAt).toISOString(),
        startUtcOffset: offset(s.startedAt),
        endTime: new Date(s.endedAt).toISOString(),
        endUtcOffset: offset(s.endedAt),
      },
      exerciseType: 'WEIGHTS',
      displayName: 'אימון כוח',
      activeDuration: `${Math.round((s.endedAt - s.startedAt) / 1000)}s`,
      notes: notesFor(s),
    },
  }
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (res.status === 401) {
      localStorage.removeItem(K.token)
      return { ok: false, error: 'פג תוקף ההתחברות לגוגל', needsLogin: true }
    }
    if (!res.ok) {
      const t = await res.text()
      let msg = t
      try {
        msg = JSON.parse(t)?.error?.message ?? t
      } catch {
        /* not json */
      }
      return { ok: false, error: `Google ${res.status}: ${msg.slice(0, 200)}` }
    }
    return { ok: true }
  } catch (e) {
    return { ok: false, error: `שגיאת רשת: ${(e as Error).message}` }
  }
}
