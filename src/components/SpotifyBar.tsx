import { useCallback, useEffect, useRef, useState } from 'react'
import * as sp from '../lib/spotify'
import type { Favorite, Settings } from '../types'
import { Seg, Sheet } from './ui'

type Props = { settings: Settings; onSettings: (s: Settings) => void }

export function SpotifyBar({ settings, onSettings }: Props) {
  const [connected, setConnected] = useState(sp.isConnected())
  const [now, setNow] = useState<sp.NowPlaying | undefined>()
  const [noDevice, setNoDevice] = useState(false)
  const [msg, setMsg] = useState<string>()
  const [sheet, setSheet] = useState(false)
  const [progressBase, setProgressBase] = useState<{ at: number; ms: number }>({ at: 0, ms: 0 })
  const [, force] = useState(0)

  const refresh = useCallback(async () => {
    if (!sp.isConnected()) return setConnected(false)
    try {
      const p = await sp.getPlayer()
      setNow(p)
      setNoDevice(!p)
      if (p) setProgressBase({ at: Date.now(), ms: p.progressMs })
      setMsg(undefined)
    } catch (e) {
      if (e instanceof sp.SpotifyError && e.status === 401) setConnected(sp.isConnected())
      else setMsg('אין חיבור ל-Spotify')
    }
  }, [])

  // poll while visible
  useEffect(() => {
    void refresh()
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh()
    }, 5000)
    const onVis = () => document.visibilityState === 'visible' && void refresh()
    document.addEventListener('visibilitychange', onVis)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [refresh])

  // smooth progress line
  useEffect(() => {
    if (!now?.isPlaying) return
    const id = window.setInterval(() => force((x) => x + 1), 1000)
    return () => window.clearInterval(id)
  }, [now?.isPlaying])

  const busy = useRef(false)
  const act = async (fn: () => Promise<unknown>, optimistic?: Partial<sp.NowPlaying>) => {
    if (busy.current) return
    busy.current = true
    if (optimistic && now) setNow({ ...now, ...optimistic })
    try {
      await fn()
    } catch (e) {
      const err = e as sp.SpotifyError
      if (err.reason === 'NO_ACTIVE_DEVICE' || err.status === 404) {
        setNoDevice(true)
        setMsg('אין מכשיר פעיל: פתח את Spotify')
      } else if (err.reason === 'PREMIUM_REQUIRED') setMsg('נדרש Spotify Premium')
      else setMsg(err.message)
    } finally {
      busy.current = false
      window.setTimeout(() => void refresh(), 450)
      window.setTimeout(() => void refresh(), 1500)
    }
  }

  if (!connected) {
    return (
      <div className="sp-bar">
        <button className="sp-connect" onClick={() => void sp.login()}>חבר את Spotify ♫</button>
      </div>
    )
  }

  const progressMs = now ? Math.min(now.durationMs, progressBase.ms + (now.isPlaying ? Date.now() - progressBase.at : 0)) : 0
  const pct = now?.durationMs ? (100 * progressMs) / now.durationMs : 0
  const isEp = now?.kind === 'episode'

  return (
    <>
      <div className="sp-bar">
        {now && <div className="sp-progress"><div style={{ width: `${pct}%` }} /></div>}
        <button className="row" style={{ flex: 1, minWidth: 0, gap: 8 }} onClick={() => setSheet(true)}>
          {now?.image ? <img className="art" src={now.image} alt="" /> : <div className="art" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>♫</div>}
          <div className="meta">
            {noDevice || !now ? (
              <>
                <div className="t">{msg ?? 'שום דבר לא מתנגן'}</div>
                <div className="s">הקש כדי לבחור מה לשמוע</div>
              </>
            ) : (
              <>
                <div className="t">{now.title || '—'}</div>
                <div className="s">{msg ?? now.subtitle}</div>
              </>
            )}
          </div>
        </button>
        <div className="row" dir="ltr" style={{ gap: 4 }}>
        {noDevice || !now ? (
          <>
            <button className="sp-btn txt" onClick={sp.openSpotifyApp}>פתח</button>
            <button className="sp-btn play" aria-label="נגן" onClick={() => act(async () => { if (!(await sp.transferToPhone())) throw new sp.SpotifyError(404, 'no device', 'NO_ACTIVE_DEVICE') })}>▶</button>
          </>
        ) : (
          <>
            {isEp ? (
              <button className="sp-btn txt" aria-label="אחורה 15 שניות" onClick={() => act(() => sp.seek(progressMs - 15000))}>−15</button>
            ) : (
              <button className="sp-btn" aria-label="הקודם" onClick={() => act(sp.previous)}>⏮</button>
            )}
            <button
              className="sp-btn play"
              aria-label={now.isPlaying ? 'השהה' : 'נגן'}
              onClick={() => act(now.isPlaying ? sp.pause : sp.play, { isPlaying: !now.isPlaying })}
            >
              {now.isPlaying ? '❚❚' : '▶'}
            </button>
            {isEp ? (
              <button className="sp-btn txt" aria-label="קדימה 30 שניות" onClick={() => act(() => sp.seek(progressMs + 30000))}>+30</button>
            ) : (
              <button className="sp-btn" aria-label="הבא" onClick={() => act(sp.next)}>⏭</button>
            )}
          </>
        )}
        </div>
      </div>
      {sheet && (
        <MusicSheet
          settings={settings}
          onSettings={onSettings}
          onClose={() => setSheet(false)}
          onPlay={(f) => {
            setSheet(false)
            void act(() => (f.kind === 'show' ? sp.playShow(f.uri) : sp.playContext(f.uri)))
          }}
        />
      )}
    </>
  )
}

