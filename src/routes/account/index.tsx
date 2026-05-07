import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { SignIn, UserButton, useAuth, useUser } from '@clerk/react'
import { fetchShopperOrders, fetchShopperLoyalty, formatPrice } from '#/lib/api'

export const Route = createFileRoute('/account/')({
  component: AccountPage,
  head: () => ({ meta: [{ title: 'Your Account' }] }),
})

function AccountPage() {
  const { isLoaded, isSignedIn } = useAuth()
  if (!isLoaded) {
    return (
      <div className="mx-auto flex min-h-[60vh] items-center justify-center">
        <p className="text-sm text-[var(--color-muted)]">Loading…</p>
      </div>
    )
  }
  if (!isSignedIn) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-md items-center justify-center px-4 py-10">
        <SignIn routing="hash" fallbackRedirectUrl="/account" />
      </div>
    )
  }
  return <AccountContent />
}

function AccountContent() {
  const { user } = useUser()
  const { getToken } = useAuth()

  const ordersQuery = useQuery({
    queryKey: ['shopper-orders'],
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('No token')
      return fetchShopperOrders(token)
    },
  })

  const loyaltyQuery = useQuery({
    queryKey: ['shopper-loyalty'],
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('No token')
      return fetchShopperLoyalty(token)
    },
  })

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      {/* Header */}
      <div className="mb-10 flex items-center justify-between">
        <div>
          <h1 className="mb-1 font-serif text-3xl font-bold text-[var(--color-primary)]">
            {[user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'Your account'}
          </h1>
          <p className="text-sm text-[var(--color-muted)]">{user?.primaryEmailAddress?.emailAddress}</p>
        </div>
        <UserButton />
      </div>

      {/* Loyalty */}
      <section className="mb-12">
        <h2 className="mb-4 font-serif text-xl font-bold text-[var(--color-primary)]">Your loyalty</h2>
        {loyaltyQuery.isPending ? (
          <p className="text-sm text-[var(--color-muted)]">Loading…</p>
        ) : !loyaltyQuery.data || loyaltyQuery.data.length === 0 ? (
          <p className="text-sm text-[var(--color-muted)]">
            You haven't earned points yet. Order from any restaurant to start.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {loyaltyQuery.data.map((row) => (
              <div
                key={row.customerId}
                className="rounded-lg border border-[var(--color-border)] bg-white p-4"
              >
                <div className="mb-2 text-sm font-semibold text-[var(--color-primary)]">
                  {row.restaurants.map((r) => r.name).join(', ') || 'Unnamed restaurant'}
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-bold text-[var(--color-primary)]">{row.loyaltyPoints}</span>
                  <span className="text-xs text-[var(--color-muted)]">pts</span>
                </div>
                <div className="mt-2 text-xs text-[var(--color-muted)]">
                  {row.totalOrders} order{row.totalOrders === 1 ? '' : 's'} · {formatPrice(row.totalSpentInCents)}{' '}
                  spent
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Order history */}
      <section>
        <h2 className="mb-4 font-serif text-xl font-bold text-[var(--color-primary)]">Order history</h2>
        {ordersQuery.isPending ? (
          <p className="text-sm text-[var(--color-muted)]">Loading…</p>
        ) : !ordersQuery.data || ordersQuery.data.length === 0 ? (
          <p className="text-sm text-[var(--color-muted)]">
            No orders yet.{' '}
            <Link to="/" className="text-[var(--color-primary)] underline-offset-2 hover:underline">
              Find a restaurant
            </Link>
            .
          </p>
        ) : (
          <div className="space-y-3">
            {ordersQuery.data.map((order) => (
              <div
                key={order.id}
                className="rounded-lg border border-[var(--color-border)] bg-white p-4"
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-sm font-semibold text-[var(--color-primary)]">
                    {order.restaurant.name}
                  </span>
                  <span className="text-xs text-[var(--color-muted)]">
                    {new Date(order.createdAt).toLocaleDateString()}
                  </span>
                </div>
                <div className="text-xs text-[var(--color-muted)]">
                  Order #{order.orderNumber} · {order.items.length} item{order.items.length === 1 ? '' : 's'} ·{' '}
                  <span className="font-medium text-[var(--color-primary)]">{order.status}</span>
                </div>
                <div className="mt-1 text-sm font-semibold text-[var(--color-primary)]">
                  {formatPrice(order.totalInCents)}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
