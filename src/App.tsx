import { useCallback, useEffect, useState } from 'react'
import { unlockAudio } from './lib/chime'
import { preloadGoogle } from './lib/googleHealth'
import { cancelPush } from './lib/push'
import { startSession } from './lib/session'
import { handleRedirect } from './lib/spotify'
import * as store from './lib/storage'
import { Finish } from './screens/Finish'
import { History } from './screens/History'
import { Home } from './screens/Home'
import { ProgramEditor } from './screens/ProgramEditor'
import { SettingsScreen } from './screens/SettingsScreen'
import { Workout } from './screens/Workout'
import type { ActiveSession, Exercise, Session, Settings } from './types'

type Screen = 'home' | 'workout' | 'finish' | 'history' | 'editor' | 'settings'
type Finished = { session: Session; previous: Session[]; changes: string[]; sessionProgram: Exercise[] }

export default function App() {
  const [active, setActiveState] = useState<ActiveSession | undefined>(store.loadActive)
  const [screen, setScreen] = useState<Screen>(() => (store.loadActive() ? 'workout' : 'home'))
  const [program, setProgramState] = useState<Exercise[]>(store.loadProgram)
  const [settings, setSettingsState] = useState<Settings>(store.loadSettings)
  const [history, setHistory] = useState<Session[]>([])
  const [finished, setFinished] = useState<Finished>()

  const reloadHistory = useCallback(() => store.loadHistory().then(setHistory), [])

  useEffect(() => {
    void reloadHistory()
    handleRedirect()
      .then((handled) => {
        // Re-render so the Spotify bar picks up the new token
        if (handled) setSettingsState(store.loadSettings())
      })
      .catch((e: Error) => alert(`חיבור Spotify נכשל: ${e.message}`))
  }, [reloadHistory])

  useEffect(() => {
    if (settings.googleEnabled && !settings.bandRecords) preloadGoogle()
  }, [settings.googleEnabled, settings.bandRecords])

  const setActive = useCallback((a: ActiveSession | undefined) => {
    store.saveActive(a)
    setActiveState(a)
  }, [])
  const setProgram = (p: Exercise[]) => {
    store.saveProgram(p)
    setProgramState(p)
  }
  const setSettings = (s: Settings) => {
    store.saveSettings(s)
    setSettingsState(s)
  }

  const start = () => {
    unlockAudio()
    setActive(startSession(program, settings.bikeWarmup))
    setScreen('workout')
  }

  const finish = async () => {
    if (!active) return
    const session: Session = {
      id: active.id,
      startedAt: active.startedAt,
      endedAt: Date.now(),
      sets: active.sets,
      googleSynced: false,
      warmupSec: active.warmup ? Math.round(((active.warmup.endedAt ?? Date.now()) - active.warmup.startedAt) / 1000) : undefined,
    }
    const previous = history.filter((h) => h.id !== session.id)
    await store.addSession(session)
    void cancelPush()
    const sessionProgram = active.order.map((id) => active.exercises.find((e) => e.id === id)).filter((e): e is Exercise => !!e)
    setFinished({ session, previous, changes: programChanges(program, sessionProgram), sessionProgram })
    setActive(undefined)
    await reloadHistory()
    setScreen('finish')
  }

  const discard = () => {
    void cancelPush()
    setActive(undefined)
    setScreen('home')
  }

  // Exercises removed during the workout were skipped, not deleted: keep them (at the end).
  const saveSessionProgram = (sp: Exercise[]) => setProgram([...sp, ...program.filter((e) => !sp.some((x) => x.id === e.id))])

  const updateSession = async (s: Session) => {
    await store.updateSession(s)
    await reloadHistory()
  }

  let content
  switch (screen) {
    case 'workout':
      content = active ? (
        <Workout
          active={active}
          setActive={setActive}
          history={history}
          settings={settings}
          onSettings={setSettings}
          onFinish={() => void finish()}
          onDiscard={discard}
          onHome={() => setScreen('home')}
        />
      ) : null
      break
    case 'finish':
      content = finished ? (
        <Finish
          session={finished.session}
          previous={finished.previous}
          changes={finished.changes}
          onSaveProgram={() => saveSessionProgram(finished.sessionProgram)}
          exercises={finished.sessionProgram}
          settings={settings}
          onSessionUpdate={(s) => void updateSession(s)}
          onHome={() => setScreen('home')}
        />
      ) : null
      break
    case 'history':
      content = (
        <History
          history={history}
          program={program}
          settings={settings}
          onUpdate={(s) => void updateSession(s)}
          onDelete={(id) => void store.deleteSession(id).then(reloadHistory)}
          onBack={() => setScreen('home')}
        />
      )
      break
    case 'editor':
      content = (
        <ProgramEditor
          program={program}
          onChange={setProgram}
          onReset={() => setProgramState(store.resetProgram())}
          defaultRestSec={settings.defaultRestSec}
          hasActive={!!active}
          onBack={() => setScreen('home')}
        />
      )
      break
    case 'settings':
      content = (
        <SettingsScreen
          settings={settings}
          onSettings={setSettings}
          program={program}
          onProgram={setProgram}
          onImported={() => {
            setProgramState(store.loadProgram())
            setSettingsState(store.loadSettings())
            void reloadHistory()
          }}
          onBack={() => setScreen('home')}
        />
      )
      break
  }

  return (
    <div className="app">
      {content ?? (
        <Home
          active={active}
          program={program}
          history={history}
          settings={settings}
          onSettings={setSettings}
          onStart={start}
          onResume={() => {
            unlockAudio()
            setScreen('workout')
          }}
          go={setScreen}
          onSessionUpdate={updateSession}
        />
      )}
    </div>
  )
}

/** Human-readable list of differences between the saved program and the workout's copy. */
function programChanges(program: Exercise[], sp: Exercise[]): string[] {
  const out: string[] = []
  const progIds = program.map((e) => e.id).filter((id) => sp.some((x) => x.id === id))
  const spIds = sp.map((e) => e.id).filter((id) => progIds.includes(id))
  if (progIds.join() !== spIds.join()) out.push('סדר התרגילים')
  for (const e of sp) {
    const p = program.find((x) => x.id === e.id)
    if (!p) out.push(`נוסף "${e.name}"`)
    else if (JSON.stringify({ ...p, demo: p.demo ?? null }) !== JSON.stringify({ ...p, ...e, demo: e.demo ?? null })) out.push(`"${e.name}"`)
  }
  return out
}