type Tab = 'fav' | 'playlists' | 'shows'

function MusicSheet({
  settings,
  onSettings,
  onClose,
  onPlay,
}: Props & { onClose: () => void; onPlay: (f: Favorite) => void }) {
  const [tab, setTab] = useState<Tab>(settings.favorites.length ? 'fav' : 'playlists')
  const [items, setItems] = useState<sp.LibItem[]>()
  const [err, setErr] = useState<string>()

  useEffect(() => {
    if (tab === 'fav') return
    setItems(undefined)
    setErr(undefined)
    ;(tab === 'playlists' ? sp.myPlaylists() : sp.myShows()).then(setItems, (e: Error) => setErr(e.message))
  }, [tab])

  const isFav = (uri: string) => settings.favorites.some((f) => f.uri === uri)
  const toggleFav = (it: sp.LibItem) =>
    onSettings({
      ...settings,
      favorites: isFav(it.uri)
        ? settings.favorites.filter((f) => f.uri !== it.uri)
        : [...settings.favorites, { uri: it.uri, name: it.name, image: it.image, kind: it.kind }],
    })

  return (
    <Sheet title="מה לשמוע" onClose={onClose}>
      <Seg<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { id: 'fav', label: '★ מועדפים' },
          { id: 'playlists', label: 'פלייליסטים' },
          { id: 'shows', label: 'פודקאסטים' },
        ]}
      />
      {tab === 'fav' &&
        (settings.favorites.length ? (
          <div className="fav-grid">
            {settings.favorites.map((f) => (
              <button key={f.uri} className="fav" onClick={() => onPlay(f)}>
                {f.image ? <img src={f.image} alt="" /> : <div className="ph" />}
                <div className="t">{f.name}</div>
                <div className="k">{f.kind === 'show' ? 'פודקאסט · המשך מאיפה שעצרת' : 'פלייליסט'}</div>
              </button>
            ))}
          </div>
        ) : (
          <p className="note center">עדיין אין מועדפים. בלשוניות "פלייליסטים" ו"פודקאסטים" לוחצים על ☆ כדי להצמיד.</p>
        ))}
      {tab !== 'fav' && (
        <>
          {err && <p className="err">{err}</p>}
          {!items && !err && <p className="muted center">טוען…</p>}
          {items?.map((it) => (
            <div key={it.uri} className="list-item">
              <button className="row grow" style={{ textAlign: 'start' }} onClick={() => onPlay(it)}>
                {it.image ? <img src={it.image} alt="" style={{ width: 48, height: 48, borderRadius: 8, objectFit: 'cover' }} /> : <div style={{ width: 48, height: 48, borderRadius: 8, background: '#333' }} />}
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="title">{it.name}</div>
                  <div className="sub">{it.kind === 'show' ? 'הקש להמשך האזנה' : 'הקש לניגון'}</div>
                </div>
              </button>
              <button className="icon-btn" style={{ background: 'transparent', color: isFav(it.uri) ? 'var(--accent)' : 'var(--muted)' }} onClick={() => toggleFav(it)} aria-label="מועדף">
                {isFav(it.uri) ? '★' : '☆'}
              </button>
            </div>
          ))}
          {items?.length === 0 && <p className="muted center">אין פריטים</p>}
        </>
      )}
    </Sheet>
  )
}
