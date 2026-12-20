import { pushState } from '../lib/push'
import { SpotifyBar } from '../components/SpotifyBar'
import { Seg } from '../components/ui'
import { doneCount, fmtDate, fmtDuration } from '../lib/session'
import type { ActiveSession, Exercise, ScreenMode, Session, Settings } from '../types'

type Props = {
  active?: ActiveSession
  program: Exercise[]
  history: Session[]
  settings: Settings
  onSettings: (s: Settings) => void
  onStart: () => void
  onResume: () => void
  go: (s: 'history' | 'editor' | 'settings') => void
}

export function Home({ active, program, history, settings, onSettings, onStart, onResume, go }: Props) {
  const last = history[0]
  const unsynced = settings.googleEnabled && !settings.bandRecords ? history.filter((h) => !h.googleSynced).length : 0
  const daysAgo = last ? Math.floor((Date.now() - last.startedAt) / 86400000) : undefined

  return (
    <div className="screen with-bar">
      <div className="topbar">
        <h1>💪 האימון שלי</h1>
        <button className="icon-btn" onClick={() => go('settings')} aria-label="הגדרות">⚙︎</button>
      </div>

      <div className="home-hero">
        {active ? (
          <>
            <button className="btn primary huge start-btn" onClick={onResume}>המשך אימון ▸</button>
            <p className="muted center" style={{ margin: 0 }}>
              התחלת ב-{new Date(active.startedAt).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })} ·{' '}
              {active.order.filter((id) => doneCount(active, id) > 0).length}/{active.order.length} תרגילים
            </p>
          </>
        ) : (
          <>
            <button className="btn primary huge start-btn" onClick={onStart}>התחל אימון</button>
            <p className="muted center" style={{ margin: 0 }}>
              {program.length} תרגילים
              {last && ` · אחרון: ${daysAgo === 0 ? 'היום' : daysAgo === 1 ? 'אתמול' : `לפני ${daysAgo} ימים`} (${fmtDuration(last.endedAt - last.startedAt)})`}
            </p>
          </>
        )}

        <div className="stack">
          <div className="section-title">מסך בזמן אימון</div>
          <Seg<ScreenMode>
            value={settings.screenMode}
            onChange={(screenMode) => onSettings({ ...settings, screenMode })}
            options={[
              { id: 'on', label: '☀︎ דלוק (חכם)' },
              { id: 'lock', label: '🔋 חיסכון (נעול)' },
            ]}
          />
        </div>

        {pushState() === 'off' && (
          <button className="banner" onClick={() => go('settings')}>
            <span>🔔</span>
            <span style={{ flex: 1, textAlign: 'start' }}>הפעל התראה בסוף מנוחה, כדי לשמוע גם כשהטלפון נעול. הקש להגדרה</span>
          </button>
        )}

        {unsynced > 0 && (
          <button className="banner" onClick={() => go('history')}>
            <span>⚠︎</span>
            <span style={{ flex: 1, textAlign: 'start' }}>{unsynced} אימונים לא נשמרו ב-Google Health. הקש לשמירה</span>
          </button>
        )}
      </div>

      <div className="nav-grid">
        <button className="btn" onClick={() => go('history')}>
          <span>📈</span>
          <span>היסטוריה</span>
        </button>
        <button className="btn" onClick={() => go('editor')}>
          <span>✎</span>
          <span>עריכת תוכנית</span>
        </button>
      </div>
      {last && <p className="muted center" style={{ margin: 0, fontSize: 13 }}>אימון אחרון: {fmtDate(last.startedAt)}</p>}

      <SpotifyBar settings={settings} onSettings={onSettings} />
    </div>
  )
}
