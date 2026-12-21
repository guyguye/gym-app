import { GOOGLE_CLIENT_ID } from '../config'
import type { Session } from '../types'

// Google Health API (successor of the Fitbit Web API).
// Browser-only: Google Identity Services token client (popup), no backend, no refresh token.
// An access token lasts ~1h, so a gesture ("save to Google") may be needed to get a new one.

const SCOPE = 'https://www.googleapis.com/auth/googlehealth.activity_and_fitness.writeonly'
const ENDPOINT = 'https://health.googleapis.com/v4/users/me/dataTypes/exercise/dataPoints'
const READ_SCOPES = ['openid', 'email', 'https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly']
const K = { diagToken: 'gym.google.diagToken.v1', diagConsented: 'gym.google.diagConsented', token: 'gym.google.token.v1', consented: 'gym.google.consented', lastWrite: 'gym.google.lastWrite' }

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

function validToken(key: string = K.token): string | undefined {
  try {
    const t = JSON.parse(localStorage.getItem(key) ?? '') as { access: string; expiresAt: number }
    return Date.now() < t.expiresAt ? t.access : undefined
  } catch {
    return undefined
  }
}

export const hasValidToken = () => !!validToken()
export const hasConsented = () => localStorage.getItem(K.consented) === '1'
export function disconnectGoogle() {
  localStorage.removeItem(K.diagToken)
  localStorage.removeItem(K.diagConsented)
  localStorage.removeItem(K.token)
  localStorage.removeItem(K.consented)
}

/**
 * Must be called from a user gesture (opens Google's popup). When the GIS script is
 * already loaded the popup is opened synchronously inside the tap, which iOS requires.
 */
export function connectGoogle(extraScopes?: string[]): Promise<string> {
  const diag = !!extraScopes?.length
  const existing = validToken(diag ? K.diagToken : K.token)
  if (existing) return Promise.resolve(existing)
  const w = window as unknown as { google?: GIS }
  if (w.google?.accounts?.oauth2) return requestToken(w.google, extraScopes)
  return loadGis().then((g) => requestToken(g, extraScopes))
}

/** Separate token (write + read + identity) used only by the diagnostic, so normal saves never ask for more. */
const connectDiag = () => connectGoogle(READ_SCOPES)

function requestToken(gis: GIS, extraScopes?: string[]): Promise<string> {
  const diag = !!extraScopes?.length
  return new Promise((resolve, reject) => {
    const client = gis.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: [SCOPE, ...(extraScopes ?? [])].join(' '),
      callback: (r) => {
        if (!r.access_token) return reject(new Error(loginError(r.error, r.error_description)))
        localStorage.setItem(
          diag ? K.diagToken : K.token,
          JSON.stringify({ access: r.access_token, expiresAt: Date.now() + ((r.expires_in ?? 3600) - 60) * 1000 }),
        )
        localStorage.setItem(diag ? K.diagConsented : K.consented, '1')
        resolve(r.access_token)
      },
      error_callback: (e) => reject(new Error(loginError(e.type, e.message))),
    })
    const consented = diag ? localStorage.getItem(K.diagConsented) === '1' : hasConsented()
    client.requestAccessToken({ prompt: consented ? '' : 'consent' })
  })
}

const TESTER_HELP =
  'החשבון לא מאושר כבודק בפרויקט Google Cloud. צריך להוסיף אותו ב-Google Cloud Console ← Google Auth Platform ← Audience ← Test users.'

function loginError(code?: string, desc?: string) {
  if (code === 'access_denied') return TESTER_HELP
  if (code === 'popup_closed') return 'חלון ההתחברות נסגר. אם הופיעה בו "שגיאה 403: access_denied": ' + TESTER_HELP
  if (code === 'popup_failed_to_open') return 'חלון ההתחברות לא נפתח. נסה שוב.'
  return desc ?? code ?? 'Google login failed'
}

const offset = (ts: number) => `${-new Date(ts).getTimezoneOffset() * 60}s`

function notesFor(s: Session) {
  const byEx = new Map<string, { name: string; sets: string[] }>()
  for (const x of s.sets) {
    const e = byEx.get(x.exerciseId) ?? { name: x.exerciseName, sets: [] }
    e.sets.push(`${x.weight}×${x.reps}${x.kind === 'warmup' ? ' (חימום)' : ''}`)
    byEx.set(x.exerciseId, e)
  }
  return [...byEx.values()].map((e) => `${e.name}: ${e.sets.join(', ')}`).join('\n').slice(0, 1000)
}

