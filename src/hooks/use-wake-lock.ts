import { useEffect } from 'react'

/**
 * Holds a Screen Wake Lock while the tab is visible so the iPad doesn't
 * dim/sleep during a shift. Supported on iPad Safari 16.4+; no-op elsewhere.
 * Re-acquires automatically after the tab returns from background since the
 * browser releases locks while hidden.
 */
export function useWakeLock(): void {
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return

    let lock: WakeLockSentinel | null = null
    let cancelled = false

    const acquire = async () => {
      if (document.visibilityState !== 'visible') return
      if (lock !== null) return
      try {
        const next = await navigator.wakeLock.request('screen')
        if (cancelled) {
          await next.release().catch(() => {})
          return
        }
        lock = next
        // System may release the lock unprompted (battery saver, etc.).
        lock.addEventListener('release', () => {
          lock = null
        })
      } catch {
        // Permission denied / battery saver active — silent fallback.
      }
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void acquire()
    }

    document.addEventListener('visibilitychange', onVisibilityChange)
    void acquire()

    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisibilityChange)
      lock?.release().catch(() => {})
      lock = null
    }
  }, [])
}
