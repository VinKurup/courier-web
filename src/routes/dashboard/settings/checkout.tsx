import { createFileRoute } from '@tanstack/react-router'
import { useAuth } from '@clerk/react'
import { useEffect, useState } from 'react'
import {
  fetchMyRestaurants,
  updateRestaurant,
  type PaymentMethod,
  type Restaurant,
} from '#/lib/api'
import { PageHeader } from '#/components/ui/PageHeader'

export const Route = createFileRoute('/dashboard/settings/checkout')({
  component: CheckoutPage,
})

function CheckoutPage() {
  const { getToken } = useAuth()
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [acceptOnline, setAcceptOnline] = useState(true)
  const [acceptInStore, setAcceptInStore] = useState(true)

  useEffect(() => {
    ;(async () => {
      const token = await getToken()
      if (!token) return
      const list = await fetchMyRestaurants(token)
      const rest = list?.[0]
      if (rest) {
        setRestaurant(rest)
        const methods = rest.acceptedPaymentMethods ?? ['ONLINE', 'IN_STORE']
        setAcceptOnline(methods.includes('ONLINE'))
        setAcceptInStore(methods.includes('IN_STORE'))
      }
      setLoading(false)
    })()
  }, [getToken])

  const handleSave = async () => {
    if (!restaurant) return
    if (!acceptOnline && !acceptInStore) {
      alert('Choose at least one way for customers to pay.')
      return
    }
    setSaving(true)
    setSaved(false)
    try {
      const token = await getToken()
      if (!token) return
      const acceptedPaymentMethods: PaymentMethod[] = [
        ...(acceptOnline ? (['ONLINE'] as const) : []),
        ...(acceptInStore ? (['IN_STORE'] as const) : []),
      ]
      const updated = await updateRestaurant(
        restaurant.id,
        { acceptedPaymentMethods },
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

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <PageHeader
        title="Checkout"
        subtitle="Pick how customers pay you."
        backTo="/dashboard/settings"
        backLabel="Settings"
      />
      <div className="flex-1 overflow-y-auto p-6">
        <div className="mx-auto max-w-2xl space-y-4 rounded-xl border border-[var(--color-border)]/70 bg-white p-6">
          <p className="text-sm text-[var(--color-muted)]">
            Pick the payment options customers see at checkout. You need at least one on.
          </p>
          <label className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={acceptOnline}
              onChange={(e) => setAcceptOnline(e.target.checked)}
              className="h-4 w-4 rounded border-gray-300"
            />
            <span className="text-sm font-medium text-[var(--color-primary)]">
              Pay online with card
            </span>
          </label>
          <label className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={acceptInStore}
              onChange={(e) => setAcceptInStore(e.target.checked)}
              className="h-4 w-4 rounded border-gray-300"
            />
            <span className="text-sm font-medium text-[var(--color-primary)]">
              Pay at pickup
            </span>
          </label>
          {!acceptOnline && !acceptInStore && (
            <p className="text-xs text-red-600">Choose at least one way for customers to pay.</p>
          )}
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
