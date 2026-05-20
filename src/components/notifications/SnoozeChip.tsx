import { useEffect, useState } from 'react'
import { BellOff, Clock } from 'lucide-react'
import { useNotifications } from './notifications-store'

function formatRemaining(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000))
  const mm = Math.floor(seconds / 60)
  const ss = seconds % 60
  return `${mm}:${ss.toString().padStart(2, '0')}`
}

/**
 * Sits next to SoundPill in the top bar. Hidden until sound is enabled.
 * When idle, offers a Snooze 5 min button. When snoozed, shows a live
 * countdown that doubles as an unsnooze button; auto-clears when the
 * timer expires.
 */
export function SnoozeChip() {
  const { soundEnabled, snoozedUntil, snooze, clearSnooze } = useNotifications()
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (snoozedUntil === null) return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [snoozedUntil])

  useEffect(() => {
    if (snoozedUntil !== null && now >= snoozedUntil) {
      clearSnooze()
    }
  }, [now, snoozedUntil, clearSnooze])

  if (!soundEnabled) return null

  if (snoozedUntil === null) {
    return (
      <button
        type="button"
        onClick={snooze}
        className="flex items-center gap-1.5 rounded-full bg-[var(--color-surface)] px-3 py-1.5 text-xs font-medium text-[var(--color-muted)] transition hover:bg-gray-200 hover:text-[var(--color-primary)]"
        title="Silence the chime for 5 minutes — orders still appear"
      >
        <Clock className="h-3.5 w-3.5" />
        Snooze 5m
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={clearSnooze}
      className="flex items-center gap-1.5 rounded-full bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-700 transition hover:bg-gray-200"
      title="Click to resume order alerts"
    >
      <BellOff className="h-3.5 w-3.5" />
      Snoozed {formatRemaining(snoozedUntil - now)}
    </button>
  )
}
