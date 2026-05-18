import { createFileRoute } from '@tanstack/react-router'
import { useAuth } from '@clerk/react'
import { useEffect, useState, useCallback } from 'react'
import { fetchMyRestaurants, fetchOrders, formatPrice, markOrderReady, type Order } from '#/lib/api'

const READY_BUTTON_STATUSES = new Set(['PENDING', 'CONFIRMED', 'PREPARING'])

export const Route = createFileRoute('/dashboard/orders')({
  component: OrdersSection,
})

const STATUS_TABS = ['ALL', 'PENDING', 'ASSIGNED', 'PICKED_UP', 'DELIVERED', 'CANCELLED'] as const
type StatusTab = (typeof STATUS_TABS)[number]

const STATUS_COLORS: Record<string, string> = {
  PENDING: 'bg-yellow-100 text-yellow-800',
  CONFIRMED: 'bg-blue-100 text-blue-800',
  PREPARING: 'bg-blue-100 text-blue-800',
  READY: 'bg-indigo-100 text-indigo-800',
  ASSIGNED: 'bg-purple-100 text-purple-800',
  PICKED_UP: 'bg-orange-100 text-orange-800',
  DELIVERED: 'bg-green-100 text-green-800',
  COMPLETED: 'bg-green-100 text-green-800',
  CANCELLED: 'bg-red-100 text-red-800',
  REFUNDED: 'bg-gray-100 text-gray-800',
}

function OrdersSection() {
  const { getToken } = useAuth()
  const [orders, setOrders] = useState<Order[]>([])
  const [restaurantId, setRestaurantId] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<StatusTab>('ALL')
  const [loading, setLoading] = useState(true)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [markingReady, setMarkingReady] = useState<string | null>(null)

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

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <p className="text-sm text-[var(--color-muted)]">Loading orders...</p>
      </div>
    )
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Header */}
      <div className="border-b border-[var(--color-border)] bg-white px-6 py-4">
        <h1 className="font-serif text-xl font-bold text-[var(--color-primary)]">Orders</h1>
        <p className="text-sm text-[var(--color-muted)]">{orders.length} order{orders.length !== 1 ? 's' : ''}</p>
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
            {tab === 'ALL' ? 'All' : tab.replace('_', ' ')}
          </button>
        ))}
      </div>

      {/* Order list */}
      <div className="flex-1 overflow-y-auto p-6">
        {orders.length === 0 ? (
          <div className="mt-20 text-center">
            <p className="text-sm text-[var(--color-muted)]">No orders yet.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {orders.map((order) => (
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
                      <span className="font-mono text-sm font-bold text-[var(--color-primary)]">
                        #{order.orderNumber}
                      </span>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_COLORS[order.status] ?? 'bg-gray-100 text-gray-800'}`}>
                        {order.status.replace('_', ' ')}
                      </span>
                      <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                        {order.type}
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
                      <p className="mb-2 text-xs font-semibold uppercase text-[var(--color-muted)]">Items</p>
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
                    </div>

                    {/* Driver assignment */}
                    {order.assignments.length > 0 && (
                      <div className="mt-4 border-t border-[var(--color-border)] pt-3">
                        <p className="mb-1 text-xs font-semibold uppercase text-[var(--color-muted)]">Driver</p>
                        {order.assignments
                          .filter((a) => a.status === 'ACCEPTED')
                          .map((a) => (
                            <p key={a.id} className="text-sm text-[var(--color-primary)]">
                              Assigned — {a.driver.phone}
                            </p>
                          ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
