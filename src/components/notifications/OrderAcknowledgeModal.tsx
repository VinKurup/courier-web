import { useEffect, useState } from 'react'
import type { OrderSummary } from './notifications-store'

interface Props {
  order: OrderSummary
  queueDepth: number
  onAcknowledge: (orderId: string) => void
}

function formatRelative(iso: string, now: number): string {
  const ago = Math.max(0, now - new Date(iso).getTime())
  const seconds = Math.floor(ago / 1000)
  if (seconds < 60) return seconds <= 5 ? 'just now' : `${seconds}s ago`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  return `${Math.floor(minutes / 60)}h ago`
}

function formatDollars(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`
}

export function OrderAcknowledgeModal({ order, queueDepth, onAcknowledge }: Props) {
  // Tick once a second so the "Xs ago" label stays accurate while the modal sits open.
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])

  const more = queueDepth - 1

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="mx-4 w-full max-w-md rounded-2xl bg-white p-8 shadow-2xl">
        <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-[var(--color-primary)]">
          New order
        </div>
        <div className="mb-6 font-serif text-3xl font-bold">#{order.orderNumber}</div>

        <div className="mb-6 space-y-2 text-base">
          <div className="flex justify-between">
            <span className="text-[var(--color-muted)]">Customer</span>
            <span className="font-medium">{order.customerName}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--color-muted)]">Total</span>
            <span className="font-medium">{formatDollars(order.totalInCents)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--color-muted)]">Placed</span>
            <span className="font-medium">{formatRelative(order.createdAt, now)}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onAcknowledge(order.orderId)}
          className="w-full rounded-xl bg-[var(--color-primary)] py-4 text-lg font-semibold text-white shadow-md transition active:scale-[0.98]"
        >
          Acknowledge{more > 0 ? ` (+${more} more)` : ''}
        </button>
      </div>
    </div>
  )
}