export type GoogleResult = { ok: true } | { ok: false; error: string; needsLogin?: boolean }

function bodyFor(s: Session, metricsSummary: Record<string, number>) {
  return {
    // platform/application are set by the server (output only)
    dataSource: { recordingMethod: 'ACTIVELY_MEASURED' },
    exercise: {
      interval: {
        startTime: new Date(s.startedAt).toISOString(),
        startUtcOffset: offset(s.startedAt),
        endTime: new Date(s.endedAt).toISOString(),
        endUtcOffset: offset(s.endedAt),
      },
      exerciseType: 'WEIGHTS',
      displayName: 'אימון כוח', // ignored by Google for non-OTHER types
      activeDuration: `${Math.round((s.endedAt - s.startedAt) / 1000)}s`,
      // Required field; heart rate / calories are filled in from the band
      metricsSummary,
      notes: notesFor(s),
    },
  }
}

type ApiError = { status: number; reason?: string; message: string }

async function post(token: string, body: unknown): Promise<ApiError | undefined> {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const text = await res.text()
  let json: { error?: { message?: string; status?: string; details?: { reason?: string }[] } } = {}
  try {
    json = JSON.parse(text)
  } catch {
    /* not json */
  }
  if (res.ok && !json.error) {
    // keep the raw answer for the "check what Google stored" diagnostic
    localStorage.setItem(K.lastWrite, JSON.stringify({ at: Date.now(), body: text.slice(0, 1500) }))
    return undefined // Operation (done) or DataPoint
  }
  const e = json.error
  return { status: res.status, reason: e?.details?.find((d) => d.reason)?.reason ?? e?.status, message: e?.message ?? text.slice(0, 200) }
}

/** Write the workout as an exercise session. Needs a valid token (see connectGoogle). */
export async function writeWorkout(s: Session): Promise<GoogleResult> {
  const token = validToken()
  if (!token) return { ok: false, error: 'נדרשת התחברות לגוגל', needsLogin: true }
  try {
    let err = await post(token, bodyFor(s, {}))
    // If an empty summary is rejected, send a rough estimate (~4 kcal/min of strength training)
    if (err?.status === 400 && /metrics/i.test(err.message)) {
      err = await post(token, bodyFor(s, { caloriesKcal: Math.round(((s.endedAt - s.startedAt) / 60000) * 4) }))
    }
    if (!err) return { ok: true }
    if (err.status === 401) {
      localStorage.removeItem(K.token)
      return { ok: false, error: 'פג תוקף ההתחברות לגוגל. לחץ שוב לשמירה.', needsLogin: true }
    }
    if (err.status === 403 && /SCOPE/i.test(`${err.reason} ${err.message}`)) {
      disconnectGoogle() // next tap shows the consent screen again
      return { ok: false, error: 'לא אושרה הרשאת הפעילות. לחץ שוב ובחלון של גוגל סמן את ההרשאה לפעילות וכושר.', needsLogin: true }
    }
    if (/ACCOUNT_NOT_LINKED/.test(`${err.reason} ${err.message}`)) {
      return { ok: false, error: 'חשבון הגוגל לא מקושר לחשבון Fitbit. צריך לקשר אותו באפליקציית Fitbit / Google Health.' }
    }
    return { ok: false, error: `Google ${err.status}${err.reason ? ` ${err.reason}` : ''}: ${err.message}` }
  } catch (e) {
    return { ok: false, error: `שגיאת רשת: ${(e as Error).message}` }
  }
}

export type StoredWorkout = { name: string; start: string; end: string; type: string; displayName?: string; app?: string }

export function lastWriteResponse(): { at: number; body: string } | undefined {
  try {
    return JSON.parse(localStorage.getItem(K.lastWrite) ?? '')
  } catch {
    return undefined
  }
}

type ListResp = {
  dataPoints?: {
    name: string
    dataSource?: { platform?: string; application?: Record<string, string> }
    exercise?: { interval?: { startTime?: string; endTime?: string; civilStartTime?: unknown }; exerciseType?: string; displayName?: string }
  }[]
  error?: { message?: string; status?: string }
}

/**
 * List the exercises this app wrote (newest first). A write-only scope may read back
 * only its own data, so the request is limited to self-sources.
 */
