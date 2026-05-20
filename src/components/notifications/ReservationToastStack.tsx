import { useEffect } from 'react'
import { format, isToday, isTomorrow } from 'date-fns'
import { CalendarCheck } from 'lucide-react'
import type { ReservationSummary } from './notifications-store'

const TOAST_AUTO_DISMISS_MS = 10_000
const MAX_VISIBLE = 3

interface Props {
  toasts: ReservationSummary[]
  onAcknowledge: (reservationId: string) => void
}

function formatReservedAt(iso: string): string {
  const d = new Date(iso)
  const time = format(d, 'h:mm a')
  if (isToday(d)) return `Today ${time}`
  if (isTomorrow(d)) return `Tomorrow ${time}`
  return format(d, "MMM d, h:mm a")
}

function ReservationToast({
  reservation,
  onAcknowledge,
}: {
  reservation: ReservationSummary
  onAcknowledge: (reservationId: string) => void
}) {
  useEffect(() => {
    const id = window.setTimeout(
      () => onAcknowledge(reservation.reservationId),
      TOAST_AUTO_DISMISS_MS,
    )
    return () => window.clearTimeout(id)
  }, [reservation.reservationId, onAcknowledge])

  return (
    <button
      type="button"
      onClick={() => onAcknowledge(reservation.reservationId)}
      className="flex w-80 items-start gap-3 rounded-xl border border-[var(--color-border)] bg-white p-4 text-left shadow-lg transition hover:shadow-xl active:scale-[0.98]"
    >
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600">
        <CalendarCheck className="h-5 w-5" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-xs font-semibold uppercase tracking-wider text-blue-600">
          New reservation
        </div>
        <div className="mt-0.5 truncate font-medium">
          {reservation.customerName} · party of {reservation.partySize}
        </div>
        <div className="text-sm text-[var(--color-muted)]">
          {formatReservedAt(reservation.reservedAt)}
        </div>
      </div>
    </button>
  )
}

export function ReservationToastStack({ toasts, onAcknowledge }: Props) {
  if (toasts.length === 0) return null
  const visible = toasts.slice(0, MAX_VISIBLE)
  const hidden = toasts.length - visible.length

  return (
    <div className="pointer-events-none fixed bottom-6 right-6 z-40 flex flex-col items-end gap-3">
      {visible.map((r) => (
        <div key={r.reservationId} className="pointer-events-auto">
          <ReservationToast reservation={r} onAcknowledge={onAcknowledge} />
        </div>
      ))}
      {hidden > 0 && (
        <div className="pointer-events-none rounded-full bg-[var(--color-primary)] px-3 py-1 text-xs font-medium text-white shadow-md">
          +{hidden} more reservation{hidden === 1 ? '' : 's'}
        </div>
      )}
    </div>
  )
}
