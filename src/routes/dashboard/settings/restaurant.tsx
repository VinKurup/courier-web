import { createFileRoute } from '@tanstack/react-router'
import { useAuth } from '@clerk/react'
import { useEffect, useState } from 'react'
import { fetchMyRestaurants, updateRestaurant, type Restaurant } from '#/lib/api'
import { PageHeader } from '#/components/ui/PageHeader'

export const Route = createFileRoute('/dashboard/settings/restaurant')({
  component: RestaurantInfoPage,
})

function RestaurantInfoPage() {
  const { getToken } = useAuth()
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [city, setCity] = useState('')
  const [province, setProvince] = useState('')
  const [postalCode, setPostalCode] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')

  useEffect(() => {
    ;(async () => {
      const token = await getToken()
      if (!token) return
      const list = await fetchMyRestaurants(token)
      const rest = list?.[0]
      if (rest) {
        setRestaurant(rest)
        setName(rest.name)
        setAddress(rest.address)
        setCity(rest.city)
        setProvince(rest.province)
        setPostalCode(rest.postalCode)
        setPhone(rest.phone)
        setEmail(rest.email ?? '')
      }
      setLoading(false)
    })()
  }, [getToken])

  const handleSave = async () => {
    if (!restaurant) return
    setSaving(true)
    setSaved(false)
    try {
      const token = await getToken()
      if (!token) return
      const updated = await updateRestaurant(
        restaurant.id,
        { name, address, city, province, postalCode, phone, email: email || undefined },
        token,
      )
      setRestaurant(updated)
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    } catch {
      alert('Could not save. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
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

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <PageHeader
        title="Restaurant info"
        subtitle="What customers see and how we reach you."
        backTo="/dashboard/settings"
        backLabel="Settings"
      />
      <div className="flex-1 overflow-y-auto p-6">
        <div className="mx-auto max-w-2xl space-y-4 rounded-xl border border-[var(--color-border)]/70 bg-white p-6">
          <Field label="Restaurant name" value={name} onChange={setName} />
          <Field label="Address" value={address} onChange={setAddress} />
          <div className="grid grid-cols-3 gap-4">
            <Field label="City" value={city} onChange={setCity} />
            <Field label="Province" value={province} onChange={setProvince} />
            <Field label="Postal code" value={postalCode} onChange={setPostalCode} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Phone" value={phone} onChange={setPhone} type="tel" />
            <Field label="Email" value={email} onChange={setEmail} type="email" />
          </div>
          <div className="flex items-center gap-4 pt-2">
            <button
              onClick={handleSave}
              disabled={saving}
              className="rounded-lg bg-[var(--color-primary)] px-5 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save'}
            </button>
            {saved && <span className="text-sm text-emerald-600">Saved</span>}
          </div>
        </div>
      </div>
    </div>
  )
}

function Field({
  label,
  value,
  onChange,
  type = 'text',
}: {
  label: string
  value: string
  onChange: (v: string) => void
  type?: string
}) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-[var(--color-muted)]">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-md border border-[var(--color-border)] px-3 py-2 text-sm text-[var(--color-primary)] focus:border-[var(--color-primary)] focus:outline-none"
      />
    </div>
  )
}