export async function listMyWorkouts(): Promise<{ ok: true; items: StoredWorkout[] } | { ok: false; error: string }> {
  const token = validToken()
  if (!token) return { ok: false, error: 'נדרשת התחברות לגוגל' }
  try {
    const url = `${ENDPOINT}?pageSize=25&dataSourceFamily=${encodeURIComponent('users/me/dataSourceFamilies/self-sources')}`
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } })
    const text = await res.text()
    let json: ListResp = {}
    try {
      json = JSON.parse(text)
    } catch {
      /* not json */
    }
    if (!res.ok || json.error) {
      if (res.status === 401) localStorage.removeItem(K.token)
      return { ok: false, error: `Google ${res.status}${json.error?.status ? ` ${json.error.status}` : ''}: ${json.error?.message ?? text.slice(0, 200)}` }
    }
    return {
      ok: true,
      items: (json.dataPoints ?? []).map((d) => ({
        name: d.name,
        start: d.exercise?.interval?.startTime ?? '?',
        end: d.exercise?.interval?.endTime ?? '?',
        type: d.exercise?.exerciseType ?? '?',
        displayName: d.exercise?.displayName,
        app: d.dataSource?.platform,
      })),
    }
  } catch (e) {
    return { ok: false, error: `שגיאת רשת: ${(e as Error).message}` }
  }
}

export type ReconciledItem = { name: string; start: string; end: string; type: string; source: 'app' | 'band' | 'other'; platform?: string; app?: string }

const READ_ERR = (res: Response, json: { error?: { message?: string; status?: string } }, text: string) =>
  `Google ${res.status}${json.error?.status ? ` ${json.error.status}` : ''}: ${json.error?.message ?? text.slice(0, 200)}`

/** Which Google account the token belongs to (openid email). */
export async function whoAmI(): Promise<{ ok: true; email: string } | { ok: false; error: string }> {
  const token = validToken(K.diagToken)
  if (!token) return { ok: false, error: 'נדרשת התחברות לגוגל' }
  try {
    const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: `Bearer ${token}` } })
    const j = (await res.json()) as { email?: string; error?: { message?: string } }
    if (!res.ok || !j.email) return { ok: false, error: `userinfo ${res.status}: ${j.error?.message ?? 'no email'}` }
    return { ok: true, email: j.email }
  } catch (e) {
    return { ok: false, error: `שגיאת רשת: ${(e as Error).message}` }
  }
}

/** The unified "what the user sees in the Google app" stream (all sources). */
export async function listReconciled(): Promise<{ ok: true; items: ReconciledItem[] } | { ok: false; error: string }> {
  const token = validToken(K.diagToken)
  if (!token) return { ok: false, error: 'נדרשת התחברות לגוגל' }
  try {
    const res = await fetch(`${ENDPOINT}:reconcile?pageSize=25`, { headers: { Authorization: `Bearer ${token}` } })
    const text = await res.text()
    let json: ListResp = {}
    try {
      json = JSON.parse(text)
    } catch {
      /* not json */
    }
    if (!res.ok || json.error) {
      if (res.status === 401) localStorage.removeItem(K.diagToken)
      return { ok: false, error: READ_ERR(res, json, text) }
    }
    return {
      ok: true,
      items: (json.dataPoints ?? []).map((d) => {
        const platform = d.dataSource?.platform
        const app = d.dataSource?.application ? Object.values(d.dataSource.application).join(' ') : undefined
        const mine = /gym-app|guyguye|\bapp\b/i.test(`${app ?? ''}`) || (!!app && !/fitbit|google/i.test(app))
        return {
          name: d.name,
          start: d.exercise?.interval?.startTime ?? '?',
          end: d.exercise?.interval?.endTime ?? '?',
          type: d.exercise?.exerciseType ?? '?',
          source: mine ? 'app' : /FITBIT|WEARABLE|DEVICE/i.test(`${platform}`) ? 'band' : 'other',
          platform,
          app,
        }
      }),
    }
  } catch (e) {
    return { ok: false, error: `שגיאת רשת: ${(e as Error).message}` }
  }
}

export { connectDiag }

/** Diagnostic: a 10-minute test workout at 04:00 today, a time with no band activity. */
export function writeTestWorkout(): Promise<GoogleResult> {
  const d = new Date()
  d.setHours(4, 0, 0, 0)
  const startedAt = d.getTime()
  return writeWorkout({ id: 'test', startedAt, endedAt: startedAt + 10 * 60_000, sets: [], googleSynced: false })
}
