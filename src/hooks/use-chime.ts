import { useCallback, useEffect, useMemo, useRef } from 'react'

const LOOP_INTERVAL_MS = 1100
const CHIME_GAIN = 0.6

type AudioContextCtor = typeof AudioContext

function getAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null
  // Safari historically required `webkitAudioContext` — still present as a fallback.
  return (
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext ??
    null
  )
}

/**
 * Synthesizes a short two-note "ding" with an exponential envelope. Built
 * from oscillators at AudioContext.currentTime so multiple chimes can
 * overlap cleanly without buffer juggling.
 */
function scheduleChime(ctx: AudioContext): void {
  const now = ctx.currentTime
  const note = (freq: number, startOffset: number, durationS: number) => {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = freq
    osc.connect(gain).connect(ctx.destination)
    const t0 = now + startOffset
    gain.gain.setValueAtTime(0, t0)
    gain.gain.linearRampToValueAtTime(CHIME_GAIN, t0 + 0.015) // 15ms attack
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + durationS)
    osc.start(t0)
    osc.stop(t0 + durationS + 0.05)
  }
  note(880, 0, 0.25) // A5
  note(1318.5, 0.12, 0.35) // E6, slightly offset for a "ding-ding" feel
}

interface ChimeApi {
  /** Resume AudioContext (must be called inside a user gesture). */
  ensureResumed: () => Promise<void>
  /** Start looping the chime; idempotent. */
  playLoop: () => void
  /** Stop the loop and any pending tones. */
  stop: () => void
  /** Single chime — for reservations / lower-urgency events. */
  playOnce: () => void
  /** True once the AudioContext exists and is running. */
  isReady: () => boolean
}

/**
 * Lazy AudioContext + chime scheduling. The context is constructed on the
 * first ensureResumed() call so we don't trip Safari's autoplay block before
 * the operator's gesture.
 */
export function useChime(): ChimeApi {
  const ctxRef = useRef<AudioContext | null>(null)
  const intervalRef = useRef<number | null>(null)

  const ensureResumed = useCallback(async () => {
    if (!ctxRef.current) {
      const Ctor = getAudioContextCtor()
      if (!Ctor) return
      ctxRef.current = new Ctor()
    }
    if (ctxRef.current.state === 'suspended') {
      try {
        await ctxRef.current.resume()
      } catch {
        // Surfaces as isReady() === false; caller can re-prompt.
      }
    }
  }, [])

  const stop = useCallback(() => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current)
      intervalRef.current = null
    }
  }, [])

  const playLoop = useCallback(() => {
    const ctx = ctxRef.current
    if (!ctx || ctx.state !== 'running') return
    if (intervalRef.current !== null) return // already looping
    scheduleChime(ctx)
    intervalRef.current = window.setInterval(() => {
      const c = ctxRef.current
      if (!c || c.state !== 'running') {
        stop()
        return
      }
      scheduleChime(c)
    }, LOOP_INTERVAL_MS)
  }, [stop])

  const playOnce = useCallback(() => {
    const ctx = ctxRef.current
    if (!ctx || ctx.state !== 'running') return
    scheduleChime(ctx)
  }, [])

  const isReady = useCallback(() => ctxRef.current?.state === 'running', [])

  useEffect(() => stop, [stop])

  return useMemo<ChimeApi>(
    () => ({ ensureResumed, playLoop, stop, playOnce, isReady }),
    [ensureResumed, playLoop, stop, playOnce, isReady],
  )
}
