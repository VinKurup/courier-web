import { createFileRoute } from '@tanstack/react-router'
import { useAuth } from '@clerk/tanstack-react-start'
import { useEffect, useState } from 'react'
import { fetchMyRestaurants, updateRestaurant, formatPrice, type Restaurant } from '#/lib/api'

export const Route = createFileRoute('/dashboard/settings')({
  component: SettingsSection,
})

function SettingsSection() {
  const { getToken } = useAuth()
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  // Form state
  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [city, setCity] = useState('')
  const [province, setProvince] = useState('')
  const [postalCode, setPostalCode] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [deliveryEnabled, setDeliveryEnabled] = useState(false)
  const [maxDeliveryRadiusKm, setMaxDeliveryRadiusKm] = useState(10)
  const [freeDeliveryThreshold, setFreeDeliveryThreshold] = useState('')

  useEffect(() => {
    ;(async () => {
      const token = await getToken()
      if (!token) return
      const restaurants = await fetchMyRestaurants(token)
      const rest = restaurants?.[0]
      if (rest) {
        setRestaurant(rest)
        setName(rest.name)
        setAddress(rest.address)
        setCity(rest.city)
        setProvince(rest.province)
        setPostalCode(rest.postalCode)
        setPhone(rest.phone)
        setEmail(rest.email ?? '')
        setDeliveryEnabled(rest.deliveryEnabled)
        setMaxDeliveryRadiusKm(rest.maxDeliveryRadiusKm ?? 10)
        setFreeDeliveryThreshold(
          rest.freeDeliveryThresholdInCents != null
            ? (rest.freeDeliveryThresholdInCents / 100).toFixed(2)
            : '',
        )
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
        {
          name,
          address,
          city,
          province,
          postalCode,
          phone,
          email: email || undefined,
          deliveryEnabled,
          maxDeliveryRadiusKm,
          freeDeliveryThresholdInCents: freeDeliveryThreshold
            ? Math.round(parseFloat(freeDeliveryThreshold) * 100)
            : undefined,
        },
        token,
      )
      setRestaurant(updated)
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    } catch (err) {
      alert('Failed to save settings.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <p className="text-sm text-[var(--color-muted)]">Loading settings...</p>
      </div>
    )
  }

  if (!restaurant) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <p className="text-sm text-[var(--color-muted)]">No restaurant found for this organization.</p>
      </div>
    )
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div className="border-b border-[var(--color-border)] bg-white px-6 py-4">
        <h1 className="font-serif text-xl font-bold text-[var(--color-primary)]">Settings</h1>
        <p className="text-sm text-[var(--color-muted)]">Manage your restaurant details and delivery settings.</p>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        <div className="mx-auto max-w-2xl space-y-8">
          {/* Restaurant Info */}
          <section>
            <h2 className="mb-4 text-sm font-semibold uppercase text-[var(--color-muted)]">Restaurant Info</h2>
            <div className="space-y-4 rounded-lg border border-[var(--color-border)] bg-white p-5">
              <Field label="Restaurant Name" value={name} onChange={setName} />
              <Field label="Address" value={address} onChange={setAddress} />
              <div className="grid grid-cols-3 gap-4">
                <Field label="City" value={city} onChange={setCity} />
                <Field label="Province" value={province} onChange={setProvince} />
                <Field label="Postal Code" value={postalCode} onChange={setPostalCode} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <Field label="Phone" value={phone} onChange={setPhone} type="tel" />
                <Field label="Email" value={email} onChange={setEmail} type="email" />
              </div>
            </div>
          </section>

          {/* Delivery Settings */}
          <section>
            <h2 className="mb-4 text-sm font-semibold uppercase text-[var(--color-muted)]">Delivery</h2>
            <div className="space-y-4 rounded-lg border border-[var(--color-border)] bg-white p-5">
              <label className="flex items-center gap-3">
                <input
                  type="checkbox"
                  checked={deliveryEnabled}
                  onChange={(e) => setDeliveryEnabled(e.target.checked)}
                  className="h-4 w-4 rounded border-gray-300"
                />
                <span className="text-sm font-medium text-[var(--color-primary)]">Delivery enabled</span>
              </label>

              {deliveryEnabled && (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--color-muted)]">
                      Max delivery radius (km)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={maxDeliveryRadiusKm}
                      onChange={(e) => setMaxDeliveryRadiusKm(Number(e.target.value))}
                      className="w-32 rounded border border-[var(--color-border)] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--color-muted)]">
                      Free delivery threshold ($)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={0.01}
                      placeholder="e.g. 50.00"
                      value={freeDeliveryThreshold}
                      onChange={(e) => setFreeDeliveryThreshold(e.target.value)}
                      className="w-40 rounded border border-[var(--color-border)] px-3 py-2 text-sm"
                    />
                    <p className="mt-1 text-xs text-[var(--color-muted)]">Leave empty for no free delivery threshold.</p>
                  </div>
                </>
              )}
            </div>
          </section>

          {/* Save */}
          <div className="flex items-center gap-4">
            <button
              onClick={handleSave}
              disabled={saving}
              className="rounded bg-[var(--color-primary)] px-6 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
            {saved && (
              <span className="text-sm font-medium text-green-600">Saved!</span>
            )}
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
        className="w-full rounded border border-[var(--color-border)] px-3 py-2 text-sm text-[var(--color-primary)]"
      />
    </div>
  )
}
