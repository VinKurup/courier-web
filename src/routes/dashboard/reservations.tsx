import { createFileRoute } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useAuth } from '@clerk/react'
import {
  addMonths,
  endOfMonth,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
  endOfWeek,
  addDays,
  formatISO,
} from 'date-fns'
import {
  fetchMyRestaurants,
  fetchReservations,
  fetchReservationBuckets,
  cancelReservation,
  updateReservation,
  type Reservation,
  type ReservationStatus,
} from '#/lib/api'
import { AddReservationModal } from '#/components/dashboard/AddReservationModal'
import { ReservationSettingsModal } from '#/components/dashboard/ReservationSettingsModal'

export const Route = createFileRoute('/dashboard/reservations')({
  component: ReservationsSection,
})

const STATUS_TABS = ['ALL', 'CONFIRMED', 'SEATED', 'COMPLETED', 'NO_SHOW', 'CANCELLED'] as const
type StatusTab = (typeof STATUS_TABS)[number]

const STATUS_COLORS: Record<ReservationStatus, string> = {
  CONFIRMED: 'bg-blue-100 text-blue-800',
  SEATED: 'bg-green-100 text-green-800',
  COMPLETED: 'bg-gray-100 text-gray-700',
  NO_SHOW: 'bg-orange-100 text-orange-800',
  CANCELLED: 'bg-red-100 text-red-800',
}

