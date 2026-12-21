import { useRef, useState } from 'react'
import { MiniStep, Seg, Switch } from '../components/ui'
import { CHIMES, playChime, unlockAudio } from '../lib/chime'
import { connectDiag, connectGoogle, disconnectGoogle, hasConsented, lastWriteResponse, listMyWorkouts, listReconciled, whoAmI, writeTestWorkout, type ReconciledItem, type StoredWorkout } from '../lib/googleHealth'
import { fmtClock } from '../lib/session'
import * as sp from '../lib/spotify'
import { exportBackup, importBackup, type Backup } from '../lib/storage'
import type { ChimeId, Exercise, ScreenMode, Settings } from '../types'
import { appRootUrl } from '../config'
import { disablePush, enablePush, pushState, schedulePush, type PushState } from '../lib/push'

type Props = {
  settings: Settings
  onSettings: (s: Settings) => void
  program: Exercise[]
  onProgram: (p: Exercise[]) => void
  onImported: () => void
  onBack: () => void
}

export function SettingsScreen({ settings, onSettings, program, onProgram, onImported, onBack }: Props) {
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => onSettings({ ...settings, [k]: v })
  const [spConnected, setSpConnected] = useState(sp.isConnected())
  const [gConnected, setGConnected] = useState(hasConsented())
  const [gErr, setGErr] = useState<string>()
  const [msg, setMsg] = useState<string>()
  const fileRef = useRef<HTMLInputElement>(null)

  const doExport = async () => {
    const b = await exportBackup()
    const blob = new Blob([JSON.stringify(b, null, 2)], { type: 'application/json' })
    const name = `gym-backup-${new Date().toISOString().slice(0, 10)}.json`
    const file = new File([blob], name, { type: 'application/json' })
    // iOS: the share sheet lets you save to Files / send to yourself
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: name })
        return
      } catch {
        /* cancelled → fall back to download */
      }
    }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = name
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const doImport = async (f: File) => {
    try {
      await importBackup(JSON.parse(await f.text()) as Backup)
      setMsg('✓ הגיבוי שוחזר')
      onImported()
    } catch (e) {
      setMsg(`שגיאה: ${(e as Error).message}`)
    }
  }

  return (
    <div className="screen">
      <div className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="חזרה">→</button>
        <h1 className="spacer">הגדרות</h1>
      </div>

      {/* ---------- Spotify ---------- */}
      <div className="section-title">Spotify</div>
      <div className="card stack">
        {spConnected ? (
          <div className="setting-row">
            <span>✓ מחובר (מועדפים: {settings.favorites.length})</span>
            <button className="btn small ghost" onClick={() => { sp.disconnect(); setSpConnected(false) }}>נתק</button>
          </div>
        ) : (
          <button className="btn block" style={{ background: 'var(--spotify)', color: '#000' }} onClick={() => void sp.login()}>חבר את Spotify</button>
        )}
        <p className="note" style={{ margin: 0 }}>את המועדפים בוחרים מהפס התחתון: הקש על הפס, ואז ☆ ליד פלייליסט או פודקאסט.</p>
      </div>

      {/* ---------- Google Health ---------- */}
      <div className="section-title">Google Health (Fitbit)</div>
      <div className="card stack">
        <div className="setting-row">
          <span>רישום אימונים ב-Google Health</span>
          <Switch on={settings.googleEnabled} onChange={(v) => set('googleEnabled', v)} />
        </div>
        {settings.googleEnabled && (
          <>
            <div className="setting-row">
              <span>
                הצמיד רושם את האימון בעצמו
                <div className="note">אם מפעילים "משקולות" בצמיד, האפליקציה לא תרשום אימון כפול</div>
              </span>
              <Switch on={settings.bandRecords} onChange={(v) => set('bandRecords', v)} />
            </div>
            {!settings.bandRecords &&
              (gConnected ? (
                <div className="setting-row">
                  <span>✓ מחובר לגוגל</span>
                  <button className="btn small ghost" onClick={() => { disconnectGoogle(); setGConnected(false) }}>נתק</button>
                </div>
              ) : (
                <button
                  className="btn block"
                  style={{ background: '#fff', color: '#111' }}
                  onClick={() => {
                    setGErr(undefined)
                    connectGoogle().then(() => setGConnected(true), (e: Error) => setGErr(e.message))
                  }}
                >
                  התחבר לגוגל
                </button>
              ))}
            {gErr && <div className="err">{gErr}</div>}
            <GoogleCheck />
          </>
        )}
      </div>

      {/* ---------- Rest & sound ---------- */}
      <div className="section-title">מנוחה וצליל</div>
      <div className="card stack">
        <div className="setting-row">
          <span>מנוחה לכל התרגילים</span>
          <MiniStep value={settings.defaultRestSec} step={15} min={15} max={600} fmt={fmtClock} onChange={(v) => set('defaultRestSec', v)} />
        </div>
        <button
          className="btn small ghost"
          onClick={() => {
            if (confirm(`להגדיר מנוחה של ${fmtClock(settings.defaultRestSec)} לכל התרגילים בתוכנית?`))
              onProgram(program.map((e) => ({ ...e, restSec: settings.defaultRestSec })))
          }}
        >
          החל על כל התרגילים
        </button>
        <div className="field">
          <label>צליל סוף מנוחה (הקש לשמיעה)</label>
          <Seg<ChimeId>
            value={settings.chime}
            onChange={(c) => {
              unlockAudio()
              set('chime', c)
              playChime(c, settings.volume)
            }}
            options={CHIMES}
          />
        </div>
        <div className="field">
          <label>עוצמה</label>
          <input
            type="range"
            min={0.1}
            max={1}
            step={0.05}
            value={settings.volume}
            onChange={(e) => set('volume', Number(e.target.value))}
            onPointerUp={() => { unlockAudio(); playChime(settings.chime, settings.volume) }}
          />
        </div>
      </div>

      {/* ---------- Screen ---------- */}
      <div className="section-title">מסך בזמן אימון</div>
      <div className="card stack">
        <Seg<ScreenMode>
          value={settings.screenMode}
          onChange={(v) => set('screenMode', v)}
          options={[
            { id: 'on', label: '☀︎ דלוק (חכם)' },
            { id: 'lock', label: '🔋 חיסכון (נעול)' },
          ]}
        />
        <p className="note" style={{ margin: 0 }}>
          {settings.screenMode === 'on'
            ? 'המסך לא נכבה במהלך האימון. בזמן מנוחה, או אחרי 30 שניות בלי מגע, הוא עובר לתצוגה שחורה ומעומעמת שחוסכת סוללה (במסך OLED). 10 שניות לפני סוף המנוחה הוא מתבהר שוב.'
            : 'המסך נכבה כרגיל ואפשר לנעול את הטלפון. בסוף המנוחה תגיע התראה (צריך להפעיל למטה).'}
        </p>
      </div>

      {/* ---------- Push ---------- */}
      <div className="section-title">התראה בסוף מנוחה (גם בטלפון נעול)</div>
      <PushCard />

      {/* ---------- Backup ---------- */}
      <div className="section-title">גיבוי</div>
      <div className="card stack">
        <button className="btn block" onClick={() => void doExport()}>ייצוא גיבוי (JSON)</button>
        <button className="btn block ghost" onClick={() => fileRef.current?.click()}>ייבוא גיבוי</button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void doImport(f)
            e.target.value = ''
          }}
        />
        {msg && <div className={msg.startsWith('✓') ? 'okmsg' : 'err'}>{msg}</div>}
        <p className="note" style={{ margin: 0 }}>הנתונים נשמרים רק בטלפון הזה. כדאי לייצא גיבוי מדי פעם.</p>
      </div>

      <p className="note center">{appRootUrl()}</p>
    </div>
  )
}

