import { createFileRoute, Link } from '@tanstack/react-router'
import { useAuth } from '@clerk/react'
import { useEffect, useState } from 'react'
import {
  fetchOrg,
  fetchOrgRestaurants,
  createOrgRestaurant,
  type PowerOrganization,
  type Restaurant,
  type CreateRestaurantInput,
} from '#/lib/api'

export const Route = createFileRoute('/power/$orgId')({
  component: PowerOrgDetail,
})

function PowerOrgDetail() {
  const { orgId } = Route.useParams()
  const { getToken } = useAuth()
  const [org, setOrg] = useState<PowerOrganization | null>(null)
  const [restaurants, setRestaurants] = useState<Restaurant[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const reload = async () => {
    const token = await getToken()
    if (!token) return
    const [o, rs] = await Promise.all([fetchOrg(token, orgId), fetchOrgRestaurants(token, orgId)])
    setOrg(o)
    setRestaurants(rs)
  }

  useEffect(() => {
    ;(async () => {
      try {
        await reload()
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load organization')
      } finally {
        setLoading(false)
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId, getToken])

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <p className="text-sm text-[var(--color-muted)]">Loading...</p>
      </div>
    )
  }

  if (error || !org) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <p className="text-sm text-red-600">{error ?? 'Organization not found.'}</p>
      </div>
    )
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div className="border-b border-[var(--color-border)] bg-white px-6 py-4">
        <Link to="/power" className="text-xs text-[var(--color-muted)] no-underline hover:underline">
          ← All organizations
        </Link>
        <h1 className="mt-1 font-mono text-base font-semibold text-[var(--color-primary)]">{org.id}</h1>
        <p className="text-xs text-[var(--color-muted)]">
          Created {new Date(org.createdAt).toLocaleString()}
          {org.stripeConnectAccountId && ` · Stripe ${org.stripeConnectAccountId}`}
          {org.stripeConnectOnboardedAt &&
            ` · Onboarded ${new Date(org.stripeConnectOnboardedAt).toLocaleDateString()}`}
        </p>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        <div className="mx-auto max-w-3xl space-y-8">
          <section>
            <h2 className="mb-4 text-sm font-semibold uppercase text-[var(--color-muted)]">Restaurants</h2>
            {restaurants.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[var(--color-border)] bg-white p-5 text-sm text-[var(--color-muted)]">
                No restaurants yet. Create one below.
              </div>
            ) : (
              <ul className="space-y-2">
                {restaurants.map((r) => (
                  <li
                    key={r.id}
                    className="rounded-lg border border-[var(--color-border)] bg-white p-4 text-sm"
                  >
                    <div className="font-semibold text-[var(--color-primary)]">{r.name}</div>
                    <div className="text-xs text-[var(--color-muted)]">
                      /{r.slug} · {r.address}, {r.city} · {r.phone}
                      {!r.isActive && ' · inactive'}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h2 className="mb-4 text-sm font-semibold uppercase text-[var(--color-muted)]">
              Provision restaurant
            </h2>
            <CreateRestaurantForm orgId={org.id} onCreated={reload} />
          </section>
        </div>
      </div>
    </div>
  )
}

function CreateRestaurantForm({ orgId, onCreated }: { orgId: string; onCreated: () => Promise<void> }) {
  const { getToken } = useAuth()
  const [form, setForm] = useState<CreateRestaurantInput>({
    name: '',
    slug: '',
    address: '',
    city: '',
    province: '',
    postalCode: '',
    lat: 0,
    lng: 0,
    phone: '',
  })
  const [submitting, setSubmitting] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [created, setCreated] = useState(false)

  const set = <K extends keyof CreateRestaurantInput>(k: K, v: CreateRestaurantInput[K]) =>
    setForm((f) => ({ ...f, [k]: v }))

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setErr(null)
    setCreated(false)
    try {
      const token = await getToken()
      if (!token) return
      await createOrgRestaurant(token, orgId, form)
      setCreated(true)
      setForm({
        name: '',
        slug: '',
        address: '',
        city: '',
        province: '',
        postalCode: '',
        lat: 0,
        lng: 0,
        phone: '',
      })
      await onCreated()
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to create restaurant')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border border-[var(--color-border)] bg-white p-5">
      <div className="grid grid-cols-2 gap-4">
        <Field label="Name" value={form.name} onChange={(v) => set('name', v)} required />
        <Field label="Slug" value={form.slug} onChange={(v) => set('slug', v)} required hint="URL-safe, e.g. cafe-luna" />
      </div>
      <Field label="Address" value={form.address} onChange={(v) => set('address', v)} required />
      <div className="grid grid-cols-3 gap-4">
        <Field label="City" value={form.city} onChange={(v) => set('city', v)} required />
        <Field label="Province" value={form.province} onChange={(v) => set('province', v)} required />
        <Field label="Postal Code" value={form.postalCode} onChange={(v) => set('postalCode', v)} required />
      </div>
      <div className="grid grid-cols-3 gap-4">
        <Field
          label="Lat"
          value={String(form.lat)}
          onChange={(v) => set('lat', Number(v))}
          type="number"
          required
        />
        <Field
          label="Lng"
          value={String(form.lng)}
          onChange={(v) => set('lng', Number(v))}
          type="number"
          required
        />
        <Field label="Phone" value={form.phone} onChange={(v) => set('phone', v)} type="tel" required />
      </div>
      <Field
        label="Email (optional)"
        value={form.email ?? ''}
        onChange={(v) => set('email', v || undefined)}
        type="email"
      />

      <div className="flex items-center gap-3 pt-2">
        <button
          type="submit"
          disabled={submitting}
          className="rounded bg-[var(--color-primary)] px-5 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
        >
          {submitting ? 'Creating...' : 'Create restaurant'}
        </button>
        {created && <span className="text-sm font-medium text-green-600">Created!</span>}
        {err && <span className="text-sm text-red-600">{err}</span>}
      </div>
    </form>
  )
}

function Field({
  label,
  value,
  onChange,
  type = 'text',
  required,
  hint,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  type?: string
  required?: boolean
  hint?: string
}) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-[var(--color-muted)]">{label}</label>
      <input
        type={type}
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded border border-[var(--color-border)] px-3 py-2 text-sm text-[var(--color-primary)]"
      />
      {hint && <p className="mt-1 text-xs text-[var(--color-muted)]">{hint}</p>}
    </div>
  )
}
