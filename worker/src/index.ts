// Rest-end push notifications for the gym PWA.
// iOS can't schedule local notifications from a web app, so the app asks this worker
// to send a Web Push at a given time. One Durable Object per device holds the pending
// notification and fires it with an alarm.
import { DurableObject } from 'cloudflare:workers'
import { buildPushHTTPRequest } from '@pushforge/builder'

type Env = { TIMER: DurableObjectNamespace<RestTimer>; VAPID_PRIVATE_JWK: string }
type Sub = { endpoint: string; keys: { p256dh: string; auth: string } }
type Pending = { sub: Sub; title: string; body: string; at: number }

const ORIGINS = ['https://guyguye.github.io', 'http://127.0.0.1:5173', 'http://127.0.0.1:4173', 'http://localhost:5173']
const MAX_AHEAD_MS = 60 * 60 * 1000

function cors(req: Request): Record<string, string> {
  const o = req.headers.get('Origin') ?? ''
  return ORIGINS.includes(o)
    ? { 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' }
    : {}
}

const validSub = (s: unknown): s is Sub => {
  const x = s as Sub
  return !!x && typeof x.endpoint === 'string' && x.endpoint.startsWith('https://') && typeof x.keys?.p256dh === 'string' && typeof x.keys?.auth === 'string'
}

async function deviceId(endpoint: string) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint))
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const h = cors(req)
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h })
    const path = new URL(req.url).pathname
    if (req.method !== 'POST' || !['/schedule', '/cancel'].includes(path)) return new Response('not found', { status: 404, headers: h })
    if (!h['Access-Control-Allow-Origin']) return new Response('forbidden', { status: 403 })

    let data: { sub?: unknown; at?: unknown; title?: unknown; body?: unknown }
    try {
      data = await req.json()
    } catch {
      return new Response('bad json', { status: 400, headers: h })
    }
    if (!validSub(data.sub)) return new Response('bad subscription', { status: 400, headers: h })
    const stub = env.TIMER.get(env.TIMER.idFromName(await deviceId(data.sub.endpoint)))

    if (path === '/cancel') {
      await stub.cancel()
      return new Response('ok', { headers: h })
    }
    const at = Number(data.at)
    if (!Number.isFinite(at) || at > Date.now() + MAX_AHEAD_MS) return new Response('bad time', { status: 400, headers: h })
    await stub.schedule({
      sub: data.sub,
      at,
      title: String(data.title ?? 'המנוחה נגמרה').slice(0, 100),
      body: String(data.body ?? '').slice(0, 200),
    })
    return new Response('ok', { headers: h })
  },
} satisfies ExportedHandler<Env>

export class RestTimer extends DurableObject<Env> {
  async schedule(p: Pending) {
    await this.ctx.storage.put('pending', p)
    await this.ctx.storage.setAlarm(Math.max(p.at, Date.now()))
  }

  async cancel() {
    await this.ctx.storage.delete('pending')
    await this.ctx.storage.deleteAlarm()
  }

  async alarm() {
    const p = await this.ctx.storage.get<Pending>('pending')
    await this.ctx.storage.delete('pending')
    if (!p || Date.now() - p.at > 60_000) return // stale
    const { endpoint, headers, body } = await buildPushHTTPRequest({
      privateJWK: JSON.parse(this.env.VAPID_PRIVATE_JWK),
      subscription: p.sub,
      message: {
        payload: { title: p.title, body: p.body },
        adminContact: 'https://guyguye.github.io/gym-app/',
        options: { ttl: 120, urgency: 'high', topic: 'rest' },
      },
    })
    const r = await fetch(endpoint, { method: 'POST', headers, body })
    if (!r.ok) console.log('push failed', r.status, await r.text())
  }
}
