import { useState } from 'react'
import { useAuth } from '@clerk/react'
import { format } from 'date-fns'
import { createReservation } from '#/lib/api'

export function AddReservationModal({
  restaurantId,
  defaultDate,
  onClose,
  onCreated,
}: {
  restaurantId: string
  defaultDate: Date
  onClose: () => void
  onCreated: () => void
}) {
  const { getToken } = useAuth()
  const [date, setDate] = useState(format(defaultDate, 'yyyy-MM-dd'))
  const [time, setTime] = useState('19:00')
  const [partySize, setPartySize] = useState(2)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      // Build the absolute instant from the picked local datetime. The
      // browser's tz is used; for the pilot operators are in the same tz as
      // their restaurant. A future cleanup is to project through the
      // restaurant timezone explicitly.
      const reservedAt = new Date(`${date}T${time}:00`).toISOString()
      await createReservation(restaurantId, token, {
        partySize,
        reservedAt,
        customerName: name.trim(),
        customerPhone: phone.trim(),
        customerEmail: email.trim() || undefined,
        notes: notes.trim() || undefined,
      })
      onCreated()
    } catch (err) {
      setError((err as Error).message || 'Failed to create reservation')
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <form
        onSubmit={submit}
        className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl"
      >
        <h2 className="mb-4 font-serif text-lg font-semibold text-[var(--color-primary)]">New reservation</h2>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Date">
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm"
            />
          </Field>
          <Field label="Time">
            <input
              type="time"
              required
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="w-full rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm"
            />
          </Field>
        </div>

        <Field label="Party size">
          <input
            type="number"
            min={1}
            max={50}
            required
            value={partySize}
            onChange={(e) => setPartySize(Number(e.target.value))}
            className="w-full rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm"
          />
        </Field>

        <Field label="Guest name">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm"
          />
        </Field>

        <Field label="Phone">
          <input
            type="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm"
          />
        </Field>

        <Field label="Email (optional)">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm"
          />
        </Field>

        <Field label="Notes (optional)">
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm"
            placeholder="Allergies, occasion, seating preference…"
          />
        </Field>

        {error && (
          <p className="mt-2 rounded bg-red-50 p-2 text-xs text-red-700">{error}</p>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-4 py-2 text-sm text-[var(--color-muted)] hover:bg-[var(--color-surface)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {submitting ? 'Saving…' : 'Create'}
          </button>
        </div>
      </form>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="mt-3 block">
      <span className="mb-1 block text-xs font-medium text-[var(--color-muted)]">{label}</span>
      {children}
    </label>
  )
}
