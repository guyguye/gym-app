import type { ChimeId } from '../types'

// Synthesized, gentle sounds via Web Audio. No audio files.
// On iOS 17+ the "ambient" audio session mixes with Spotify instead of pausing it.

let ctx: AudioContext | undefined

type AudioSessionNav = Navigator & { audioSession?: { type: string } }

function setAmbient() {
  const nav = navigator as AudioSessionNav
  try {
    if (nav.audioSession) nav.audioSession.type = 'ambient'
  } catch {
    /* unsupported */
  }
}

/** Call from a user gesture (e.g. "start workout") so iOS allows audio later. */
export function unlockAudio() {
  setAmbient()
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    ctx = new AC()
  }
  if (ctx.state === 'suspended') void ctx.resume()
  // play a silent blip to fully unlock on iOS
  const g = ctx.createGain()
  g.gain.value = 0
  const o = ctx.createOscillator()
  o.connect(g).connect(ctx.destination)
  o.start()
  o.stop(ctx.currentTime + 0.01)
}

function ensureCtx(): AudioContext | undefined {
  setAmbient()
  if (!ctx) {
    try {
      ctx = new AudioContext()
    } catch {
      return undefined
    }
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

/** One bell-like note: sine fundamental + soft overtones, smooth attack, long decay. */
function note(
  c: AudioContext,
  out: AudioNode,
  freq: number,
  at: number,
  { attack = 0.02, decay = 1.6, partials = [1, 2, 3], gains = [1, 0.25, 0.08] } = {},
) {
  const g = c.createGain()
  g.gain.setValueAtTime(0.0001, at)
  g.gain.exponentialRampToValueAtTime(1, at + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay)
  g.connect(out)
  partials.forEach((p, i) => {
    const o = c.createOscillator()
    const pg = c.createGain()
    o.type = 'sine'
    o.frequency.value = freq * p
    pg.gain.value = gains[i] ?? 0.05
    o.connect(pg).connect(g)
    o.start(at)
    o.stop(at + attack + decay + 0.05)
  })
}

export function playChime(id: ChimeId, volume: number) {
  const c = ensureCtx()
  if (!c) return
  const out = c.createGain()
  out.gain.value = 0.35 * volume
  out.connect(c.destination)
  const t = c.currentTime + 0.02
  switch (id) {
    case 'bell': // two rising notes, E5 → A5
      note(c, out, 659.25, t)
      note(c, out, 880, t + 0.22)
      break
    case 'soft': // slow, warm arpeggio C5 E5 G5
      note(c, out, 523.25, t, { attack: 0.08, decay: 1.4, gains: [1, 0.12, 0.03] })
      note(c, out, 659.25, t + 0.28, { attack: 0.08, decay: 1.4, gains: [1, 0.12, 0.03] })
      note(c, out, 783.99, t + 0.56, { attack: 0.08, decay: 1.8, gains: [1, 0.12, 0.03] })
      break
    case 'marimba': // short wooden-ish double tap
      note(c, out, 783.99, t, { attack: 0.005, decay: 0.45, partials: [1, 4], gains: [1, 0.15] })
      note(c, out, 1046.5, t + 0.15, { attack: 0.005, decay: 0.6, partials: [1, 4], gains: [1, 0.15] })
      break
  }
}

/** Subtle single tick: "10 seconds left". */
export function playTick(volume: number) {
  const c = ensureCtx()
  if (!c) return
  const out = c.createGain()
  out.gain.value = 0.18 * volume
  out.connect(c.destination)
  note(c, out, 1318.5, c.currentTime + 0.02, { attack: 0.005, decay: 0.18, partials: [1], gains: [1] })
}

export const CHIMES: { id: ChimeId; label: string }[] = [
  { id: 'bell', label: 'פעמון' },
  { id: 'soft', label: 'רך' },
  { id: 'marimba', label: 'מרימבה' },
]
