import { useState } from 'react'
import { buildReport, type ReportLang } from '../lib/report'
import type { Exercise, Session } from '../types'

type Props = { session: Session; exercises: Exercise[]; previous: Session[] }

/** Two buttons that share the workout summary as text (Hebrew/kg or English/lb). */
export function ShareReport({ session, exercises, previous }: Props) {
  const [copied, setCopied] = useState(false)
  const share = async (lang: ReportLang) => {
    const text = buildReport(session, exercises, previous, lang)
    try {
      if (navigator.share) await navigator.share({ text })
      else throw new Error('no share')
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
      await navigator.clipboard?.writeText(text).catch(() => undefined)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2500)
    }
  }
  return (
    <>
      <div className="row">
        <button className="btn" style={{ flex: 1 }} onClick={() => void share('he')}>עברית (ק״ג)</button>
        <button className="btn" style={{ flex: 1 }} onClick={() => void share('en')}>English (lb)</button>
      </div>
      {copied && <div className="note" style={{ margin: 0 }}>הועתק ✓</div>}
    </>
  )
}