function PushCard() {
  const [state, setState] = useState<PushState>(pushState())
  const [err, setErr] = useState<string>()
  const [sent, setSent] = useState(false)
  const enable = () => {
    setErr(undefined)
    enablePush().then(
      () => setState(pushState()),
      (e: Error) => {
        setErr(e.message)
        setState(pushState())
      },
    )
  }
  return (
    <div className="card stack">
      {state === 'needs-install' && <p className="note" style={{ margin: 0 }}>התראות עובדות רק כשהאפליקציה מותקנת במסך הבית (Safari ← שיתוף ← "הוסף למסך הבית") ונפתחת משם.</p>}
      {state === 'unsupported' && <p className="note" style={{ margin: 0 }}>המכשיר לא תומך בהתראות (צריך iOS 16.4 ומעלה).</p>}
      {state === 'denied' && <p className="note" style={{ margin: 0 }}>ההתראות חסומות. מפעילים ב: הגדרות האייפון ← התראות ← אימון.</p>}
      {state === 'off' && (
        <>
          <p className="note" style={{ margin: 0 }}>כשהטלפון נעול האפליקציה לא יכולה להשמיע את הפעמון, אז בסוף המנוחה תגיע התראה למסך הנעילה. כשהמסך פתוח תשמע רק את הפעמון הרגיל.</p>
          <button className="btn primary block" onClick={enable}>הפעל התראות</button>
        </>
      )}
      {state === 'on' && (
        <>
          <div className="okmsg">✓ התראות פעילות</div>
          <button
            className="btn block"
            onClick={() => {
              void schedulePush(Date.now() + 10_000, 'זו בדיקה. אם רואים את זה בטלפון נעול, הכל עובד.', 'בדיקת התראה')
              setSent(true)
            }}
          >
            {sent ? 'נשלח! נעל את הטלפון ל-10 שניות' : 'בדיקה: התראה בעוד 10 שניות'}
          </button>
          <p className="note" style={{ margin: 0 }}>
            <b>רק התראות של האימון בזמן מצב "נא לא להפריע":</b> הגדרות האייפון ← מיקוד ← + ← מותאם אישית (למשל "חדר כושר") ← אפליקציות מותרות ← הוסף את "אימון". במצב שקט ההתראה רוטטת בלבד.
          </p>
          <button className="btn small ghost" onClick={() => void disablePush().then(() => setState(pushState()))}>כבה התראות</button>
        </>
      )}
      {err && <div className="err">{err}</div>}
    </div>
  )
}

