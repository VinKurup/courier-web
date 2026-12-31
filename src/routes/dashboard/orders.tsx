import { createFileRoute } from '@tanstack/react-router'
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useAuth } from '@clerk/react'
import {
  cancelOrder,
  fetchMyRestaurants,
  fetchOrderEvents,
  fetchOrderHistory,
  fetchTodayOrders,
  formatPrice,
  markOrderPickedUp,
  markOrderReady,
  refundOrder,
  removeOrderItem,
  rewardItemId,
  updateOrderItem,
  type Order,
  type OrderEventRow,
  type OrderHistoryPage,
  type OrderItem,
  type Restaurant,
} from '#/lib/api'
import { EmptyState } from '#/components/ui/EmptyState'
import { ORDER_STATUS } from '#/lib/status-labels'
import { getSocket } from '#/lib/socket'
import { printReceipt } from '#/lib/print-receipt'

const READY_BUTTON_STATUSES = new Set(['PENDING', 'CONFIRMED', 'PREPARING'])
const CANCELLABLE_STATUSES = new Set(['PENDING', 'CONFIRMED', 'PREPARING', 'READY'])
const EDITABLE_STATUSES = new Set(['PENDING', 'CONFIRMED', 'PREPARING'])

// Type-aware terminal: pickup/dine-in end at PICKED_UP, delivery at DELIVERED.
const PICKUP_TERMINAL_STATUSES = new Set(['PICKED_UP', 'DELIVERED', 'CANCELLED', 'REFUNDED'])
const DELIVERY_TERMINAL_STATUSES = new Set(['DELIVERED', 'CANCELLED', 'REFUNDED'])

function isOrderTerminal(order: Order): boolean {
  return order.type === 'DELIVERY'
    ? DELIVERY_TERMINAL_STATUSES.has(order.status)
    : PICKUP_TERMINAL_STATUSES.has(order.status)
}

const ORDER_TYPE_LABEL: Record<string, string> = {
  PICKUP: 'Pickup',
  DELIVERY: 'Delivery',
  DINE_IN: 'Dine-in',
}

// PICKED_UP is shared between pickup ("customer took it") and delivery
// ("driver in transit"). The central label assumes delivery; override for
// pickup/dine-in so a closed-out pickup doesn't read "Out for delivery".
function orderStatusLabel(order: Order) {
  if (order.type !== 'DELIVERY' && order.status === 'PICKED_UP') {
    return { label: 'Picked up', tone: 'success' as const }
  }
  return ORDER_STATUS[order.status]
}

export const Route = createFileRoute('/dashboard/orders')({
  component: OrdersSection,
})

type Tab = 'today' | 'history'

