import { useEffect } from 'react'

const FLASH_INTERVAL_MS = 1000

/**
 * When the tab is backgrounded and the count is non-zero, cycles
 * `document.title` between an attention-grabbing label and the original
 * title so the new-order count shows in the Safari tab strip. Restores the
 * original title on focus or unmount.
 */
export function useTabFlash(count: number): void {
  useEffect(() => {
    if (count <= 0) return
    if (typeof document === 'undefined') return

    const original = document.title
    let alt = false

    const tick = () => {
      if (!document.hidden) {
        document.title = original
        return
      }
      alt = !alt
      document.title = alt ? `(${count}) New order!` : original
    }

    const onVisibility = () => {
      if (!document.hidden) document.title = original
    }

    const intervalId = window.setInterval(tick, FLASH_INTERVAL_MS)
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      window.clearInterval(intervalId)
      document.removeEventListener('visibilitychange', onVisibility)
      document.title = original
    }
  }, [count])
}
