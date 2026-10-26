import { useEffect, useState } from 'react'
import { useAuth } from '@clerk/react'
import {
  fetchReservationBuckets,
  replaceReservationBuckets,
  updateReservationSettings,
  composeReservationSettings,
  type ReservationBucket,
  type BucketInput,
} from '#/lib/api'

interface BucketRow {
  id?: string
  label: string
  minPartySize: number
  maxPartySize: number
  capacityPerWindow: number
}

const DEFAULT_BUCKETS: BucketRow[] = [
  { label: 'Small (1-2)', minPartySize: 1, maxPartySize: 2, capacityPerWindow: 4 },
  { label: 'Medium (3-5)', minPartySize: 3, maxPartySize: 5, capacityPerWindow: 2 },
  { label: 'Large (6-12)', minPartySize: 6, maxPartySize: 12, capacityPerWindow: 1 },
]

const COMPOSER_PLACEHOLDERS = [
  'Two large parties and four small per 30 minutes',
  'Three reservations every 15 minutes, any size up to 8',
  'Small / medium / large parties, 4 / 2 / 1 per hour',
  'We can take 6 parties per slot, parties of any size',
]

/**
 * Reservation settings modal — composer + form. The composer is a single-input
 * "describe how you take reservations" textarea backed by
 * POST /reservation-settings/compose; its output is merged into the form
 * state below. The operator can edit any field before clicking Save.
 */
