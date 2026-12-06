import { SPOTIFY_CLIENT_ID, appRootUrl } from '../config'

// Authorization Code + PKCE, fully client-side. Playback happens in the Spotify app
// (Spotify Connect); this module only controls it. Requires Spotify Premium.

const SCOPES = [
  'user-read-playback-state',
  'user-modify-playback-state',
  'user-read-currently-playing',
  'playlist-read-private',
  'user-library-read',
  'user-read-playback-position',
].join(' ')

const K = {
  token: 'gym.spotify.token.v1',
  verifier: 'gym.spotify.verifier',
  state: 'gym.spotify.state',
}

type Token = { access: string; refresh: string; expiresAt: number }

const redirectUri = () => appRootUrl()

function loadToken(): Token | undefined {
  try {
    return JSON.parse(localStorage.getItem(K.token) ?? '') as Token
  } catch {
    return undefined
  }
}
function saveToken(t: Token | undefined) {
  if (t) localStorage.setItem(K.token, JSON.stringify(t))
  else localStorage.removeItem(K.token)
}

export const isConnected = () => !!loadToken()
export const disconnect = () => saveToken(undefined)

function randomString(len = 64) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
  const v = crypto.getRandomValues(new Uint8Array(len))
  return Array.from(v, (x) => chars[x % chars.length]).join('')
}

async function challengeFor(verifier: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
}

export async function login() {
  const verifier = randomString()
  const state = randomString(16)
  // localStorage (not sessionStorage): survives the iOS PWA <-> auth sheet hop
  localStorage.setItem(K.verifier, verifier)
  localStorage.setItem(K.state, state)
  const params = new URLSearchParams({
    client_id: SPOTIFY_CLIENT_ID,
    response_type: 'code',
    redirect_uri: redirectUri(),
    code_challenge_method: 'S256',
    code_challenge: await challengeFor(verifier),
    scope: SCOPES,
    state,
  })
  location.href = `https://accounts.spotify.com/authorize?${params}`
}

async function tokenRequest(body: Record<string, string>): Promise<Token> {
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: SPOTIFY_CLIENT_ID, ...body }),
  })
  if (!res.ok) throw new Error(`Spotify token error ${res.status}`)
  const j = (await res.json()) as { access_token: string; refresh_token?: string; expires_in: number }
  const prev = loadToken()
  const t: Token = {
    access: j.access_token,
    refresh: j.refresh_token ?? prev?.refresh ?? '',
    expiresAt: Date.now() + (j.expires_in - 60) * 1000,
  }
  saveToken(t)
  return t
}

/** If the URL carries ?code= from Spotify, finish login. Returns true when handled. */
export async function handleRedirect(): Promise<boolean> {
  const url = new URL(location.href)
  const code = url.searchParams.get('code')
  const state = url.searchParams.get('state')
  const error = url.searchParams.get('error')
  if (!code && !error) return false
  url.searchParams.delete('code')
  url.searchParams.delete('state')
  url.searchParams.delete('error')
  history.replaceState(null, '', url.pathname + url.search + url.hash)
  if (error || state !== localStorage.getItem(K.state)) return true
  const verifier = localStorage.getItem(K.verifier) ?? ''
  localStorage.removeItem(K.verifier)
  localStorage.removeItem(K.state)
  await tokenRequest({
    grant_type: 'authorization_code',
    code: code!,
    redirect_uri: redirectUri(),
    code_verifier: verifier,
  })
  return true
}

let refreshing: Promise<Token> | undefined
async function accessToken(): Promise<string | undefined> {
  const t = loadToken()
  if (!t) return undefined
  if (Date.now() < t.expiresAt) return t.access
  refreshing ??= tokenRequest({ grant_type: 'refresh_token', refresh_token: t.refresh }).finally(
    () => (refreshing = undefined),
  )
  try {
    return (await refreshing).access
  } catch {
    saveToken(undefined)
    return undefined
  }
}

export class SpotifyError extends Error {
  status: number
  reason?: string
  constructor(status: number, message: string, reason?: string) {
    super(message)
    this.status = status
    this.reason = reason
  }
}

