import { createFileRoute, Link, Navigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '@clerk/react'
import {
  fetchMyRestaurants,
  fetchAnalyticsSummary,
  formatPrice,
  type AnalyticsSummary,
  type AnalyticsDailyPoint,
  type AnalyticsHourPoint,
  type AnalyticsServiceWindow,
} from '#/lib/api'
import { useIsOperator } from '#/lib/auth'
import { SetupTasks } from '#/components/dashboard/SetupTasks'

export const Route = createFileRoute('/dashboard/')({
  component: HomeGate,
})

// Non-admins (line staff) don't see stats — bounce them to the live order
// queue, which is the page they're actually here to work in.
function HomeGate() {
  const isAdmin = useIsOperator()
  if (!isAdmin) return <Navigate to="/dashboard/orders" replace />
  return <HomeSection />
}

function HomeSection() {
  const { getToken } = useAuth()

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

  const { data: summary, isLoading: loadingSummary, error } = useQuery({
    queryKey: ['analytics-summary', restaurant?.id],
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return fetchAnalyticsSummary(restaurant!.id, token)
    },
    enabled: !!restaurant,
    refetchInterval: 60_000,
  })

  if (loadingRestaurants || loadingSummary) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <p className="text-sm text-[var(--color-muted)]">Loading…</p>
      </div>
    )
  }

  if (!restaurant) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <p className="text-sm text-[var(--color-muted)]">No restaurant found.</p>
      </div>
    )
  }

  if (error || !summary) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <p className="text-sm text-[var(--color-muted)]">Could not load stats.</p>
      </div>
    )
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div className="border-b border-[var(--color-border)] bg-white px-6 py-5">
        <h1 className="font-serif text-2xl font-bold text-[var(--color-primary)]">Today</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          {restaurant.name} · {formatHumanDate(summary.today.date, summary.timezone)}
        </p>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        <div className="mx-auto max-w-5xl space-y-6">
          <SetupTasks restaurantId={restaurant.id} />

          <DailyHeadline summary={summary} />

          <KpiRow summary={summary} />

          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="Last 7 days">
              <RevenueBarChart points={summary.last7Days.dailyRevenue} timezone={summary.timezone} />
            </Card>

            <Card title="Today by hour">
              <HourlyChart points={summary.ordersByHour} serviceWindow={summary.serviceWindow} />
            </Card>
          </div>

          <Card title="Best sellers this week">
            <TopItemsTable items={summary.topItems} />
          </Card>

          <div className="flex justify-end">
            <Link
              to="/dashboard/orders"
              className="text-sm font-medium text-[var(--color-primary)] underline-offset-4 hover:underline"
            >
              See all orders →
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}

function DailyHeadline({ summary }: { summary: AnalyticsSummary }) {
  const revenue = summary.today.revenueInCents
  const count = summary.today.orderCount
  const yesterdayRevenue = summary.yesterday.revenueInCents
  const delta =
    yesterdayRevenue === 0
      ? null
      : Math.round(((revenue - yesterdayRevenue) / yesterdayRevenue) * 100)

  let line: string
  if (count === 0) {
    line = "No orders yet today — your storefront is open and ready."
  } else {
    const orderWord = count === 1 ? 'order' : 'orders'
    const pace =
      delta == null
        ? ''
        : delta > 5
          ? ` — ${delta}% ahead of yesterday.`
          : delta < -5
            ? ` — ${Math.abs(delta)}% behind yesterday.`
            : ' — on pace with yesterday.'
    line = `You've made ${formatPrice(revenue)} today from ${count} ${orderWord}${pace}`
  }

  return (
    <p className="font-serif text-xl leading-snug text-[var(--color-primary)]">
      {line}
    </p>
  )
}

function KpiRow({ summary }: { summary: AnalyticsSummary }) {
  const todayRevenue = summary.today.revenueInCents
  const yesterdayRevenue = summary.yesterday.revenueInCents
  const delta =
    yesterdayRevenue === 0
      ? null
      : Math.round(((todayRevenue - yesterdayRevenue) / yesterdayRevenue) * 100)

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Kpi
        label="Sales today"
        value={formatPrice(todayRevenue)}
        sub={
          delta == null
            ? `Yesterday ${formatPrice(yesterdayRevenue)}`
            : `${delta >= 0 ? '+' : ''}${delta}% vs. yesterday`
        }
      />
      <Kpi
        label="Orders today"
        value={String(summary.today.orderCount)}
        sub={`Yesterday ${summary.yesterday.orderCount}`}
      />
      <Kpi
        label="Average order"
        value={formatPrice(summary.today.avgOrderValueInCents)}
        sub={`Yesterday ${formatPrice(summary.yesterday.avgOrderValueInCents)}`}
      />
      <Kpi
        label="This week"
        value={formatPrice(summary.last7Days.revenueInCents)}
        sub={`${summary.last7Days.orderCount} order${summary.last7Days.orderCount === 1 ? '' : 's'}`}
      />
    </div>
  )
}

function Kpi({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-xl border border-[var(--color-border)]/70 bg-white p-5">
      <p className="text-sm text-[var(--color-muted)]">{label}</p>
      <p className="mt-1 font-serif text-2xl font-bold text-[var(--color-primary)]">{value}</p>
      <p className="mt-1 text-xs text-[var(--color-muted)]">{sub}</p>
    </div>
  )
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-[var(--color-border)]/70 bg-white p-5">
      <p className="mb-3 text-sm font-medium text-[var(--color-primary)]">{title}</p>
      {children}
    </div>
  )
}

