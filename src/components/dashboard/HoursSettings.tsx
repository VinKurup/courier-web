import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useAuth } from '@clerk/react'
import {
  deleteOperatingException,
  fetchOperatingExceptions,
  fetchOperatingHours,
  setOperatingHours,
  type DayOfWeek,
  type OperatingException,
  type OperatingHourInput,
} from '#/lib/api'
import { ExceptionComposer } from './ExceptionComposer'

const DAYS: { key: DayOfWeek; label: string }[] = [
  { key: 'MONDAY', label: 'Mon' },
  { key: 'TUESDAY', label: 'Tue' },
  { key: 'WEDNESDAY', label: 'Wed' },
  { key: 'THURSDAY', label: 'Thu' },
  { key: 'FRIDAY', label: 'Fri' },
  { key: 'SATURDAY', label: 'Sat' },
  { key: 'SUNDAY', label: 'Sun' },
]

interface DayRow {
  open: boolean
  openTime: string
  closeTime: string
  isDelivery: boolean
  isPickup: boolean
  isDineIn: boolean
}

const DEFAULT_ROW: DayRow = {
  open: true,
  openTime: '09:00',
  closeTime: '22:00',
  isDelivery: true,
  isPickup: true,
  isDineIn: false,
}

/**
 * Hours editor block — weekly grid + magic-input composer + upcoming exceptions.
 * Embedded as a section inside the Settings page (rather than a top-level
 * sidebar route) because hours are set-once, occasionally-touched config that
 * fits the "configure your business" Settings pattern.
 */
export function HoursSettings({ restaurantId }: { restaurantId: string }) {
  const queryClient = useQueryClient()
  const handleExceptionActivated = () => {
    queryClient.invalidateQueries({ queryKey: ['operating-exceptions', restaurantId] })
  }

  return (
    <div className="space-y-4">
      <WeeklyHoursForm restaurantId={restaurantId} />
      <ExceptionComposer
        restaurantId={restaurantId}
        onActivated={handleExceptionActivated}
      />
      <UpcomingExceptions restaurantId={restaurantId} />
    </div>
  )
}

function WeeklyHoursForm({ restaurantId }: { restaurantId: string }) {
  const { getToken } = useAuth()
  const queryClient = useQueryClient()
  const [rows, setRows] = useState<Record<DayOfWeek, DayRow>>(() => initialRows())
  const [saveError, setSaveError] = useState<string | null>(null)
  const [savedAt, setSavedAt] = useState<number | null>(null)

  const { data: hours, isLoading } = useQuery({
    queryKey: ['operating-hours', restaurantId],
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return fetchOperatingHours(restaurantId, token)
    },
  })

  useEffect(() => {
    if (!hours) return
    const next = initialRows()
    for (const h of hours) {
      next[h.dayOfWeek] = {
        open: true,
        openTime: h.openTime,
        closeTime: h.closeTime,
        isDelivery: h.isDelivery,
        isPickup: h.isPickup,
        isDineIn: h.isDineIn,
      }
    }
    setRows(next)
  }, [hours])

  const saveMutation = useMutation({
    mutationFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      const payload: OperatingHourInput[] = DAYS.filter((d) => rows[d.key].open).map((d) => ({
        dayOfWeek: d.key,
        openTime: rows[d.key].openTime,
        closeTime: rows[d.key].closeTime,
        isDelivery: rows[d.key].isDelivery,
        isPickup: rows[d.key].isPickup,
        isDineIn: rows[d.key].isDineIn,
      }))
      return setOperatingHours(restaurantId, payload, token)
    },
    onSuccess: () => {
      setSaveError(null)
      setSavedAt(Date.now())
      queryClient.invalidateQueries({ queryKey: ['operating-hours', restaurantId] })
    },
    onError: (e: Error) => setSaveError(e.message),
  })

  const update = (day: DayOfWeek, patch: Partial<DayRow>) => {
    setRows((prev) => ({ ...prev, [day]: { ...prev[day], ...patch } }))
  }

  return (
    <div className="space-y-3 rounded-lg border border-[var(--color-border)] bg-white p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-[var(--color-primary)]">Weekly hours</h3>
          <p className="text-xs text-[var(--color-muted)]">
            Set once. Use the composer below for one-off changes.
          </p>
        </div>
        <button
          type="button"
          onClick={() => saveMutation.mutate()}
          disabled={saveMutation.isPending}
          className="rounded bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-50"
        >
          {saveMutation.isPending ? 'Saving…' : 'Save weekly hours'}
        </button>
      </div>

      {isLoading ? (
        <p className="text-sm text-[var(--color-muted)]">Loading…</p>
      ) : (
        <ul className="divide-y divide-[var(--color-border)]">
          {DAYS.map((d) => (
            <DayRowEditor
              key={d.key}
              label={d.label}
              row={rows[d.key]}
              onChange={(patch) => update(d.key, patch)}
            />
          ))}
        </ul>
      )}

      {saveError && <p className="text-xs text-red-600">{saveError}</p>}
      {!saveError && savedAt && <p className="text-xs text-emerald-700">✓ Saved</p>}
    </div>
  )
}

