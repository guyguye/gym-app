import { useEffect } from 'react'

/** Keep the screen on while `active` (re-acquired when the app becomes visible again). */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | undefined
    let cancelled = false
    const acquire = async () => {
      try {
        if (document.visibilityState === 'visible' && !cancelled) {
          lock = await navigator.wakeLock.request('screen')
        }
      } catch {
        /* denied / unsupported */
      }
    }
    const onVis = () => {
      if (document.visibilityState === 'visible') void acquire()
    }
    void acquire()
    document.addEventListener('visibilitychange', onVis)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVis)
      void lock?.release().catch(() => {})
    }
  }, [active])
}