// Shared plot frame: fixed 160px height, baseline rule, and faint gridlines.
// Both charts render their bars inside this so their baselines line up exactly
// across the two cards. Bars go in as an absolutely-positioned row on top.
function ChartFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative h-40 border-b border-[var(--color-border)]">
      <div aria-hidden className="pointer-events-none absolute inset-0 flex flex-col justify-between">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="border-t border-[var(--color-border)]/40" />
        ))}
      </div>
      {children}
    </div>
  )
}

function RevenueBarChart({ points, timezone }: { points: AnalyticsDailyPoint[]; timezone: string }) {
  const max = Math.max(1, ...points.map((p) => p.revenueInCents))
  return (
    <div>
      <ChartFrame>
        <div className="absolute inset-0 flex items-end gap-2">
          {points.map((p, idx) => {
            const isToday = idx === points.length - 1
            const hasValue = p.revenueInCents > 0
            const heightPct = hasValue ? Math.max((p.revenueInCents / max) * 100, 2) : 0
            return (
              <div
                key={p.date}
                className={`flex-1 rounded-t transition ${
                  hasValue ? 'min-h-[3px]' : ''
                } ${isToday ? 'bg-[var(--color-primary)]' : 'bg-[var(--color-primary)]/55'}`}
                style={{ height: `${heightPct}%` }}
                title={`${formatPrice(p.revenueInCents)} — ${p.orderCount} order${p.orderCount === 1 ? '' : 's'}`}
              />
            )
          })}
        </div>
      </ChartFrame>
      <div className="mt-2 flex gap-2">
        {points.map((p, idx) => {
          const isToday = idx === points.length - 1
          return (
            <span
              key={p.date}
              className={`flex-1 text-center text-xs ${
                isToday ? 'font-medium text-[var(--color-primary)]' : 'text-[var(--color-muted)]'
              }`}
            >
              {formatWeekday(p.date, timezone)}
            </span>
          )
        })}
      </div>
    </div>
  )
}

function HourlyChart({
  points,
  serviceWindow,
}: {
  points: AnalyticsHourPoint[]
  serviceWindow: AnalyticsServiceWindow | null
}) {
  // Show only today's service window (open→close) instead of a dead 24h axis.
  const shown = serviceWindow ? points.slice(serviceWindow.startHour, serviceWindow.endHour) : []
  const max = Math.max(1, ...shown.map((p) => p.count))
  const hasAny = shown.some((p) => p.count > 0)
  const lastHour = serviceWindow ? serviceWindow.endHour - 1 : 0
  const midHour = serviceWindow ? Math.round((serviceWindow.startHour + lastHour) / 2) : 0

  return (
    <div>
      <ChartFrame>
        <div className="absolute inset-0 flex items-end gap-px">
          {shown.map((p) => {
            const hasValue = p.count > 0
            const heightPct = hasValue ? Math.max((p.count / max) * 100, 2) : 0
            return (
              <div
                key={p.hour}
                className={`flex-1 rounded-t bg-[var(--color-primary)]/60 ${hasValue ? 'min-h-[3px]' : ''}`}
                style={{ height: `${heightPct}%` }}
                title={`${formatHour(p.hour)} — ${p.count} order${p.count === 1 ? '' : 's'}`}
              />
            )
          })}
        </div>
      </ChartFrame>
      {serviceWindow && (
        <div className="mt-2 flex justify-between text-[10px] text-[var(--color-muted)]">
          <span>{formatHour(serviceWindow.startHour)}</span>
          {midHour !== serviceWindow.startHour && midHour !== lastHour && <span>{formatHour(midHour)}</span>}
          <span>{formatHour(lastHour)}</span>
        </div>
      )}
      {!serviceWindow ? (
        <p className="mt-3 text-center text-xs text-[var(--color-muted)]">Closed today.</p>
      ) : (
        !hasAny && <p className="mt-3 text-center text-xs text-[var(--color-muted)]">No orders yet today.</p>
      )}
    </div>
  )
}

function TopItemsTable({ items }: { items: AnalyticsSummary['topItems'] }) {
  if (items.length === 0) {
    return <p className="text-sm text-[var(--color-muted)]">No orders in the last 7 days.</p>
  }
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-left text-xs text-[var(--color-muted)]">
          <th className="pb-2 font-medium">Item</th>
          <th className="pb-2 text-right font-medium">Sold</th>
          <th className="pb-2 text-right font-medium">Sales</th>
        </tr>
      </thead>
      <tbody>
        {items.map((item) => (
          <tr key={item.name} className="border-t border-[var(--color-border)]">
            <td className="py-2 text-[var(--color-primary)]">{item.name}</td>
            <td className="py-2 text-right text-[var(--color-muted)]">{item.quantity}</td>
            <td className="py-2 text-right text-[var(--color-muted)]">{formatPrice(item.revenueInCents)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function formatHumanDate(yyyyMmDd: string, _timezone: string): string {
  // yyyyMmDd is already the date in the restaurant's timezone — parse as local
  // calendar to avoid a second timezone shift.
  const [y, m, d] = yyyyMmDd.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  return dt.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })
}

function formatWeekday(yyyyMmDd: string, _timezone: string): string {
  const [y, m, d] = yyyyMmDd.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short' })
}

function formatHour(hour: number): string {
  if (hour === 0) return '12a'
  if (hour === 12) return '12p'
  return hour < 12 ? `${hour}a` : `${hour - 12}p`
}
