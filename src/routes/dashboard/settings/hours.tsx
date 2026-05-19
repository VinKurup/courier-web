import { createFileRoute } from '@tanstack/react-router'
import { useAuth } from '@clerk/react'
import { useQuery } from '@tanstack/react-query'
import { fetchMyRestaurants } from '#/lib/api'
import { PageHeader } from '#/components/ui/PageHeader'
import { HoursSettings } from '#/components/dashboard/HoursSettings'

export const Route = createFileRoute('/dashboard/settings/hours')({
  component: HoursPage,
})

function HoursPage() {
  const { getToken } = useAuth()

  const { data: restaurants, isLoading } = useQuery({
    queryKey: ['my-restaurants'],
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return fetchMyRestaurants(token)
    },
    staleTime: 5 * 60 * 1000,
  })
  const restaurant = restaurants?.[0]

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <PageHeader
        title="Hours"
        subtitle="When you take orders for pickup, delivery, and dine-in."
        backTo="/dashboard/settings"
        backLabel="Settings"
      />
      <div className="flex-1 overflow-y-auto p-6">
        <div className="mx-auto max-w-2xl">
          {isLoading ? (
            <p className="text-sm text-[var(--color-muted)]">Loading…</p>
          ) : restaurant ? (
            <HoursSettings restaurantId={restaurant.id} />
          ) : (
            <p className="text-sm text-[var(--color-muted)]">No restaurant found.</p>
          )}
        </div>
      </div>
    </div>
  )
}