export function ReservationSettingsModal({
  restaurantId,
  initialWindowMinutes,
  initialTurnTimeMinutes,
  initialCutoffMinutes,
  initialAcceptsReservations,
  onClose,
  onSaved,
}: {
  restaurantId: string
  initialWindowMinutes: number
  initialTurnTimeMinutes: number
  initialCutoffMinutes: number
  initialAcceptsReservations: boolean
  onClose: () => void
  onSaved: () => void
}) {
  const { getToken } = useAuth()
  const [buckets, setBuckets] = useState<BucketRow[]>([])
  const [windowMinutes, setWindowMinutes] = useState(initialWindowMinutes)
  const [turnTimeMinutes, setTurnTimeMinutes] = useState(initialTurnTimeMinutes)
  const [cutoffMinutes, setCutoffMinutes] = useState(initialCutoffMinutes)
  const [acceptsReservations, setAcceptsReservations] = useState(initialAcceptsReservations)
  const [loaded, setLoaded] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Composer state
  const [composerInput, setComposerInput] = useState('')
  const [composing, setComposing] = useState(false)
  const [composerError, setComposerError] = useState<string | null>(null)
  const [composerSuggestions, setComposerSuggestions] = useState<string[]>([])
  const [composerPlaceholderIdx, setComposerPlaceholderIdx] = useState(0)

  useEffect(() => {
    const id = setInterval(
      () => setComposerPlaceholderIdx((i) => (i + 1) % COMPOSER_PLACEHOLDERS.length),
      4000,
    )
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    ;(async () => {
      const token = await getToken()
      if (!token) return
      const existing = await fetchReservationBuckets(restaurantId, token)
      if (existing.length === 0) {
        setBuckets(DEFAULT_BUCKETS)
      } else {
        setBuckets(existing.map(toRow))
      }
      setLoaded(true)
    })()
  }, [restaurantId, getToken])

  const updateRow = (i: number, patch: Partial<BucketRow>) =>
    setBuckets((bs) => bs.map((b, idx) => (idx === i ? { ...b, ...patch } : b)))

  const removeRow = (i: number) => setBuckets((bs) => bs.filter((_, idx) => idx !== i))

  const addRow = () =>
    setBuckets((bs) => [
      ...bs,
      { label: 'New bucket', minPartySize: 1, maxPartySize: 2, capacityPerWindow: 2 },
    ])

  const handleCompose = async () => {
    const text = composerInput.trim()
    if (!text || composing) return
    setComposing(true)
    setComposerError(null)
    setComposerSuggestions([])
    try {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      const result = await composeReservationSettings(restaurantId, token, text)
      if (!result.ok) {
        setComposerError(result.error)
        setComposerSuggestions(result.suggestions)
        return
      }
      setWindowMinutes(result.proposal.reservationWindowMinutes)
      setTurnTimeMinutes(result.proposal.defaultTurnTimeMinutes)
      setBuckets(
        result.proposal.buckets.map((b) => ({
          label: b.label,
          minPartySize: b.minPartySize,
          maxPartySize: b.maxPartySize,
          capacityPerWindow: b.capacityPerWindow,
        })),
      )
      setComposerInput('')
    } catch (err) {
      setComposerError((err as Error).message)
    } finally {
      setComposing(false)
    }
  }

  const save = async () => {
    setSaving(true)
    setError(null)
    try {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      const payload: BucketInput[] = buckets.map((b, i) => ({
        label: b.label,
        minPartySize: b.minPartySize,
        maxPartySize: b.maxPartySize,
        capacityPerWindow: b.capacityPerWindow,
        sortOrder: i,
      }))
      await replaceReservationBuckets(restaurantId, token, payload)
      await updateReservationSettings(restaurantId, token, {
        reservationWindowMinutes: windowMinutes,
        defaultTurnTimeMinutes: turnTimeMinutes,
        reservationCutoffMinutes: cutoffMinutes,
        acceptsReservations,
      })
      onSaved()
    } catch (err) {
      setError((err as Error).message)
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-start justify-between">
          <div>
            <h2 className="font-serif text-lg font-semibold text-[var(--color-primary)]">
              Reservation settings
            </h2>
            <p className="text-xs text-[var(--color-muted)]">
              Group reservations by party size and cap how many you'll take per slot. Describe it
              below or edit the form directly.
            </p>
          </div>
          <button onClick={onClose} className="text-[var(--color-muted)]">✕</button>
        </div>

        {/* Magic composer — fills the form below from a one-line description. */}
        <div className="mb-5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
          <div className="flex gap-2">
            <textarea
              rows={2}
              value={composerInput}
              onChange={(e) => setComposerInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  handleCompose()
                }
              }}
              placeholder={COMPOSER_PLACEHOLDERS[composerPlaceholderIdx]}
              className="flex-1 resize-none rounded-lg border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
            />
            <button
              onClick={handleCompose}
              disabled={composing || !composerInput.trim()}
              className="self-end rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {composing ? '…' : 'Fill in'}
            </button>
          </div>
          {composerError && (
            <div className="mt-2 rounded bg-red-50 p-2 text-xs text-red-700">
              {composerError}
              {composerSuggestions.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {composerSuggestions.map((s) => (
                    <button
                      key={s}
                      onClick={() => setComposerInput(s)}
                      className="rounded-full border border-red-200 bg-white px-2 py-0.5 text-[11px] text-red-700 hover:bg-red-50"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Live toggle — gates the public /book page on the storefront. */}
        <label className="mb-5 flex cursor-pointer items-start gap-3 rounded-lg border border-[var(--color-border)] p-3">
          <input
            type="checkbox"
            checked={acceptsReservations}
            onChange={(e) => setAcceptsReservations(e.target.checked)}
            className="mt-0.5 h-4 w-4"
          />
          <div>
            <div className="text-sm font-medium text-[var(--color-primary)]">
              Take reservations on the storefront
            </div>
            <div className="text-xs text-[var(--color-muted)]">
              When on, customers see a "Reserve a table" CTA and can book at /book. Turn off to
              hide the booking page (existing reservations stay).
            </div>
          </div>
        </label>

        <div className="mb-5 grid grid-cols-2 gap-3">
          <Field label="Slot length (minutes)">
            <select
              value={windowMinutes}
              onChange={(e) => setWindowMinutes(Number(e.target.value))}
              className="w-full rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm"
            >
              {[15, 20, 30, 45, 60].map((n) => (
                <option key={n} value={n}>{n} min</option>
              ))}
            </select>
          </Field>
          <Field label="Default table-hold time (informational)">
            <select
              value={turnTimeMinutes}
              onChange={(e) => setTurnTimeMinutes(Number(e.target.value))}
              className="w-full rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm"
            >
              {[60, 75, 90, 105, 120, 150, 180].map((n) => (
                <option key={n} value={n}>{n} min</option>
              ))}
            </select>
          </Field>
          <Field label="Stop online bookings before a slot">
            <select
              value={cutoffMinutes}
              onChange={(e) => setCutoffMinutes(Number(e.target.value))}
              className="w-full rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm"
            >
              {[0, 15, 30, 45, 60, 90, 120, 180, 240].map((n) => (
                <option key={n} value={n}>{n === 0 ? 'No cutoff' : `${n} min before`}</option>
              ))}
            </select>
          </Field>
        </div>

        <p className="mb-2 text-xs font-semibold uppercase text-[var(--color-muted)]">
          Party-size buckets
        </p>
        {!loaded ? (
          <p className="py-6 text-center text-sm text-[var(--color-muted)]">Loading…</p>
        ) : (
          <div className="overflow-hidden rounded-lg border border-[var(--color-border)]">
            <table className="w-full text-sm">
              <thead className="bg-[var(--color-surface)] text-xs uppercase text-[var(--color-muted)]">
                <tr>
                  <th className="px-3 py-2 text-left">Label</th>
                  <th className="px-3 py-2 text-left">Min</th>
                  <th className="px-3 py-2 text-left">Max</th>
                  <th className="px-3 py-2 text-left">Slots per window</th>
                  <th className="px-3 py-2"></th>
                </tr>
              </thead>
              <tbody>
                {buckets.map((b, i) => (
                  <tr key={i} className="border-t border-[var(--color-border)]">
                    <td className="px-3 py-2">
                      <input
                        value={b.label}
                        onChange={(e) => updateRow(i, { label: e.target.value })}
                        className="w-full rounded border border-[var(--color-border)] px-2 py-1 text-sm"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="number"
                        min={1}
                        max={50}
                        value={b.minPartySize}
                        onChange={(e) => updateRow(i, { minPartySize: Number(e.target.value) })}
                        className="w-16 rounded border border-[var(--color-border)] px-2 py-1 text-sm"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="number"
                        min={1}
                        max={50}
                        value={b.maxPartySize}
                        onChange={(e) => updateRow(i, { maxPartySize: Number(e.target.value) })}
                        className="w-16 rounded border border-[var(--color-border)] px-2 py-1 text-sm"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="number"
                        min={1}
                        max={1000}
                        value={b.capacityPerWindow}
                        onChange={(e) => updateRow(i, { capacityPerWindow: Number(e.target.value) })}
                        className="w-20 rounded border border-[var(--color-border)] px-2 py-1 text-sm"
                      />
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button
                        onClick={() => removeRow(i)}
                        className="text-xs text-red-600 underline"
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="border-t border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2">
              <button
                onClick={addRow}
                className="text-xs font-medium text-[var(--color-primary)] hover:underline"
              >
                + Add bucket
              </button>
            </div>
          </div>
        )}

        {error && <p className="mt-3 rounded bg-red-50 p-2 text-xs text-red-700">{error}</p>}

        <div className="mt-5 flex justify-end gap-2">
          <button
            onClick={onClose}
            className="rounded-lg px-4 py-2 text-sm text-[var(--color-muted)] hover:bg-[var(--color-surface)]"
          >
            Cancel
          </button>
          <button
            onClick={save}
            disabled={saving}
            className="rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save settings'}
          </button>
        </div>
      </div>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-[var(--color-muted)]">{label}</span>
      {children}
    </label>
  )
}

function toRow(b: ReservationBucket): BucketRow {
  return {
    id: b.id,
    label: b.label,
    minPartySize: b.minPartySize,
    maxPartySize: b.maxPartySize,
    capacityPerWindow: b.capacityPerWindow,
  }
}
