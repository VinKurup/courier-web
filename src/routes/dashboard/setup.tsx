import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useAuth } from '@clerk/react'
import { fetchMyRestaurants, createRestaurant } from '#/lib/api'

export const Route = createFileRoute('/dashboard/setup')({
  component: SetupPage,
})

function slugify(s: string): string {
  return s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 40)
}

/**
 * One-time onboarding form. Creates a Restaurant + Storefront in one shot.
 * The form intentionally only asks for name/address/postal/phone — city,
 * province, country, timezone, and lat/lng are platform defaults for the
 * Edmonton pilot. Couriers (DoorDash/Uber Direct) handle real geo from
 * the address string, so we don't bother geocoding yet.
 */
function SetupPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { getToken } = useAuth()

  const { data: existing, isLoading } = useQuery({
    queryKey: ['my-restaurants'],
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return fetchMyRestaurants(token)
    },
  })

  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [city, setCity] = useState('Edmonton')
  const [province, setProvince] = useState('AB')
  const [postalCode, setPostalCode] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <p className="text-sm text-[var(--color-muted)]">Loading…</p>
      </div>
    )
  }

  // Already set up — bounce to menu instead of letting them re-create.
  if (existing && existing.length > 0) {
    void navigate({ to: '/dashboard/menu' })
    return null
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      await createRestaurant(
        {
          name: name.trim(),
          slug: slugify(name) || `restaurant-${Date.now()}`,
          address: address.trim(),
          city: city.trim(),
          province: province.trim(),
          postalCode: postalCode.trim().toUpperCase(),
          country: 'CA',
          phone: phone.trim(),
          email: email.trim() || undefined,
        },
        token,
      )
      await queryClient.invalidateQueries({ queryKey: ['my-restaurants'] })
      await queryClient.invalidateQueries({ queryKey: ['storefront'] })
      void navigate({ to: '/dashboard/menu' })
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex-1 overflow-y-auto bg-[var(--color-surface)] p-8">
      <div className="mx-auto max-w-xl">
        <h1 className="mb-2 font-serif text-2xl font-bold text-[var(--color-primary)]">
          Set up your restaurant
        </h1>
        <p className="mb-6 text-sm text-[var(--color-muted)]">
          A few basics so we can build your menu, take orders, and dispatch deliveries.
          You can refine everything later.
        </p>

        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-lg border border-[var(--color-border)] bg-white p-6"
        >
          <Field label="Restaurant name" required>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Joe's Burgers"
              className="w-full rounded border border-[var(--color-border)] px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
            />
          </Field>

          <Field label="Street address" required>
            <input
              type="text"
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="10455 Whyte Ave"
              className="w-full rounded border border-[var(--color-border)] px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="City" required>
              <input
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded border border-[var(--color-border)] px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
              />
            </Field>
            <Field label="Province" required>
              <input
                type="text"
                required
                value={province}
                onChange={(e) => setProvince(e.target.value)}
                className="w-full rounded border border-[var(--color-border)] px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
              />
            </Field>
          </div>

          <Field label="Postal code" required>
            <input
              type="text"
              required
              value={postalCode}
              onChange={(e) => setPostalCode(e.target.value)}
              placeholder="T6E 2A4"
              className="w-full rounded border border-[var(--color-border)] px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
            />
          </Field>

          <Field label="Phone" required>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="780-555-1234"
              className="w-full rounded border border-[var(--color-border)] px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
            />
          </Field>

          <Field label="Email (optional)">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="hello@joesburgers.ca"
              className="w-full rounded border border-[var(--color-border)] px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
            />
          </Field>

          {error && <p className="text-sm text-red-600">{error}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded bg-[var(--color-primary)] py-2.5 text-sm font-semibold text-white transition hover:bg-gray-800 disabled:opacity-50"
          >
            {submitting ? 'Creating…' : 'Create restaurant'}
          </button>
        </form>

        <p className="mt-4 text-xs text-[var(--color-muted)]">
          Heads up: Stripe Connect (to actually receive order payouts) is configured
          separately after this step. You can set operating hours in the Hours tab.
        </p>
      </div>
    </div>
  )
}

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-[var(--color-primary)]">
        {label}
        {required && <span className="ml-1 text-red-500">*</span>}
      </span>
      {children}
    </label>
  )
}
