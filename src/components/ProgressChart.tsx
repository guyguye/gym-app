import { fmtKg } from '../lib/session'

/** Minimal line chart of top weight over time (oldest → newest, left → right). */
export function ProgressChart({ points }: { points: { date: number; value: number }[] }) {
  if (points.length < 2) return <p className="muted center">צריך לפחות 2 אימונים כדי להציג גרף</p>
  const W = 340
  const H = 170
  const pad = { l: 34, r: 14, t: 16, b: 26 }
  const vals = points.map((p) => p.value)
  let min = Math.min(...vals)
  let max = Math.max(...vals)
  if (min === max) {
    min -= 5
    max += 5
  }
  const x = (i: number) => pad.l + (i * (W - pad.l - pad.r)) / (points.length - 1)
  const y = (v: number) => pad.t + ((max - v) * (H - pad.t - pad.b)) / (max - min)
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ')
  const ticks = [min, (min + max) / 2, max]
  const fmtD = (t: number) => new Date(t).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' })
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} style={{ direction: 'ltr' }} role="img" aria-label="גרף התקדמות">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="#2a2a2a" />
          <text x={pad.l - 6} y={y(t) + 4} fill="#888" fontSize="11" textAnchor="end">{fmtKg(Math.round(t * 10) / 10)}</text>
        </g>
      ))}
      <path d={path} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" />
      {points.map((p, i) => (
        <circle key={i} cx={x(i)} cy={y(p.value)} r="4" fill="var(--accent)" />
      ))}
      <text x={x(0)} y={H - 6} fill="#888" fontSize="11" textAnchor="start">{fmtD(points[0].date)}</text>
      <text x={x(points.length - 1)} y={H - 6} fill="#888" fontSize="11" textAnchor="end">{fmtD(points[points.length - 1].date)}</text>
    </svg>
  )
}
