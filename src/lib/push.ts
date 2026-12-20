// Rest-end alert while the phone is locked: the worker sends a Web Push at the rest end time.
import { PUSH_URL, VAPID_PUBLIC_KEY } from '../config'

const KEY = 'gym.push.sub.v1'

export type PushState = 'unsupported' | 'needs-install' | 'off' | 'on' | 'denied'

const standalone = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true

export function pushState(): PushState {
  if (!('serviceWorker' in navigator)) return 'unsupported'
  if (!('PushManager' in window) || !('Notification' in window)) return standalone() ? 'unsupported' : 'needs-install'
  if (Notification.permission === 'denied') return 'denied'
  return Notification.permission === 'granted' && localStorage.getItem(KEY) ? 'on' : 'off'
}

function keyBytes(b64: string) {
  const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64.length % 4)) % 4))
  return Uint8Array.from(s, (c) => c.charCodeAt(0))
}

/** Must be called from a tap (iOS requires a user gesture for the permission prompt). */
export async function enablePush(): Promise<void> {
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') throw new Error('ההרשאה להתראות לא אושרה')
  const reg = await navigator.serviceWorker.ready
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) }))
  localStorage.setItem(KEY, JSON.stringify(sub.toJSON()))
}

export async function disablePush() {
  await cancelPush()
  localStorage.removeItem(KEY)
}

function post(path: string, body: object) {
  const raw = localStorage.getItem(KEY)
  if (!raw || Notification.permission !== 'granted') return Promise.resolve()
  return fetch(`${PUSH_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sub: JSON.parse(raw), ...body }),
    keepalive: true,
  }).then(
    () => undefined,
    () => undefined, // never let notifications break the workout
  )
}

export const schedulePush = (at: number, body: string, title = 'המנוחה נגמרה 💪') => post('/schedule', { at, title, body })
export const cancelPush = () => post('/cancel', {})