/** Diagnostic: read back what Google actually stored for this app. */
function GoogleCheck() {
  const [state, setState] = useState<'idle' | 'loading'>('idle')
  const [items, setItems] = useState<StoredWorkout[]>()
  const [err, setErr] = useState<string>()
  const [showRaw, setShowRaw] = useState(false)
  const [email, setEmail] = useState<string>()
  const [rec, setRec] = useState<ReconciledItem[]>()
  const [test, setTest] = useState<string>()
  const last = lastWriteResponse()
  const fmt = (iso: string) => {
    const d = new Date(iso)
    return isNaN(+d) ? iso : d.toLocaleString('he-IL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })
  }
  const run = () => {
    setErr(undefined)
    setItems(undefined)
    setEmail(undefined)
    setRec(undefined)
    setState('loading')
    // connect inside the tap so the popup is allowed, then read
    connectDiag()
      .then(async () => {
        const [w, m, r] = await Promise.all([whoAmI(), listMyWorkouts(), listReconciled()])
        if (w.ok) setEmail(w.email)
        else setErr((x) => x ?? w.error)
        if (m.ok) setItems(m.items)
        else setErr((x) => x ?? m.error)
        if (r.ok) setRec(r.items)
        else setErr((x) => x ?? r.error)
      }, (e: Error) => setErr(e.message))
      .finally(() => setState('idle'))
  }
  return (
    <div className="stack">
      <button className="btn block ghost" onClick={run} disabled={state === 'loading'}>
        {state === 'loading' ? 'בודק…' : 'בדוק מה נשמר בגוגל'}
      </button>
      <button
        className="btn small ghost"
        onClick={() => {
          setTest('שומר…')
          connectGoogle()
            .then(() => writeTestWorkout())
            .then((r) => setTest(r.ok ? 'נשמר אימון בדיקה (04:00–04:10 היום). עכשיו לחץ "בדוק".' : r.error), (e: Error) => setTest(e.message))
        }}
      >
        בדיקה: שמור אימון של 10 דק׳ ב-04:00 היום
      </button>
      {test && <div className="note">{test}</div>}
      {err && <div className="err">{err}</div>}
      {email && <div className="note">1. האפליקציה כותבת לחשבון: <b dir="ltr">{email}</b></div>}
      {rec && (
        <div className="note">
          2. בתצוגה המאוחדת של גוגל (מה שרואים באפליקציה): {rec.length === 0 ? 'אין אימונים' : `${rec.length} אימונים`}
          {rec.map((w) => (
            <div key={w.name}>
              • <span dir="ltr">{fmt(w.start)}–{fmt(w.end).split(' ').pop()}</span> · {w.type} · {w.source === 'app' ? 'מהאפליקציה' : w.source === 'band' ? 'מהצמיד' : 'מקור אחר'}
              <span dir="ltr"> ({w.platform ?? '?'}{w.app ? ` / ${w.app}` : ''})</span>
            </div>
          ))}
          <div>3. אם יש אימון "מהצמיד" באותן שעות כמו אימון שלך, ייתכן שגוגל מעדיפה אותו.</div>
        </div>
      )}
      {items && items.length === 0 && <div className="note">גוגל לא מחזירה אף אימון שהאפליקציה שמרה.</div>}
      {items && items.length > 0 && (
        <div className="note">
          גוגל שמרה {items.length} אימונים מהאפליקציה:
          {items.map((w) => (
            <div key={w.name}>
              • <span dir="ltr">{fmt(w.start)}–{fmt(w.end).split(' ').pop()}</span> · {w.type}
              {w.displayName ? ` · ${w.displayName}` : ''}
            </div>
          ))}
        </div>
      )}
      {last && (
        <button className="btn small ghost" onClick={() => setShowRaw(!showRaw)}>
          {showRaw ? 'הסתר' : 'הצג'} את תשובת גוגל לשמירה האחרונה
        </button>
      )}
      {last && showRaw && (
        <pre dir="ltr" style={{ whiteSpace: 'pre-wrap', fontSize: 11, maxHeight: 200, overflow: 'auto' }}>
          {new Date(last.at).toLocaleString('he-IL')}
          {'\n'}
          {last.body}
        </pre>
      )}
    </div>
  )
}