function ReservationsSection() {
  const { getToken } = useAuth()
  const queryClient = useQueryClient()

  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date())
  const [calendarMonth, setCalendarMonth] = useState<Date>(() => startOfMonth(new Date()))
  const [activeTab, setActiveTab] = useState<StatusTab>('ALL')
  const [showAdd, setShowAdd] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [expanded, setExpanded] = useState<string | null>(null)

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

  // Buckets — gate "Add reservation" on having at least one bucket configured.
  const { data: buckets } = useQuery({
    queryKey: ['reservation-buckets', restaurant?.id],
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return fetchReservationBuckets(restaurant!.id, token)
    },
    enabled: !!restaurant,
    staleTime: 60_000,
  })
  const hasBuckets = (buckets?.length ?? 0) > 0

  // Pull the whole visible month so both the calendar counts and the day list
  // share one query — flipping the day filter doesn't refetch.
  const monthFrom = startOfWeek(startOfMonth(calendarMonth))
  const monthTo = endOfWeek(endOfMonth(calendarMonth))
  const reservationsKey = ['reservations', restaurant?.id, formatISO(monthFrom), formatISO(monthTo)] as const
  const { data: reservations } = useQuery({
    queryKey: reservationsKey,
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return fetchReservations(restaurant!.id, token, {
        from: monthFrom.toISOString(),
        to: monthTo.toISOString(),
      })
    },
    enabled: !!restaurant,
    staleTime: 30_000,
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['reservations', restaurant?.id] })
  }

  // Group reservations by their restaurant-local calendar day. We render in the
  // browser's locale; the server returns absolute ISO timestamps. For pilot
  // we accept browser-tz display rather than re-projecting to restaurant tz.
  const reservationsByDay = useMemo(() => {
    const map = new Map<string, Reservation[]>()
    for (const r of reservations ?? []) {
      const key = format(parseISO(r.reservedAt), 'yyyy-MM-dd')
      const arr = map.get(key) ?? []
      arr.push(r)
      map.set(key, arr)
    }
    return map
  }, [reservations])

  const dayReservations = reservationsByDay.get(format(selectedDate, 'yyyy-MM-dd')) ?? []
  const filtered =
    activeTab === 'ALL'
      ? dayReservations
      : dayReservations.filter((r) => r.status === activeTab)

  if (loadingRestaurants) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <p className="text-sm text-[var(--color-muted)]">Loading...</p>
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

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[var(--color-border)] bg-white px-6 py-4">
        <div>
          <h1 className="font-serif text-xl font-bold text-[var(--color-primary)]">Reservations</h1>
          <p className="text-sm text-[var(--color-muted)]">
            {hasBuckets
              ? `${buckets!.length} party-size bucket${buckets!.length === 1 ? '' : 's'} configured`
              : 'No buckets configured — set them up to start taking reservations'}
            {' · '}
            <button onClick={() => setShowSettings(true)} className="underline">
              Settings
            </button>
          </p>
        </div>
        <button
          onClick={() => setShowAdd(true)}
          disabled={!hasBuckets}
          className="rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          title={!hasBuckets ? 'Configure at least one party-size bucket first.' : ''}
        >
          + Add reservation
        </button>
      </div>

      <div className="grid flex-1 grid-cols-1 overflow-hidden lg:grid-cols-3">
        {/* Calendar */}
        <div className="border-b border-[var(--color-border)] bg-white p-6 lg:col-span-2 lg:border-b-0 lg:border-r">
          <div className="mb-4 flex items-center justify-between">
            <button
              onClick={() => setCalendarMonth((m) => addMonths(m, -1))}
              className="rounded-lg px-3 py-1.5 text-sm text-[var(--color-muted)] hover:bg-[var(--color-surface)]"
            >
              ◀
            </button>
            <h2 className="font-serif text-lg font-medium text-[var(--color-primary)]">
              {format(calendarMonth, 'MMMM yyyy')}
            </h2>
            <button
              onClick={() => setCalendarMonth((m) => addMonths(m, 1))}
              className="rounded-lg px-3 py-1.5 text-sm text-[var(--color-muted)] hover:bg-[var(--color-surface)]"
            >
              ▶
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-[var(--color-muted)]">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="py-1">{d}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {(() => {
              const days: Date[] = []
              let cursor = monthFrom
              while (cursor <= monthTo) {
                days.push(cursor)
                cursor = addDays(cursor, 1)
              }
              return days.map((day) => {
                const inMonth = isSameMonth(day, calendarMonth)
                const isSelected = isSameDay(day, selectedDate)
                const count = (reservationsByDay.get(format(day, 'yyyy-MM-dd')) ?? []).filter(
                  (r) => r.status !== 'CANCELLED',
                ).length
                return (
                  <button
                    key={day.toISOString()}
                    onClick={() => setSelectedDate(day)}
                    className={`flex h-16 flex-col items-center justify-start gap-0.5 rounded-lg border p-1 text-xs transition ${
                      isSelected
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-white'
                        : inMonth
                          ? 'border-[var(--color-border)] bg-white hover:bg-[var(--color-surface)]'
                          : 'border-transparent bg-transparent text-[var(--color-muted)]/60'
                    }`}
                  >
                    <span className={isSelected ? 'font-semibold' : ''}>{format(day, 'd')}</span>
                    {count > 0 && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
                          isSelected
                            ? 'bg-white text-[var(--color-primary)]'
                            : 'bg-[var(--color-accent)]/20 text-[var(--color-primary)]'
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                )
              })
            })()}
          </div>
        </div>

        {/* Day list */}
        <div className="flex flex-col overflow-hidden bg-[var(--color-surface)]">
          <div className="border-b border-[var(--color-border)] bg-white px-5 py-4">
            <h3 className="font-serif text-base font-semibold text-[var(--color-primary)]">
              {isSameDay(selectedDate, new Date()) ? 'Today' : format(selectedDate, 'EEE, MMM d')}
            </h3>
            <p className="text-xs text-[var(--color-muted)]">
              {dayReservations.length} reservation{dayReservations.length === 1 ? '' : 's'}
            </p>
          </div>

          <div className="flex flex-wrap gap-1 border-b border-[var(--color-border)] bg-white px-5 py-2">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  activeTab === tab
                    ? 'bg-[var(--color-primary)] text-white'
                    : 'text-[var(--color-muted)] hover:bg-[var(--color-surface)]'
                }`}
              >
                {tab === 'ALL' ? 'All' : tab.replace('_', ' ')}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-5">
            {filtered.length === 0 ? (
              <p className="mt-10 text-center text-sm text-[var(--color-muted)]">
                No reservations for this view.
              </p>
            ) : (
              <div className="space-y-2">
                {filtered
                  .slice()
                  .sort((a, b) => a.reservedAt.localeCompare(b.reservedAt))
                  .map((r) => (
                    <ReservationCard
                      key={r.id}
                      reservation={r}
                      expanded={expanded === r.id}
                      onToggle={() => setExpanded(expanded === r.id ? null : r.id)}
                      onChange={invalidate}
                      getToken={getToken}
                    />
                  ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {showAdd && (
        <AddReservationModal
          restaurantId={restaurant.id}
          defaultDate={selectedDate}
          onClose={() => setShowAdd(false)}
          onCreated={() => {
            setShowAdd(false)
            invalidate()
          }}
        />
      )}

      {showSettings && (
        <ReservationSettingsModal
          restaurantId={restaurant.id}
          initialWindowMinutes={restaurant.reservationWindowMinutes ?? 30}
          initialTurnTimeMinutes={restaurant.defaultTurnTimeMinutes ?? 90}
          initialAcceptsReservations={restaurant.acceptsReservations ?? false}
          onClose={() => setShowSettings(false)}
          onSaved={() => {
            setShowSettings(false)
            queryClient.invalidateQueries({ queryKey: ['reservation-buckets', restaurant.id] })
            queryClient.invalidateQueries({ queryKey: ['my-restaurants'] })
          }}
        />
      )}
    </div>
  )
}

function ReservationCard({
  reservation,
  expanded,
  onToggle,
  onChange,
  getToken,
}: {
  reservation: Reservation
  expanded: boolean
  onToggle: () => void
  onChange: () => void
  getToken: () => Promise<string | null>
}) {
  const time = format(parseISO(reservation.reservedAt), 'h:mm a')
  const setStatus = async (status: ReservationStatus) => {
    const token = await getToken()
    if (!token) return
    await updateReservation(reservation.id, token, { status })
    onChange()
  }
  const doCancel = async () => {
    if (!confirm('Cancel this reservation?')) return
    const token = await getToken()
    if (!token) return
    await cancelReservation(reservation.id, token)
    onChange()
  }

  return (
    <div className="rounded-lg border border-[var(--color-border)] bg-white">
      <button onClick={onToggle} className="flex w-full items-center gap-3 px-4 py-3 text-left">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm font-semibold text-[var(--color-primary)]">{time}</span>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${STATUS_COLORS[reservation.status]}`}>
              {reservation.status.replace('_', ' ')}
            </span>
            {reservation.source === 'STOREFRONT' && (
              <span className="rounded-full bg-[var(--color-accent)]/20 px-2 py-0.5 text-[10px] font-medium text-[var(--color-primary)]">
                Online
              </span>
            )}
          </div>
          <p className="mt-0.5 truncate text-sm text-[var(--color-primary)]">
            {reservation.customerName} · {reservation.partySize} guest{reservation.partySize === 1 ? '' : 's'}
          </p>
        </div>
        <span className="text-xs text-[var(--color-muted)]">{expanded ? '▲' : '▼'}</span>
      </button>

      {expanded && (
        <div className="border-t border-[var(--color-border)] px-4 py-3 text-sm">
          <p className="text-[var(--color-muted)]">{reservation.customerPhone}</p>
          {reservation.customerEmail && (
            <p className="text-[var(--color-muted)]">{reservation.customerEmail}</p>
          )}
          {reservation.notes && (
            <p className="mt-2 rounded bg-[var(--color-surface)] p-2 text-xs italic text-[var(--color-muted)]">
              {reservation.notes}
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {reservation.status === 'CONFIRMED' && (
              <button
                onClick={() => setStatus('SEATED')}
                className="rounded-lg bg-green-600 px-3 py-1 text-xs font-medium text-white"
              >
                Mark seated
              </button>
            )}
            {reservation.status === 'SEATED' && (
              <button
                onClick={() => setStatus('COMPLETED')}
                className="rounded-lg bg-gray-700 px-3 py-1 text-xs font-medium text-white"
              >
                Mark completed
              </button>
            )}
            {reservation.status === 'CONFIRMED' && (
              <button
                onClick={() => setStatus('NO_SHOW')}
                className="rounded-lg bg-orange-500 px-3 py-1 text-xs font-medium text-white"
              >
                No-show
              </button>
            )}
            {(reservation.status === 'CONFIRMED' || reservation.status === 'SEATED') && (
              <button
                onClick={doCancel}
                className="rounded-lg border border-red-300 px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
              >
                Cancel
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