async function api<T = unknown>(
  path: string,
  init: RequestInit = {},
  retry = true,
): Promise<T | undefined> {
  const token = await accessToken()
  if (!token) throw new SpotifyError(401, 'not connected')
  const res = await fetch(`https://api.spotify.com/v1${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...init.headers,
    },
  })
  if (res.status === 401 && retry) {
    const t = loadToken()
    if (t) saveToken({ ...t, expiresAt: 0 })
    return api<T>(path, init, false)
  }
  if (res.status === 204 || res.status === 202) return undefined
  const text = await res.text()
  const json = text ? JSON.parse(text) : undefined
  if (!res.ok) {
    const e = json?.error
    throw new SpotifyError(res.status, e?.message ?? `Spotify ${res.status}`, e?.reason)
  }
  return json as T
}

// ---------- player ----------
type Img = { url: string; width?: number }
export type NowPlaying = {
  isPlaying: boolean
  kind: 'track' | 'episode' | 'ad' | 'unknown'
  title: string
  subtitle: string
  image?: string
  progressMs: number
  durationMs: number
  deviceName?: string
}

type PlayerResp = {
  is_playing: boolean
  progress_ms: number | null
  currently_playing_type: string
  device?: { name: string }
  item: null | {
    name: string
    duration_ms: number
    artists?: { name: string }[]
    album?: { images: Img[] }
    show?: { name: string; images: Img[] }
    images?: Img[]
  }
}

const smallImage = (imgs?: Img[]) => (imgs?.length ? imgs[imgs.length - 1].url : undefined)

/** undefined = no active device. */
export async function getPlayer(): Promise<NowPlaying | undefined> {
  const p = await api<PlayerResp>('/me/player?additional_types=episode')
  if (!p) return undefined
  const it = p.item
  const kind =
    p.currently_playing_type === 'track' || p.currently_playing_type === 'episode' || p.currently_playing_type === 'ad'
      ? p.currently_playing_type
      : 'unknown'
  return {
    isPlaying: p.is_playing,
    kind,
    title: it?.name ?? (kind === 'ad' ? 'פרסומת' : ''),
    subtitle: it?.artists?.map((a) => a.name).join(', ') ?? it?.show?.name ?? '',
    image: smallImage(it?.album?.images ?? it?.images ?? it?.show?.images),
    progressMs: p.progress_ms ?? 0,
    durationMs: it?.duration_ms ?? 0,
    deviceName: p.device?.name,
  }
}

export const play = () => api('/me/player/play', { method: 'PUT' })
export const pause = () => api('/me/player/pause', { method: 'PUT' })
export const next = () => api('/me/player/next', { method: 'POST' })
export const previous = () => api('/me/player/previous', { method: 'POST' })
export const seek = (ms: number) =>
  api(`/me/player/seek?position_ms=${Math.max(0, Math.round(ms))}`, { method: 'PUT' })

type Device = { id: string; name: string; type: string; is_active: boolean }
export async function devices(): Promise<Device[]> {
  return (await api<{ devices: Device[] }>('/me/player/devices'))?.devices ?? []
}

/** Pick a device to play on: active one, else the phone ("Smartphone"), else the first. */
async function targetDevice(): Promise<string | undefined> {
  const d = await devices()
  return (d.find((x) => x.is_active) ?? d.find((x) => x.type === 'Smartphone') ?? d[0])?.id
}

/** Wake playback on the phone when nothing is active. Returns false if no device is visible. */
export async function transferToPhone(): Promise<boolean> {
  const id = await targetDevice()
  if (!id) return false
  await api('/me/player', { method: 'PUT', body: JSON.stringify({ device_ids: [id], play: true }) })
  return true
}

async function playBody(body: object) {
  const id = await targetDevice()
  if (!id) throw new SpotifyError(404, 'no device', 'NO_ACTIVE_DEVICE')
  await api(`/me/player/play?device_id=${id}`, { method: 'PUT', body: JSON.stringify(body) })
}

export const playContext = (uri: string) => playBody({ context_uri: uri })

type Episode = {
  uri: string
  name: string
  release_date: string
  resume_point?: { fully_played: boolean; resume_position_ms: number }
}

/**
 * Continue a podcast: the most recent episode that was started but not finished;
 * otherwise the newest unplayed episode.
 */
export async function playShow(showUri: string) {
  const id = showUri.split(':').pop()
  const r = await api<{ items: (Episode | null)[] }>(`/shows/${id}/episodes?limit=20`)
  const eps = (r?.items ?? []).filter((e): e is Episode => !!e)
  const started = eps.find((e) => !e.resume_point?.fully_played && (e.resume_point?.resume_position_ms ?? 0) > 0)
  const ep = started ?? eps.find((e) => !e.resume_point?.fully_played) ?? eps[0]
  if (!ep) throw new SpotifyError(404, 'no episodes')
  await playBody({ uris: [ep.uri], position_ms: ep.resume_point?.resume_position_ms ?? 0 })
}

// ---------- library ----------
export type LibItem = { uri: string; name: string; image?: string; kind: 'playlist' | 'show' }

export async function myPlaylists(): Promise<LibItem[]> {
  const r = await api<{ items: ({ uri: string; name: string; images: Img[] | null } | null)[] }>(
    '/me/playlists?limit=50',
  )
  return (r?.items ?? [])
    .filter((p): p is { uri: string; name: string; images: Img[] | null } => !!p)
    .map((p) => ({ uri: p.uri, name: p.name, image: smallImage(p.images ?? undefined), kind: 'playlist' }))
}

export async function myShows(): Promise<LibItem[]> {
  const r = await api<{ items: { show: { uri: string; name: string; images: Img[] } }[] }>('/me/shows?limit=50')
  return (r?.items ?? []).map(({ show }) => ({
    uri: show.uri,
    name: show.name,
    image: smallImage(show.images),
    kind: 'show',
  }))
}

/** Opens the Spotify app (so it becomes an available Connect device). */
export const openSpotifyApp = () => {
  location.href = 'spotify:'
}