function DayRowEditor({
  label,
  row,
  onChange,
}: {
  label: string
  row: DayRow
  onChange: (patch: Partial<DayRow>) => void
}) {
  return (
    <li className="flex flex-wrap items-center gap-3 py-3">
      <span className="w-12 text-sm font-medium text-[var(--color-primary)]">{label}</span>

      <label className="flex items-center gap-2 text-xs text-[var(--color-muted)]">
        <input
          type="checkbox"
          checked={row.open}
          onChange={(e) => onChange({ open: e.target.checked })}
        />
        Open
      </label>

      <input
        type="time"
        value={row.openTime}
        disabled={!row.open}
        onChange={(e) => onChange({ openTime: e.target.value })}
        className="rounded border border-[var(--color-border)] px-2 py-1 text-sm disabled:opacity-40"
      />
      <span className="text-xs text-[var(--color-muted)]">to</span>
      <input
        type="time"
        value={row.closeTime}
        disabled={!row.open}
        onChange={(e) => onChange({ closeTime: e.target.value })}
        className="rounded border border-[var(--color-border)] px-2 py-1 text-sm disabled:opacity-40"
      />

      <div className="ml-auto flex gap-3 text-xs text-[var(--color-muted)]">
        <Toggle label="Delivery" checked={row.isDelivery} disabled={!row.open} onChange={(v) => onChange({ isDelivery: v })} />
        <Toggle label="Pickup" checked={row.isPickup} disabled={!row.open} onChange={(v) => onChange({ isPickup: v })} />
        <Toggle label="Dine-in" checked={row.isDineIn} disabled={!row.open} onChange={(v) => onChange({ isDineIn: v })} />
      </div>
    </li>
  )
}

function Toggle({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string
  checked: boolean
  disabled?: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <label className={`flex items-center gap-1 ${disabled ? 'opacity-40' : ''}`}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  )
}

function UpcomingExceptions({ restaurantId }: { restaurantId: string }) {
  const { getToken } = useAuth()
  const queryClient = useQueryClient()

  const today = new Date().toISOString().slice(0, 10)
  const horizon = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)

  const { data: exceptions, isLoading } = useQuery({
    queryKey: ['operating-exceptions', restaurantId],
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return fetchOperatingExceptions(restaurantId, token, { from: today, to: horizon })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return deleteOperatingException(restaurantId, id, token)
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['operating-exceptions', restaurantId] }),
  })

  return (
    <div className="rounded-lg border border-[var(--color-border)] bg-white p-5">
      <h3 className="mb-3 text-sm font-semibold text-[var(--color-primary)]">
        Upcoming exceptions
      </h3>
      {isLoading && <p className="text-sm text-[var(--color-muted)]">Loading…</p>}
      {!isLoading && (!exceptions || exceptions.length === 0) && (
        <p className="rounded border border-dashed border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-sm text-[var(--color-muted)]">
          Nothing scheduled in the next 90 days.
        </p>
      )}
      {exceptions && exceptions.length > 0 && (
        <ul className="space-y-2">
          {exceptions.map((e) => (
            <ExceptionRow
              key={e.id}
              ex={e}
              onDelete={() => {
                if (confirm(`Remove exception on ${e.date.slice(0, 10)}?`)) {
                  deleteMutation.mutate(e.id)
                }
              }}
              isMutating={deleteMutation.isPending}
            />
          ))}
        </ul>
      )}
    </div>
  )
}

function ExceptionRow({
  ex,
  onDelete,
  isMutating,
}: {
  ex: OperatingException
  onDelete: () => void
  isMutating: boolean
}) {
  const dateLabel = ex.date.slice(0, 10)
  const window = ex.isClosed
    ? 'Closed all day'
    : ex.openTime && ex.closeTime
      ? `${ex.openTime}–${ex.closeTime}`
      : 'Custom hours'

  return (
    <li className="flex items-center justify-between rounded border border-[var(--color-border)] bg-white p-3">
      <div>
        <div className="flex items-center gap-2">
          <code className="rounded bg-[var(--color-surface)] px-2 py-0.5 font-mono text-sm text-[var(--color-primary)]">
            {dateLabel}
          </code>
          <span className="text-sm text-[var(--color-primary)]">{window}</span>
        </div>
        {ex.reason && <p className="mt-1 text-xs text-[var(--color-muted)]">{ex.reason}</p>}
      </div>
      <button
        type="button"
        onClick={onDelete}
        disabled={isMutating}
        className="text-xs text-red-600 hover:underline disabled:opacity-50"
      >
        Delete
      </button>
    </li>
  )
}

function initialRows(): Record<DayOfWeek, DayRow> {
  const out = {} as Record<DayOfWeek, DayRow>
  for (const d of DAYS) out[d.key] = { ...DEFAULT_ROW }
  return out
}
