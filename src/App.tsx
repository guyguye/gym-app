import { useCallback, useEffect, useState } from 'react'
import { unlockAudio } from './lib/chime'
import { preloadGoogle } from './lib/googleHealth'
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
type Finished = { session: Session; previous: Session[]; orderChanged: boolean; order: string[] }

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
    setActive(startSession(program))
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
    }
    const previous = history.filter((h) => h.id !== session.id)
    await store.addSession(session)
    const progIds = program.map((e) => e.id).filter((id) => active.order.includes(id))
    const actIds = active.order.filter((id) => progIds.includes(id))
    setFinished({ session, previous, orderChanged: progIds.join() !== actIds.join(), order: active.order })
    setActive(undefined)
    await reloadHistory()
    setScreen('finish')
  }

  const discard = () => {
    setActive(undefined)
    setScreen('home')
  }

  const saveOrder = (order: string[]) => {
    const inOrder = order.map((id) => program.find((e) => e.id === id)).filter((e): e is Exercise => !!e)
    setProgram([...inOrder, ...program.filter((e) => !order.includes(e.id))])
  }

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
          orderChanged={finished.orderChanged}
          onSaveOrder={() => saveOrder(finished.order)}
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
        />
      )}
    </div>
  )
}
