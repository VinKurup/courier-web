import { createFileRoute } from '@tanstack/react-router'
import { useAuth } from '@clerk/react'
import { useEffect, useState, useCallback } from 'react'
import {
  cancelOrder,
  fetchMyRestaurants,
  fetchOrders,
  formatPrice,
  markOrderPickedUp,
  markOrderReady,
  refundOrder,
  removeOrderItem,
  updateOrderItem,
  type Order,
  type OrderItem,
} from '#/lib/api'
import { StatusPill } from '#/components/ui/StatusPill'
import { EmptyState } from '#/components/ui/EmptyState'
import { ORDER_STATUS, ORDER_TAB_LABEL } from '#/lib/status-labels'

const READY_BUTTON_STATUSES = new Set(['PENDING', 'CONFIRMED', 'PREPARING'])
const CANCELLABLE_STATUSES = new Set(['PENDING', 'CONFIRMED', 'PREPARING', 'READY'])
const EDITABLE_STATUSES = new Set(['PENDING', 'CONFIRMED', 'PREPARING'])

// PICKED_UP is shared between pickup (customer took it) and delivery (driver
// took it). The central label assumes delivery; override for pickup orders.
function orderStatusLabel(order: Order) {
  if (order.type === 'PICKUP' && order.status === 'PICKED_UP') {
    return { label: 'Picked up', tone: 'success' as const }
  }
  return ORDER_STATUS[order.status]
}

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
  const [markingPickedUp, setMarkingPickedUp] = useState<string | null>(null)
  const [refundTarget, setRefundTarget] = useState<Order | null>(null)
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null)
  const [editItemTarget, setEditItemTarget] = useState<{ order: Order; item: OrderItem } | null>(null)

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

  const handleMarkPickedUp = async (orderId: string) => {
    const token = await getToken()
    if (!token) return
    setMarkingPickedUp(orderId)
    try {
      const updated = await markOrderPickedUp(orderId, token)
      setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, ...updated } : o)))
    } catch (err) {
      console.error('Failed to mark order picked up', err)
      alert('Could not mark order picked up. Please try again.')
    } finally {
      setMarkingPickedUp(null)
    }
  }

  const handleRefunded = (updated: Order) => {
    setOrders((prev) => prev.map((o) => (o.id === updated.id ? { ...o, ...updated } : o)))
    setRefundTarget(null)
  }

  const handleCancelled = (updated: Order) => {
    setOrders((prev) => prev.map((o) => (o.id === updated.id ? { ...o, ...updated } : o)))
    setCancelTarget(null)
  }

  const handleItemEdited = (updated: Order) => {
    setOrders((prev) => prev.map((o) => (o.id === updated.id ? { ...o, ...updated } : o)))
    setEditItemTarget(null)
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
              const statusLabel = orderStatusLabel(order)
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
                  {order.type === 'PICKUP' && order.status === 'READY' && (
                    <span
                      role="button"
                      tabIndex={0}
                      onClick={(e) => {
                        e.stopPropagation()
                        if (markingPickedUp !== order.id) handleMarkPickedUp(order.id)
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          e.stopPropagation()
                          if (markingPickedUp !== order.id) handleMarkPickedUp(order.id)
                        }
                      }}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                        markingPickedUp === order.id
                          ? 'cursor-wait bg-gray-100 text-gray-500'
                          : 'cursor-pointer bg-emerald-600 text-white hover:bg-emerald-700'
                      }`}
                    >
                      {markingPickedUp === order.id ? 'Closing…' : 'Mark Picked Up'}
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
                          <div key={item.id} className="flex items-start justify-between gap-3 text-sm">
                            <div className="min-w-0 flex-1">
                              <span className="text-[var(--color-primary)]">
                                {item.quantity}x {item.name}
                              </span>
                              {item.notes && (
                                <p className="text-xs italic text-[var(--color-muted)]">{item.notes}</p>
                              )}
                            </div>
                            <span className="text-[var(--color-muted)]">{formatPrice(item.totalInCents)}</span>
                            {EDITABLE_STATUSES.has(order.status) && (
                              <button
                                onClick={() => setEditItemTarget({ order, item })}
                                className="rounded border border-[var(--color-border)] px-2 py-0.5 text-xs text-[var(--color-muted)] transition hover:bg-[var(--color-surface)]"
                              >
                                Edit
                              </button>
                            )}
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

                    {(refundEligibility(order).canRefund || CANCELLABLE_STATUSES.has(order.status)) && (
                      <div className="mt-4 flex items-center justify-between gap-3 border-t border-[var(--color-border)] pt-3">
                        <p className="text-xs text-[var(--color-muted)]">
                          {order.refundedInCents > 0
                            ? `${formatPrice(order.totalInCents - order.refundedInCents)} remaining`
                            : refundEligibility(order).canRefund
                              ? 'Refunds to the customer’s card via Stripe.'
                              : 'Cancel coordinates with the courier and notifies the customer.'}
                        </p>
                        <div className="flex gap-2">
                          {CANCELLABLE_STATUSES.has(order.status) && (
                            <button
                              onClick={() => setCancelTarget(order)}
                              className="rounded-md border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 transition hover:bg-red-50"
                            >
                              Cancel order
                            </button>
                          )}
                          {refundEligibility(order).canRefund && (
                            <button
                              onClick={() => setRefundTarget(order)}
                              className="rounded-md border border-[var(--color-border)] px-3 py-1.5 text-xs font-medium text-[var(--color-muted)] transition hover:bg-[var(--color-surface)]"
                            >
                              {order.refundedInCents > 0 ? 'Refund more' : 'Refund only'}
                            </button>
                          )}
                        </div>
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

      {cancelTarget && (
        <CancelModal order={cancelTarget} onClose={() => setCancelTarget(null)} onCancelled={handleCancelled} />
      )}

      {editItemTarget && (
        <ItemEditModal
          order={editItemTarget.order}
          item={editItemTarget.item}
          onClose={() => setEditItemTarget(null)}
          onUpdated={handleItemEdited}
        />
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

interface CancelModalProps {
  order: Order
  onClose: () => void
  onCancelled: (updated: Order) => void
}

function CancelModal({ order, onClose, onCancelled }: CancelModalProps) {
  const { getToken } = useAuth()
  const { canRefund, maxRefundable } = refundEligibility(order)
  // Default to a full refund when the order is refundable; otherwise force
  // 'none' (IN_STORE or not-yet-captured orders have nothing to refund).
  const [refundMode, setRefundMode] = useState<'full' | 'partial' | 'none'>(
    canRefund ? 'full' : 'none',
  )
  const [partialDollars, setPartialDollars] = useState((maxRefundable / 100).toFixed(2))
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const partialCents = Math.round((parseFloat(partialDollars) || 0) * 100)
  const partialValid = refundMode !== 'partial' || (partialCents > 0 && partialCents <= maxRefundable)
  const reasonValid = reason.trim().length > 0
  const valid = reasonValid && partialValid

  const submit = async () => {
    if (!valid || submitting) return
    const token = await getToken()
    if (!token) return
    setSubmitting(true)
    setError(null)
    try {
      const updated = await cancelOrder(order.id, token, {
        reason: reason.trim(),
        refundMode,
        refundAmountInCents: refundMode === 'partial' ? partialCents : undefined,
      })
      onCancelled(updated)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cancel failed')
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
          Cancel order {order.orderNumber}
        </h2>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          {order.courierExternalId
            ? 'The courier will be told to stop. If a driver already grabbed the food, the cancel will fail.'
            : 'The customer will be emailed that their order is cancelled.'}
        </p>

        <label className="mt-4 block text-xs font-medium text-[var(--color-muted)]">
          Reason <span className="text-red-600">*</span>
        </label>
        <input
          type="text"
          maxLength={500}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. customer called to cancel"
          className="mt-1 w-full rounded border border-[var(--color-border)] px-2 py-1.5 text-sm focus:border-[var(--color-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
        />

        {canRefund ? (
          <>
            <p className="mt-4 text-xs font-medium text-[var(--color-muted)]">Refund</p>
            <div className="mt-1 space-y-1.5">
              {(['full', 'partial', 'none'] as const).map((mode) => (
                <label key={mode} className="flex items-center gap-2 text-sm text-[var(--color-primary)]">
                  <input
                    type="radio"
                    name="refundMode"
                    value={mode}
                    checked={refundMode === mode}
                    onChange={() => setRefundMode(mode)}
                  />
                  {mode === 'full' && `Full refund (${formatPrice(maxRefundable)})`}
                  {mode === 'partial' && 'Partial refund'}
                  {mode === 'none' && 'No refund'}
                </label>
              ))}
            </div>
            {refundMode === 'partial' && (
              <div className="mt-2 flex items-center gap-2 pl-6">
                <span className="text-sm text-[var(--color-muted)]">$</span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  value={partialDollars}
                  onChange={(e) => setPartialDollars(e.target.value)}
                  className="w-28 rounded border border-[var(--color-border)] px-2 py-1.5 text-sm focus:border-[var(--color-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
                />
                <span className="text-xs text-[var(--color-muted)]">
                  max {formatPrice(maxRefundable)}
                </span>
              </div>
            )}
          </>
        ) : (
          <p className="mt-4 text-xs text-[var(--color-muted)]">
            No Stripe refund available ({order.paymentMethod === 'IN_STORE' ? 'paid in store' : 'not captured'}). Cancel proceeds without touching payment.
          </p>
        )}

        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

        <div className="mt-6 flex justify-end gap-2">
          <button
            onClick={onClose}
            disabled={submitting}
            className="rounded-md px-3 py-1.5 text-sm font-medium text-[var(--color-muted)] transition hover:bg-[var(--color-surface)] disabled:opacity-50"
          >
            Keep order
          </button>
          <button
            onClick={submit}
            disabled={!valid || submitting}
            className="rounded-md bg-red-600 px-4 py-1.5 text-sm font-medium text-white transition hover:bg-red-700 disabled:opacity-50"
          >
            {submitting ? 'Cancelling…' : 'Cancel order'}
          </button>
        </div>
      </div>
    </div>
  )
}

interface ItemEditModalProps {
  order: Order
  item: OrderItem
  onClose: () => void
  onUpdated: (updated: Order) => void
}

function ItemEditModal({ order, item, onClose, onUpdated }: ItemEditModalProps) {
  const { getToken } = useAuth()
  const { canRefund } = refundEligibility(order)
  const [quantity, setQuantity] = useState(item.quantity)
  const [notes, setNotes] = useState(item.notes ?? '')
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState<'save' | 'remove' | null>(null)
  const [error, setError] = useState<string | null>(null)

  const qtyChanged = quantity !== item.quantity
  const notesChanged = (notes || null) !== (item.notes ?? null)
  const reasonValid = reason.trim().length > 0
  const hasChanges = qtyChanged || notesChanged

  // Quantity reduction refund preview, in cents (subtotal only — backend
  // also refunds proportional tax; we show subtotal here to keep math simple
  // and conservative for the operator).
  const reducedBy = Math.max(0, item.quantity - quantity)
  const subtotalRefundPreview = reducedBy * item.unitPriceInCents
  const removeRefundPreview = item.totalInCents

  const submitEdit = async () => {
    if (!reasonValid || !hasChanges || submitting) return
    const token = await getToken()
    if (!token) return
    setSubmitting('save')
    setError(null)
    try {
      const updated = await updateOrderItem(order.id, item.id, token, {
        quantity: qtyChanged ? quantity : undefined,
        notes: notesChanged ? (notes.trim() || null) : undefined,
        reason: reason.trim(),
      })
      onUpdated(updated)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed')
    } finally {
      setSubmitting(null)
    }
  }

  const submitRemove = async () => {
    if (!reasonValid || submitting) return
    const token = await getToken()
    if (!token) return
    setSubmitting('remove')
    setError(null)
    try {
      const updated = await removeOrderItem(order.id, item.id, token, { reason: reason.trim() })
      onUpdated(updated)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Remove failed')
    } finally {
      setSubmitting(null)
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
          Edit {item.name}
        </h2>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          Order {order.orderNumber} · current line {formatPrice(item.totalInCents)}
        </p>

        <label className="mt-4 block text-xs font-medium text-[var(--color-muted)]">Quantity</label>
        <div className="mt-1 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            disabled={quantity <= 1}
            className="h-7 w-7 rounded border border-[var(--color-border)] text-sm text-[var(--color-muted)] transition hover:bg-[var(--color-surface)] disabled:opacity-40"
          >
            −
          </button>
          <span className="w-8 text-center text-sm text-[var(--color-primary)]">{quantity}</span>
          <button
            type="button"
            onClick={() => setQuantity((q) => Math.min(item.quantity, q + 1))}
            disabled={quantity >= item.quantity}
            className="h-7 w-7 rounded border border-[var(--color-border)] text-sm text-[var(--color-muted)] transition hover:bg-[var(--color-surface)] disabled:opacity-40"
            title={quantity >= item.quantity ? 'Increases require a new order' : ''}
          >
            +
          </button>
          {reducedBy > 0 && (
            <span className="text-xs text-[var(--color-muted)]">
              Refund ~{formatPrice(subtotalRefundPreview)}
              {!canRefund && ' (no Stripe refund — handle in store)'}
            </span>
          )}
        </div>

        <label className="mt-4 block text-xs font-medium text-[var(--color-muted)]">Notes</label>
        <textarea
          maxLength={1000}
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="e.g. hold the onions"
          className="mt-1 w-full rounded border border-[var(--color-border)] px-2 py-1.5 text-sm focus:border-[var(--color-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
        />

        <label className="mt-4 block text-xs font-medium text-[var(--color-muted)]">
          Reason <span className="text-red-600">*</span>
        </label>
        <input
          type="text"
          maxLength={500}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. customer asked over phone"
          className="mt-1 w-full rounded border border-[var(--color-border)] px-2 py-1.5 text-sm focus:border-[var(--color-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
        />

        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

        <div className="mt-6 flex items-center justify-between gap-2">
          <button
            onClick={submitRemove}
            disabled={!reasonValid || submitting !== null}
            className="rounded-md px-3 py-1.5 text-xs font-medium text-red-600 transition hover:bg-red-50 disabled:opacity-40"
            title={canRefund ? `Refund ${formatPrice(removeRefundPreview)}` : 'Item removed; refund handled in store'}
          >
            {submitting === 'remove' ? 'Removing…' : 'Remove item'}
          </button>
          <div className="flex gap-2">
            <button
              onClick={onClose}
              disabled={submitting !== null}
              className="rounded-md px-3 py-1.5 text-sm font-medium text-[var(--color-muted)] transition hover:bg-[var(--color-surface)] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              onClick={submitEdit}
              disabled={!reasonValid || !hasChanges || submitting !== null}
              className="rounded-md bg-[var(--color-primary)] px-4 py-1.5 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-50"
            >
              {submitting === 'save' ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
