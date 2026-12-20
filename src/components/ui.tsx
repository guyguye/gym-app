import { useEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { recentlyClosed } from '../lib/ghost'

export function Sheet({ title, onClose, children, actions }: { title: string; onClose: () => void; children: ReactNode; actions?: ReactNode }) {
  return createPortal(
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="grab" />
        <div className="sheet-head">
          <h2>{title}</h2>
          {actions}
          <button className="icon-btn" onClick={onClose} aria-label="סגור">✕</button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>,
    document.body,
  )
}

/** Calls fn on press, then repeats while held (accelerating). */
function useRepeat(fn: () => void) {
  const timer = useRef<number | undefined>(undefined)
  const fnRef = useRef(fn)
  fnRef.current = fn
  const stop = () => {
    window.clearTimeout(timer.current)
    timer.current = undefined
  }
  const start = () => {
    stop()
    if (recentlyClosed()) return
    fnRef.current()
    let delay = 450
    const tick = () => {
      fnRef.current()
      delay = Math.max(70, delay * 0.8)
      timer.current = window.setTimeout(tick, delay)
    }
    timer.current = window.setTimeout(tick, delay)
  }
  useEffect(() => stop, [])
  return {
    onPointerDown: (e: PointerEvent) => {
      e.preventDefault()
      start()
    },
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
    onContextMenu: (e: MouseEvent) => e.preventDefault(),
  }
}

const round = (v: number) => Math.round(v * 100) / 100

export function Stepper({
  value,
  step,
  onChange,
  unit,
  small,
  min = 0,
  allowDecimal = true,
}: {
  value: number
  step: number
  onChange: (v: number) => void
  unit: string
  small?: boolean
  min?: number
  allowDecimal?: boolean
}) {
  const [pad, setPad] = useState(false)
  const valueRef = useRef(value)
  valueRef.current = value
  const inc = useRepeat(() => {
    valueRef.current = round(valueRef.current + step)
    onChange(valueRef.current)
  })
  const dec = useRepeat(() => {
    valueRef.current = Math.max(min, round(valueRef.current - step))
    onChange(valueRef.current)
  })
  const display = Number.isInteger(value) ? value : value.toFixed(value * 10 === Math.round(value * 10) ? 1 : 2)
  return (
    <>
      <div className={`stepper ${small ? 'small' : ''}`}>
        {/* RTL: first child sits on the right → "+" on the right, "−" on the left */}
        <button className="step-btn" aria-label="הוסף" {...inc}>+</button>
        <button className="val" onClick={() => !small && !recentlyClosed() && setPad(true)} tabIndex={small ? -1 : undefined}>
          <div className="num">{display}</div>
          <div className="unit">{unit}</div>
        </button>
        <button className="step-btn" aria-label="הפחת" {...dec}>−</button>
      </div>
      {pad && (
        <NumPad
          title={unit}
          initial={value}
          allowDecimal={allowDecimal}
          onClose={() => setPad(false)}
          onDone={(v) => {
            onChange(Math.max(min, v))
            setPad(false)
          }}
        />
      )}
    </>
  )
}

export function NumPad({
  title,
  initial,
  onDone,
  onClose,
  allowDecimal = true,
}: {
  title: string
  initial: number
  onDone: (v: number) => void
  onClose: () => void
  allowDecimal?: boolean
}) {
  const [text, setText] = useState('')
  const press = (k: string) => {
    if (k === '⌫') return setText((t) => t.slice(0, -1))
    if (k === '.') {
      if (!allowDecimal) return
      return setText((t) => (t.includes('.') ? t : (t || '0') + '.'))
    }
    setText((t) => (t.length >= 6 ? t : t === '0' ? k : t + k))
  }
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', allowDecimal ? '.' : '', '0', '⌫']
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="numpad-display">{text || <span className="muted">{initial}</span>}</div>
      <div className="numpad" dir="ltr">
        {keys.map((k, i) =>
          k ? (
            <button key={i} onClick={() => press(k)}>{k}</button>
          ) : (
            <span key={i} />
          ),
        )}
      </div>
      <button className="btn primary huge" onClick={() => onDone(text ? Number(text) : initial)}>אישור</button>
    </Sheet>
  )
}

export function MiniStep({ value, onChange, step = 1, min = 0, max = 999, fmt }: { value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; fmt?: (v: number) => string }) {
  return (
    <div className="mini-step">
      <button onClick={() => onChange(Math.min(max, value + step))}>+</button>
      <span>{fmt ? fmt(value) : value}</span>
      <button onClick={() => onChange(Math.max(min, value - step))}>−</button>
    </div>
  )
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: string }) {
  return <button className={`switch ${on ? 'on' : ''}`} role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />
}

export function Seg<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="seg">
      {options.map((o) => (
        <button key={o.id} className={o.id === value ? 'on' : ''} onClick={() => onChange(o.id)}>{o.label}</button>
      ))}
    </div>
  )
}