function OrdersSection() {
  const { getToken } = useAuth()
  const queryClient = useQueryClient()

  const [tab, setTab] = useState<Tab>('today')
  const [expanded, setExpanded] = useState<string | null>(null)
  const [markingReady, setMarkingReady] = useState<string | null>(null)
  const [markingPickedUp, setMarkingPickedUp] = useState<string | null>(null)
  const [refundTarget, setRefundTarget] = useState<Order | null>(null)
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null)
  const [editItemTarget, setEditItemTarget] = useState<{ order: Order; item: OrderItem } | null>(null)

  const { data: restaurants, isLoading: loadingRestaurants } = useQuery({
    queryKey: ['my-restaurants'],
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return fetchMyRestaurants(token)
    },
    staleTime: 5 * 60 * 1000,
  })
  const restaurant = restaurants?.[0]
  const restaurantId = restaurant?.id

  // Live channel: any of these events means today's queue may have changed.
  // We invalidate, React Query refetches once. The 30s refetchInterval on the
  // Today query is the belt-and-suspenders backup for missed sockets.
  useEffect(() => {
    if (!restaurantId) return
    const socket = getSocket(() => getToken())
    const invalidateToday = () => {
      queryClient.invalidateQueries({ queryKey: ['orders-today', restaurantId] })
    }
    socket.on('order:new', invalidateToday)
    socket.on('order:acked', invalidateToday)
    socket.on('order:cancelled', invalidateToday)
    socket.on('order:status', invalidateToday)
    if (!socket.connected) socket.connect()
    return () => {
      socket.off('order:new', invalidateToday)
      socket.off('order:acked', invalidateToday)
      socket.off('order:cancelled', invalidateToday)
      socket.off('order:status', invalidateToday)
    }
  }, [restaurantId, getToken, queryClient])

  // Patch a mutated order into every cached query that might be showing it.
  const patchOrderInCaches = (updated: Order) => {
    queryClient.setQueriesData<Order[] | undefined>(
      { queryKey: ['orders-today', restaurantId] },
      (prev) => prev?.map((o) => (o.id === updated.id ? { ...o, ...updated } : o)),
    )
    queryClient.setQueriesData<{ pages: OrderHistoryPage[]; pageParams: unknown[] } | undefined>(
      { queryKey: ['orders-history', restaurantId] },
      (prev) =>
        prev
          ? {
              ...prev,
              pages: prev.pages.map((p) => ({
                ...p,
                items: p.items.map((o) => (o.id === updated.id ? { ...o, ...updated } : o)),
              })),
            }
          : prev,
    )
  }

  const handleMarkReady = async (orderId: string) => {
    const token = await getToken()
    if (!token) return
    setMarkingReady(orderId)
    try {
      const updated = await markOrderReady(orderId, token)
      patchOrderInCaches(updated)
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
      patchOrderInCaches(updated)
    } catch (err) {
      console.error('Failed to mark order picked up', err)
      alert('Could not mark order picked up. Please try again.')
    } finally {
      setMarkingPickedUp(null)
    }
  }

  const handleRefunded = (updated: Order) => {
    patchOrderInCaches(updated)
    setRefundTarget(null)
  }
  const handleCancelled = (updated: Order) => {
    patchOrderInCaches(updated)
    setCancelTarget(null)
  }
  const handleItemEdited = (updated: Order) => {
    patchOrderInCaches(updated)
    setEditItemTarget(null)
  }

  if (loadingRestaurants) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <p className="text-sm text-[var(--color-muted)]">Loading…</p>
      </div>
    )
  }

  if (!restaurant) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <EmptyState title="No restaurant" description="Set up a restaurant to start receiving orders." />
      </div>
    )
  }

  const renderCard = (order: Order, dimmed?: boolean) => (
    <OrderCard
      key={order.id}
      order={order}
      restaurant={restaurant}
      dimmed={dimmed}
      expanded={expanded === order.id}
      onToggleExpand={() => setExpanded(expanded === order.id ? null : order.id)}
      busy={
        markingReady === order.id ? 'markReady' : markingPickedUp === order.id ? 'markPickedUp' : null
      }
      onMarkReady={() => handleMarkReady(order.id)}
      onMarkPickedUp={() => handleMarkPickedUp(order.id)}
      onCancel={() => setCancelTarget(order)}
      onRefund={() => setRefundTarget(order)}
      onEditItem={(item) => setEditItemTarget({ order, item })}
    />
  )

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Header */}
      <div className="border-b border-[var(--color-border)] bg-white px-6 py-5">
        <h1 className="font-serif text-2xl font-bold text-[var(--color-primary)]">Orders</h1>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-[var(--color-border)] bg-white px-6 py-2">
        {(['today', 'history'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              tab === t
                ? 'bg-[var(--color-primary)] text-white'
                : 'text-[var(--color-muted)] hover:bg-[var(--color-surface)]'
            }`}
          >
            {t === 'today' ? 'Today' : 'History'}
          </button>
        ))}
      </div>

      {tab === 'today' ? (
        <TodayPanel restaurant={restaurant} renderCard={renderCard} />
      ) : (
        <HistoryPanel restaurantId={restaurant.id} timezone={restaurant.timezone} renderCard={renderCard} />
      )}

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

// ─── Today / History panels ───────────────────────────────────────────────

interface PanelProps {
  restaurantId: string
  renderCard: (order: Order, dimmed?: boolean) => ReactNode
}

function TodayPanel({ restaurant, renderCard }: { restaurant: Restaurant; renderCard: PanelProps['renderCard'] }) {
  const { getToken } = useAuth()
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['orders-today', restaurant.id],
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return fetchTodayOrders(restaurant.id, token)
    },
    refetchInterval: 30_000,
    staleTime: 0,
  })

  useAutoPrint(data, restaurant)

  if (isLoading) return <SkeletonRows />
  if (isError) {
    return <RetryState message="Couldn't load today's orders." onRetry={() => refetch()} />
  }

  const orders = data ?? []

  // Backend already returns in the right order (in-flight first, then
  // terminal-today). Split into two visual sections.
  const inFlight: Order[] = []
  const finished: Order[] = []
  for (const o of orders) {
    if (isOrderTerminal(o)) finished.push(o)
    else inFlight.push(o)
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div className="flex items-center justify-end border-b border-[var(--color-border)] bg-white px-6 py-2">
        <AutoPrintToggle />
      </div>
      <div className="flex-1 overflow-y-auto p-6">
        {orders.length === 0 ? (
          <EmptyState
            title="No orders yet today"
            description="They'll appear here the moment one comes in."
          />
        ) : (
          <>
            <div className="space-y-3">{inFlight.map((o) => renderCard(o))}</div>
            {finished.length > 0 && (
              <>
                <div className="my-5 flex items-center gap-3">
                  <span className="h-px flex-1 bg-[var(--color-border)]" />
                  <span className="text-xs font-medium uppercase tracking-wide text-[var(--color-muted)]">
                    Earlier today
                  </span>
                  <span className="h-px flex-1 bg-[var(--color-border)]" />
                </div>
                <div className="space-y-3">{finished.map((o) => renderCard(o, true))}</div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  )
}

const AUTO_PRINT_KEY = 'rytable:autoPrintReceipts'

function readAutoPrint(): boolean {
  try {
    return localStorage.getItem(AUTO_PRINT_KEY) === '1'
  } catch {
    return false
  }
}

/**
 * Auto-print each new order once as it lands in today's queue. Driven off the
 * same query the socket already invalidates — no separate event wiring.
 *
 * Two guards keep it from surprising the operator: every order id is recorded
 * as "seen" the first time it appears regardless of the toggle, and the very
 * first load is never printed. So flipping auto-print on never dumps the
 * existing backlog — only orders that arrive *after* it's on get printed.
 */
function useAutoPrint(orders: Order[] | undefined, restaurant: Restaurant) {
  const seenRef = useRef<Set<string>>(new Set())
  const primedRef = useRef(false)

  useEffect(() => {
    if (!orders) return
    const firstLoad = !primedRef.current
    primedRef.current = true
    const autoPrint = readAutoPrint()
    for (const order of orders) {
      if (seenRef.current.has(order.id)) continue
      seenRef.current.add(order.id)
      if (!firstLoad && autoPrint) printReceipt(order, restaurant)
    }
  }, [orders, restaurant])
}

function AutoPrintToggle() {
  const [on, setOn] = useState(readAutoPrint)

  const toggle = () => {
    setOn((prev) => {
      const next = !prev
      try {
        localStorage.setItem(AUTO_PRINT_KEY, next ? '1' : '0')
      } catch {
        /* private mode — toggle still works for this session */
      }
      return next
    })
  }

  return (
    <button
      onClick={toggle}
      role="switch"
      aria-checked={on}
      className="flex items-center gap-2 text-xs font-medium text-[var(--color-muted)]"
      title="Print a receipt automatically when a new order arrives"
    >
      <span
        aria-hidden="true"
        className={`relative inline-block h-4 w-7 rounded-full transition ${
          on ? 'bg-emerald-500' : 'bg-gray-300'
        }`}
      >
        <span
          className={`absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all ${
            on ? 'left-3.5' : 'left-0.5'
          }`}
        />
      </span>
      Auto-print new orders
    </button>
  )
}

function HistoryPanel({
  restaurantId,
  timezone,
  renderCard,
}: PanelProps & { timezone: string }) {
  const { getToken } = useAuth()
  const { data, isLoading, isError, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } =
    useInfiniteQuery({
      queryKey: ['orders-history', restaurantId],
      queryFn: async ({ pageParam }) => {
        const token = await getToken()
        if (!token) throw new Error('Not authenticated')
        return fetchOrderHistory(restaurantId, token, { cursor: pageParam })
      },
      initialPageParam: undefined as string | undefined,
      getNextPageParam: (last) => last.nextCursor ?? undefined,
    })

  if (isLoading) return <SkeletonRows />
  if (isError) {
    return <RetryState message="Couldn't load order history." onRetry={() => refetch()} />
  }

  const allOrders = data?.pages.flatMap((p) => p.items) ?? []
  if (allOrders.length === 0) {
    return (
      <div className="flex-1 overflow-y-auto p-6">
        <EmptyState title="No earlier orders" description="Orders from before today appear here." />
      </div>
    )
  }

  const groups = groupOrdersByDay(allOrders, timezone)

  return (
    <div className="flex-1 overflow-y-auto p-6">
      <div className="space-y-6">
        {groups.map((group) => (
          <section key={group.dayKey}>
            <h2 className="mb-3 text-sm font-semibold text-[var(--color-muted)]">{group.dayLabel}</h2>
            <div className="space-y-3">{group.items.map((o) => renderCard(o))}</div>
          </section>
        ))}
        {hasNextPage && (
          <div className="flex justify-center pt-2">
            <button
              onClick={() => fetchNextPage()}
              disabled={isFetchingNextPage}
              className="rounded-md border border-[var(--color-border)] px-4 py-1.5 text-sm font-medium text-[var(--color-primary)] transition hover:bg-[var(--color-surface)] disabled:opacity-50"
            >
              {isFetchingNextPage ? 'Loading more…' : 'Load more'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

interface DayGroup {
  dayKey: string
  dayLabel: string
  items: Order[]
}

// Day-groups are computed in the restaurant's timezone — matches the backend
// `todayStart` rule, so a 11pm-local order in Vancouver doesn't land in
// "tomorrow" for an operator looking at the page from somewhere else.
function groupOrdersByDay(orders: Order[], timezone: string): DayGroup[] {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
  const map = new Map<string, Order[]>()
  for (const o of orders) {
    const ymd = fmt.format(new Date(o.createdAt))
    if (!map.has(ymd)) map.set(ymd, [])
    map.get(ymd)!.push(o)
  }
  const sorted = Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]))
  const today = fmt.format(new Date())
  const yesterday = fmt.format(new Date(Date.now() - 24 * 60 * 60 * 1000))
  return sorted.map(([ymd, items]) => ({
    dayKey: ymd,
    dayLabel: humanDayLabel(ymd, today, yesterday),
    items,
  }))
}

function humanDayLabel(ymd: string, today: string, yesterday: string): string {
  if (ymd === today) return 'Today'
  if (ymd === yesterday) return 'Yesterday'
  // Parse as noon to dodge timezone slop on the display side. The day group
  // itself was already computed in restaurant tz; this label is just prose.
  const date = new Date(`${ymd}T12:00:00`)
  return date.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })
}

function SkeletonRows() {
  return (
    <div className="flex-1 overflow-y-auto p-6">
      <div className="space-y-3" aria-busy="true" aria-live="polite">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-16 animate-pulse rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]"
          />
        ))}
      </div>
    </div>
  )
}

function RetryState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6">
      <p className="text-sm text-red-600">{message}</p>
      <button
        onClick={onRetry}
        className="rounded-md border border-[var(--color-border)] px-3 py-1.5 text-sm font-medium text-[var(--color-primary)] transition hover:bg-[var(--color-surface)]"
      >
        Retry
      </button>
    </div>
  )
}

// ─── Order card (shared between tabs) ─────────────────────────────────────

function formatRelativeTime(iso: string, now: number): string {
  const diffSec = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000))
  if (diffSec < 60) return 'just now'
  const diffMin = Math.round(diffSec / 60)
  if (diffMin < 60) return `${diffMin} min ago`
  const diffHr = Math.round(diffMin / 60)
  if (diffHr < 24) return `${diffHr} hr ago`
  const diffDay = Math.round(diffHr / 24)
  return `${diffDay} day${diffDay === 1 ? '' : 's'} ago`
}

function formatItemsSummary(items: OrderItem[]): string {
  if (items.length === 0) return ''
  const formatted = items.map((it) =>
    it.quantity > 1 ? `${it.quantity}× ${it.name}` : it.name,
  )
  if (formatted.length <= 3) return formatted.join(', ')
  return `${formatted.slice(0, 2).join(', ')}, +${formatted.length - 2} more`
}

function statusDotClass(tone: string | undefined): string {
  switch (tone) {
    case 'warning': return 'bg-amber-500'
    case 'info': return 'bg-sky-500'
    case 'success': return 'bg-emerald-500'
    case 'danger': return 'bg-red-500'
    default: return 'bg-gray-400'
  }
}

// Ticks once a minute so "2 min ago" stays accurate without waiting for the
// next order-list refetch. One interval per card is fine — a busy shift is
// dozens of cards, not thousands.
function useNow(intervalMs = 60_000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])
  return now
}

interface OrderCardProps {
  order: Order
  restaurant: Restaurant
  expanded: boolean
  dimmed?: boolean
  busy: 'markReady' | 'markPickedUp' | null
  onToggleExpand: () => void
  onMarkReady: () => void
  onMarkPickedUp: () => void
  onCancel: () => void
  onRefund: () => void
  onEditItem: (item: OrderItem) => void
}

function OrderCard({
  order,
  restaurant,
  expanded,
  dimmed,
  busy,
  onToggleExpand,
  onMarkReady,
  onMarkPickedUp,
  onCancel,
  onRefund,
  onEditItem,
}: OrderCardProps) {
  const statusLabel = orderStatusLabel(order)
  // Orders on the restaurant's POS (acceptBy is set) can only be cancelled here.
  const onPos = !!order.acceptBy
  const showMarkReady = order.type === 'PICKUP' && READY_BUTTON_STATUSES.has(order.status) && !onPos
  const showMarkPickedUp = order.type === 'PICKUP' && order.status === 'READY' && !onPos
  const canCancel = CANCELLABLE_STATUSES.has(order.status)
  const canRefund = refundEligibility(order).canRefund
  const canEditItems = EDITABLE_STATUSES.has(order.status) && !onPos

  const now = useNow()
  const itemsSummary = formatItemsSummary(order.items)
  // Loyalty redemption: the platform adds the reward as a $0 line and leaves the
  // dollar total untouched, so without these cues a $0 item looks like a bug.
  const pointsSpent = order.loyaltyPointsSpent ?? 0
  const redeemed = pointsSpent > 0
  const rewardLineId = rewardItemId(order)
  const ageMin = (now - new Date(order.createdAt).getTime()) / 60_000
  const needsAction = READY_BUTTON_STATUSES.has(order.status)
  // Ambient urgency — only on orders the owner still has to act on.
  const urgencyClass = !needsAction
    ? ''
    : ageMin >= 10
      ? 'ring-1 ring-amber-300'
      : ageMin >= 5
        ? 'ring-1 ring-amber-200'
        : ''

  return (
    <div
      className={`rounded-lg border border-[var(--color-border)] bg-white transition ${dimmed ? 'opacity-60' : ''} ${urgencyClass}`}
    >
      {/* Summary row — expand button wraps only the readable content, so Mark
          Ready / Picked Up stay siblings and don't nest inside a button. */}
      <div className="flex items-center gap-3 px-5 py-4">
        <button
          onClick={onToggleExpand}
          aria-expanded={expanded}
          className="flex min-w-0 flex-1 items-start gap-3 text-left"
        >
          <span
            aria-hidden="true"
            className={`mt-1.5 inline-block h-2 w-2 shrink-0 rounded-full ${statusDotClass(statusLabel?.tone)}`}
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-2">
              <span className="truncate text-sm font-semibold text-[var(--color-primary)]">
                {order.customerName}
              </span>
              <span className="shrink-0 text-xs text-[var(--color-muted)]">
                · #{order.orderNumber}
              </span>
              {order.scheduledFor && (
                <span
                  title="Customer chose a pickup time"
                  className="shrink-0 rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-blue-800"
                >
                  Pickup {new Date(order.scheduledFor).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                </span>
              )}
              {order.notes && (
                <span
                  title={order.notes}
                  className="shrink-0 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-800"
                >
                  Note
                </span>
              )}
              {order.discountInCents > 0 && (
                <span
                  title={
                    order.couponUsages?.[0]?.coupon?.code
                      ? `Offer applied: ${order.couponUsages[0].coupon.code}`
                      : 'Discount applied'
                  }
                  className="shrink-0 rounded bg-green-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-green-800"
                >
                  {order.couponUsages?.[0]?.coupon?.code ?? 'Offer'}
                </span>
              )}
              {redeemed && (
                <span
                  title={`Loyalty reward redeemed · ${pointsSpent} pts`}
                  className="shrink-0 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-800"
                >
                  ★ Reward
                </span>
              )}
            </div>
            {itemsSummary && (
              <p className="mt-0.5 truncate text-sm text-[var(--color-muted)]">
                {itemsSummary}
              </p>
            )}
            <p className="mt-0.5 text-xs text-[var(--color-muted)]">
              {statusLabel?.label && <>{statusLabel.label} · </>}
              {ORDER_TYPE_LABEL[order.type] ?? order.type}
              {' · '}
              {formatRelativeTime(order.createdAt, now)}
            </p>
          </div>
          <span className="shrink-0 text-base font-semibold tabular-nums text-[var(--color-primary)]">
            {formatPrice(order.totalInCents)}
          </span>
        </button>
        {showMarkReady && (
          <button
            onClick={onMarkReady}
            disabled={busy === 'markReady'}
            className={`shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition ${
              busy === 'markReady'
                ? 'cursor-wait bg-gray-100 text-gray-500'
                : 'bg-indigo-600 text-white hover:bg-indigo-700'
            }`}
          >
            {busy === 'markReady' ? 'Marking…' : 'Mark Ready'}
          </button>
        )}
        {showMarkPickedUp && (
          <button
            onClick={onMarkPickedUp}
            disabled={busy === 'markPickedUp'}
            className={`shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition ${
              busy === 'markPickedUp'
                ? 'cursor-wait bg-gray-100 text-gray-500'
                : 'bg-emerald-600 text-white hover:bg-emerald-700'
            }`}
          >
            {busy === 'markPickedUp' ? 'Closing…' : 'Mark Picked Up'}
          </button>
        )}
        <button
          onClick={() => printReceipt(order, restaurant)}
          aria-label={`Print receipt for order ${order.orderNumber}`}
          title="Print receipt"
          className="shrink-0 rounded-md border border-[var(--color-border)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-muted)] transition hover:bg-[var(--color-surface)]"
        >
          Print
        </button>
        <button
          onClick={onToggleExpand}
          aria-label={expanded ? 'Collapse details' : 'Expand details'}
          className="shrink-0 self-center text-xs text-[var(--color-muted)]"
        >
          {expanded ? '▲' : '▼'}
        </button>
      </div>

      {expanded && (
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

          {order.notes && (
            <div className="mt-4 rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              <span className="font-medium">Special request:</span> {order.notes}
            </div>
          )}

          <div className="mt-4">
            <p className="mb-2 text-xs font-medium text-[var(--color-muted)]">Items</p>
            <div className="space-y-1">
              {order.items.map((item) => (
                <div key={item.id} className="flex items-start justify-between gap-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <span className="text-[var(--color-primary)]">
                      {item.quantity}x {item.name}
                    </span>
                    {item.id === rewardLineId && (
                      <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-800">
                        ★ Reward
                      </span>
                    )}
                    {item.modifiers && item.modifiers.length > 0 && (
                      <ul className="mt-0.5 space-y-0.5">
                        {item.modifiers.map((mod) => (
                          <li key={mod.id} className="text-xs text-[var(--color-muted)]">
                            + {mod.quantity > 1 ? `${mod.quantity}x ` : ''}
                            {mod.name}
                          </li>
                        ))}
                      </ul>
                    )}
                    {item.notes && (
                      <p className="text-xs italic text-[var(--color-muted)]">{item.notes}</p>
                    )}
                  </div>
                  <span className="text-[var(--color-muted)]">{formatPrice(item.totalInCents)}</span>
                  {canEditItems && (
                    <button
                      onClick={() => onEditItem(item)}
                      className="rounded border border-[var(--color-border)] px-2 py-0.5 text-xs text-[var(--color-muted)] transition hover:bg-[var(--color-surface)]"
                    >
                      Edit
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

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
            {order.discountInCents > 0 && (
              <div className="flex justify-between text-green-700">
                <span>
                  Discount
                  {order.couponUsages?.[0]?.coupon?.code && (
                    <span className="ml-1.5 rounded bg-green-100 px-1.5 py-0.5 text-xs font-medium uppercase tracking-wide text-green-800">
                      {order.couponUsages[0].coupon.code}
                    </span>
                  )}
                </span>
                <span>–{formatPrice(order.discountInCents)}</span>
              </div>
            )}
            {redeemed && (
              <div className="flex justify-between text-amber-700">
                <span>Loyalty reward</span>
                <span>★ –{pointsSpent} pts</span>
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

          <div className="mt-4 border-t border-[var(--color-border)] pt-3">
            <p className="mb-2 text-xs font-medium text-[var(--color-muted)]">History</p>
            <OrderEventTimeline orderId={order.id} enabled={expanded} />
          </div>

          {(canRefund || canCancel) && (
            <div className="mt-4 flex items-center justify-between gap-3 border-t border-[var(--color-border)] pt-3">
              <p className="text-xs text-[var(--color-muted)]">
                {order.refundedInCents > 0
                  ? `${formatPrice(order.totalInCents - order.refundedInCents)} remaining`
                  : canRefund
                    ? 'Refunds to the customer’s card via Stripe.'
                    : 'Cancel coordinates with the courier and notifies the customer.'}
              </p>
              <div className="flex gap-2">
                {canCancel && (
                  <button
                    onClick={onCancel}
                    className="rounded-md border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 transition hover:bg-red-50"
                  >
                    Cancel order
                  </button>
                )}
                {canRefund && (
                  <button
                    onClick={onRefund}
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
  )
}

// ─── Event timeline ───────────────────────────────────────────────────────

function OrderEventTimeline({ orderId, enabled }: { orderId: string; enabled: boolean }) {
  const { getToken } = useAuth()
  const { data, isLoading, isError } = useQuery({
    queryKey: ['order-events', orderId],
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return fetchOrderEvents(orderId, token)
    },
    enabled,
    staleTime: 0,
    // Drop the cache as soon as the card collapses — over a 12-hour shift an
    // operator may expand dozens of orders, and each timeline lingering for
    // the default 5min adds up. Re-expanding refetches; that's fine.
    gcTime: 0,
  })

  if (!enabled) return null
  if (isLoading) return <p className="text-xs text-[var(--color-muted)]">Loading history…</p>
  if (isError) return <p className="text-xs text-red-600">Couldn't load history.</p>
  if (!data?.length) return <p className="text-xs text-[var(--color-muted)]">No history yet.</p>

  return (
    <ul className="space-y-1">
      {data.map((event) => (
        <li key={event.id} className="flex gap-2 text-xs">
          <span className="w-16 shrink-0 text-[var(--color-muted)] tabular-nums">
            {new Date(event.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
          </span>
          <span className="min-w-0 flex-1 text-[var(--color-primary)]">{describeEvent(event)}</span>
          {event.actorId && (
            <span className="shrink-0 text-[var(--color-muted)]" title={event.actorId}>
              {shortActor(event.actorId)}
            </span>
          )}
        </li>
      ))}
    </ul>
  )
}

function describeEvent(event: OrderEventRow): string {
  const p = (event.payload ?? {}) as Record<string, unknown>
  switch (event.type) {
    case 'MARKED_READY':
      return 'Marked ready'
    case 'MARKED_PICKED_UP':
      return 'Picked up'
    case 'POS_STATUS':
      return `POS: ${String(p.status).replace(/_/g, ' ')}`
    case 'CANCELLED': {
      const reason = typeof p.reason === 'string' ? p.reason : null
      return reason ? `Cancelled — ${reason}` : 'Cancelled'
    }
    case 'REFUND_ISSUED': {
      const amount = typeof p.amountInCents === 'number' ? ` ${formatPrice(p.amountInCents)}` : ''
      const which = p.fullyRefunded ? 'Refunded' : 'Partial refund'
      const reason = typeof p.reason === 'string' ? ` — ${p.reason}` : ''
      return `${which}${amount}${reason}`
    }
    case 'ITEM_REMOVED': {
      const qty = typeof p.quantity === 'number' ? `${p.quantity}× ` : ''
      const name = typeof p.name === 'string' ? p.name : 'item'
      const refund =
        typeof p.refundedInCents === 'number' && p.refundedInCents > 0
          ? `, refunded ${formatPrice(p.refundedInCents)}`
          : ''
      return `Removed ${qty}${name}${refund}`
    }
    case 'ITEM_UPDATED': {
      const name = typeof p.name === 'string' ? p.name : 'item'
      const before = (p.before ?? {}) as Record<string, unknown>
      const after = (p.after ?? {}) as Record<string, unknown>
      const parts: string[] = []
      if ('quantity' in after && typeof before.quantity === 'number' && typeof after.quantity === 'number') {
        parts.push(`qty ${before.quantity}→${after.quantity}`)
      }
      if ('notes' in after) parts.push('notes updated')
      const refund =
        typeof p.refundedInCents === 'number' && p.refundedInCents > 0
          ? ` (refunded ${formatPrice(p.refundedInCents)})`
          : ''
      return `Edited ${name}${parts.length ? `: ${parts.join(', ')}` : ''}${refund}`
    }
    default:
      return event.type.replace(/_/g, ' ').toLowerCase()
  }
}

// Operator identity is a Clerk user id; until we wire Clerk profile lookup,
// just hint at it. Hover for the full id.
function shortActor(id: string): string {
  return `…${id.slice(-4)}`
}

// ─── Refund eligibility + modals ──────────────────────────────────────────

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
  const idempotencyKey = useRef(crypto.randomUUID())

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
        amountInCents: isFull ? undefined : amountCents,
        reason: reason.trim() || undefined,
        idempotencyKey: idempotencyKey.current,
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

  const reducedBy = Math.max(0, item.quantity - quantity)
  const unitPriceInCents = (item.modifiers ?? []).reduce(
    (sum, m) => sum + m.priceInCents * m.quantity,
    item.unitPriceInCents,
  )
  const subtotalRefundPreview = reducedBy * unitPriceInCents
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
        notes: notesChanged ? notes.trim() || null : undefined,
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
        <h2 className="font-serif text-lg font-bold text-[var(--color-primary)]">Edit {item.name}</h2>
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
