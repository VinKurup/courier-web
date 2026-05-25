import { createFileRoute } from '@tanstack/react-router'
import { useAuth } from '@clerk/react'
import { useEffect, useState, useCallback } from 'react'
import { fetchMyRestaurants, fetchOrders, formatPrice, markOrderReady, refundOrder, type Order } from '#/lib/api'
import { StatusPill } from '#/components/ui/StatusPill'
import { EmptyState } from '#/components/ui/EmptyState'
import { ORDER_STATUS, ORDER_TAB_LABEL } from '#/lib/status-labels'

const READY_BUTTON_STATUSES = new Set(['PENDING', 'CONFIRMED', 'PREPARING'])

export const Route = createFileRoute('/dashboard/orders')({
  component: OrdersSection,
})

const STATUS_TABS = ['ALL', 'PENDING', 'ASSIGNED', 'PICKED_UP', 'DELIVERED', 'CANCELLED'] as const
type StatusTab = (typeof STATUS_TABS)[number]

const ORDER_TYPE_LABEL: Record<string, string> = {
  PICKUP: 'Pickup',
  DELIVERY: 'Delivery',
  DINE_IN: 'Dine-in',
}

function OrdersSection() {
  const { getToken } = useAuth()
  const [orders, setOrders] = useState<Order[]>([])
  const [restaurantId, setRestaurantId] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<StatusTab>('ALL')
  const [loading, setLoading] = useState(true)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [markingReady, setMarkingReady] = useState<string | null>(null)
  const [refundTarget, setRefundTarget] = useState<Order | null>(null)

  const loadOrders = useCallback(async (restId: string, status?: string) => {
    const token = await getToken()
    if (!token) return
    const data = await fetchOrders(restId, token, status === 'ALL' ? undefined : status)
    setOrders(data)
  }, [getToken])

  useEffect(() => {
    ;(async () => {
      const token = await getToken()
      if (!token) return
      const restaurants = await fetchMyRestaurants(token)
      const restId = restaurants?.[0]?.id
      if (restId) {
        setRestaurantId(restId)
        await loadOrders(restId)
      }
      setLoading(false)
    })()
  }, [getToken, loadOrders])

  // Poll every 15s
  useEffect(() => {
    if (!restaurantId) return
    const interval = setInterval(() => {
      loadOrders(restaurantId, activeTab === 'ALL' ? undefined : activeTab)
    }, 15_000)
    return () => clearInterval(interval)
  }, [restaurantId, activeTab, loadOrders])

  const handleTabChange = (tab: StatusTab) => {
    setActiveTab(tab)
    if (restaurantId) {
      loadOrders(restaurantId, tab === 'ALL' ? undefined : tab)
    }
  }

  const handleMarkReady = async (orderId: string) => {
    const token = await getToken()
    if (!token) return
    setMarkingReady(orderId)
    try {
      const updated = await markOrderReady(orderId, token)
      setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, ...updated } : o)))
    } catch (err) {
      console.error('Failed to mark order ready', err)
      alert('Could not mark order ready. Please try again.')
    } finally {
      setMarkingReady(null)
    }
  }

  const handleRefunded = (updated: Order) => {
    setOrders((prev) => prev.map((o) => (o.id === updated.id ? { ...o, ...updated } : o)))
    setRefundTarget(null)
  }

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <p className="text-sm text-[var(--color-muted)]">Loading orders...</p>
      </div>
    )
  }

  const activeTabLabel = activeTab === 'ALL' ? 'orders' : ORDER_TAB_LABEL[activeTab].toLowerCase()

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Header */}
      <div className="border-b border-[var(--color-border)] bg-white px-6 py-5">
        <h1 className="font-serif text-2xl font-bold text-[var(--color-primary)]">Orders</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          {orders.length} {orders.length === 1 ? activeTabLabel.replace(/s$/, '') : activeTabLabel}
        </p>
      </div>

      {/* Status tabs */}
      <div className="flex gap-1 border-b border-[var(--color-border)] bg-white px-6 py-2">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab}
            onClick={() => handleTabChange(tab)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              activeTab === tab
                ? 'bg-[var(--color-primary)] text-white'
                : 'text-[var(--color-muted)] hover:bg-[var(--color-surface)]'
            }`}
          >
            {ORDER_TAB_LABEL[tab]}
          </button>
        ))}
      </div>

      {/* Order list */}
      <div className="flex-1 overflow-y-auto p-6">
        {orders.length === 0 ? (
          <EmptyState
            title="No orders yet"
            description="When customers place an order, it'll show up here."
          />
        ) : (
          <div className="space-y-3">
            {orders.map((order) => {
              const statusLabel = ORDER_STATUS[order.status]
              return (
              <div
                key={order.id}
                className="rounded-lg border border-[var(--color-border)] bg-white"
              >
                {/* Summary row */}
                <button
                  onClick={() => setExpanded(expanded === order.id ? null : order.id)}
                  className="flex w-full items-center gap-4 px-5 py-4 text-left"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-semibold text-[var(--color-primary)]">
                        Order {order.orderNumber}
                      </span>
                      {statusLabel && (
                        <StatusPill tone={statusLabel.tone}>{statusLabel.label}</StatusPill>
                      )}
                      <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                        {ORDER_TYPE_LABEL[order.type] ?? order.type}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-[var(--color-muted)]">
                      {order.customerName} — {new Date(order.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <span className="text-sm font-semibold text-[var(--color-primary)]">
                    {formatPrice(order.totalInCents)}
                  </span>
                  {order.type === 'PICKUP' && READY_BUTTON_STATUSES.has(order.status) && (
                    <span
                      role="button"
                      tabIndex={0}
                      onClick={(e) => {
                        e.stopPropagation()
                        if (markingReady !== order.id) handleMarkReady(order.id)
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          e.stopPropagation()
                          if (markingReady !== order.id) handleMarkReady(order.id)
                        }
                      }}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                        markingReady === order.id
                          ? 'cursor-wait bg-gray-100 text-gray-500'
                          : 'cursor-pointer bg-indigo-600 text-white hover:bg-indigo-700'
                      }`}
                    >
                      {markingReady === order.id ? 'Marking…' : 'Mark Ready'}
                    </span>
                  )}
                  <span className="text-xs text-[var(--color-muted)]">
                    {expanded === order.id ? '▲' : '▼'}
                  </span>
                </button>

                {/* Expanded details */}
                {expanded === order.id && (
                  <div className="border-t border-[var(--color-border)] px-5 py-4">
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <p className="font-medium text-[var(--color-primary)]">Customer</p>
                        <p className="text-[var(--color-muted)]">{order.customerName}</p>
                        <p className="text-[var(--color-muted)]">{order.customerPhone}</p>
                        {order.customerEmail && (
                          <p className="text-[var(--color-muted)]">{order.customerEmail}</p>
                        )}
                      </div>
                      {order.deliveryAddress && (
                        <div>
                          <p className="font-medium text-[var(--color-primary)]">Delivery</p>
                          <p className="text-[var(--color-muted)]">{order.deliveryAddress}</p>
                          {order.deliveryNotes && (
                            <p className="mt-1 text-xs italic text-[var(--color-muted)]">{order.deliveryNotes}</p>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Items */}
                    <div className="mt-4">
                      <p className="mb-2 text-xs font-medium text-[var(--color-muted)]">Items</p>
                      <div className="space-y-1">
                        {order.items.map((item) => (
                          <div key={item.id} className="flex justify-between text-sm">
                            <span className="text-[var(--color-primary)]">
                              {item.quantity}x {item.name}
                            </span>
                            <span className="text-[var(--color-muted)]">{formatPrice(item.totalInCents)}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Totals */}
                    <div className="mt-4 space-y-1 border-t border-[var(--color-border)] pt-3 text-sm">
                      <div className="flex justify-between text-[var(--color-muted)]">
                        <span>Subtotal</span>
                        <span>{formatPrice(order.subtotalInCents)}</span>
                      </div>
                      <div className="flex justify-between text-[var(--color-muted)]">
                        <span>Tax</span>
                        <span>{formatPrice(order.taxInCents)}</span>
                      </div>
                      {order.deliveryFeeInCents > 0 && (
                        <div className="flex justify-between text-[var(--color-muted)]">
                          <span>Delivery fee</span>
                          <span>{formatPrice(order.deliveryFeeInCents)}</span>
                        </div>
                      )}
                      {order.tipInCents > 0 && (
                        <div className="flex justify-between text-[var(--color-muted)]">
                          <span>Tip</span>
                          <span>{formatPrice(order.tipInCents)}</span>
                        </div>
                      )}
                      <div className="flex justify-between font-semibold text-[var(--color-primary)]">
                        <span>Total</span>
                        <span>{formatPrice(order.totalInCents)}</span>
                      </div>
                      {order.refundedInCents > 0 && (
                        <div className="flex justify-between text-red-600">
                          <span>Refunded</span>
                          <span>–{formatPrice(order.refundedInCents)}</span>
                        </div>
                      )}
                    </div>

                    {refundEligibility(order).canRefund && (
                      <div className="mt-4 flex items-center justify-between border-t border-[var(--color-border)] pt-3">
                        <p className="text-xs text-[var(--color-muted)]">
                          {order.refundedInCents > 0
                            ? `${formatPrice(order.totalInCents - order.refundedInCents)} remaining`
                            : 'Refunds to the customer’s card via Stripe.'}
                        </p>
                        <button
                          onClick={() => setRefundTarget(order)}
                          className="rounded-md border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 transition hover:bg-red-50"
                        >
                          {order.refundedInCents > 0 ? 'Refund more' : 'Refund'}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )})}
          </div>
        )}
      </div>

      {refundTarget && (
        <RefundModal order={refundTarget} onClose={() => setRefundTarget(null)} onRefunded={handleRefunded} />
      )}
    </div>
  )
}

/**
 * Whether an order can be refunded through Stripe, and how much is left.
 * Only ONLINE orders that captured (or were partially refunded) qualify —
 * IN_STORE orders were cash at the counter and are refunded the same way.
 */
function refundEligibility(order: Order): { canRefund: boolean; maxRefundable: number } {
  const maxRefundable = order.totalInCents - (order.refundedInCents ?? 0)
  const canRefund =
    order.paymentMethod === 'ONLINE' &&
    (order.paymentStatus === 'CAPTURED' || order.paymentStatus === 'PARTIALLY_REFUNDED') &&
    maxRefundable > 0
  return { canRefund, maxRefundable }
}

interface RefundModalProps {
  order: Order
  onClose: () => void
  onRefunded: (updated: Order) => void
}

function RefundModal({ order, onClose, onRefunded }: RefundModalProps) {
  const { getToken } = useAuth()
  const { maxRefundable } = refundEligibility(order)
  const [amountDollars, setAmountDollars] = useState((maxRefundable / 100).toFixed(2))
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const amountCents = Math.round((parseFloat(amountDollars) || 0) * 100)
  const isFull = amountCents === maxRefundable
  const valid = amountCents > 0 && amountCents <= maxRefundable

  const submit = async () => {
    if (!valid || submitting) return
    const token = await getToken()
    if (!token) return
    setSubmitting(true)
    setError(null)
    try {
      const updated = await refundOrder(order.id, token, {
        // Omit the amount on a full refund so the server refunds the exact
        // remaining balance (avoids a rounding mismatch on the cents).
        amountInCents: isFull ? undefined : amountCents,
        reason: reason.trim() || undefined,
      })
      onRefunded(updated)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Refund failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-lg bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="font-serif text-lg font-bold text-[var(--color-primary)]">
          Refund order {order.orderNumber}
        </h2>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          Up to {formatPrice(maxRefundable)} can be refunded to the customer’s card.
        </p>

        <label className="mt-4 block text-xs font-medium text-[var(--color-muted)]">Amount</label>
        <div className="mt-1 flex items-center gap-2">
          <span className="text-sm text-[var(--color-muted)]">$</span>
          <input
            type="number"
            min="0"
            step="0.01"
            inputMode="decimal"
            value={amountDollars}
            onChange={(e) => setAmountDollars(e.target.value)}
            className="w-32 rounded border border-[var(--color-border)] px-2 py-1.5 text-sm focus:border-[var(--color-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
          />
          {isFull && <span className="text-xs text-[var(--color-muted)]">Full refund</span>}
        </div>

        <label className="mt-4 block text-xs font-medium text-[var(--color-muted)]">
          Reason <span className="font-normal">(optional)</span>
        </label>
        <input
          type="text"
          maxLength={500}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. item out of stock"
          className="mt-1 w-full rounded border border-[var(--color-border)] px-2 py-1.5 text-sm focus:border-[var(--color-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
        />

        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

        <div className="mt-6 flex justify-end gap-2">
          <button
            onClick={onClose}
            disabled={submitting}
            className="rounded-md px-3 py-1.5 text-sm font-medium text-[var(--color-muted)] transition hover:bg-[var(--color-surface)] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={submit}
            disabled={!valid || submitting}
            className="rounded-md bg-red-600 px-4 py-1.5 text-sm font-medium text-white transition hover:bg-red-700 disabled:opacity-50"
          >
            {submitting ? 'Refunding…' : `Refund ${formatPrice(valid ? amountCents : 0)}`}
          </button>
        </div>
      </div>
    </div>
  )
}
