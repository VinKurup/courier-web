import { createFileRoute, Link } from '@tanstack/react-router'
import { queryOptions, useSuspenseQuery } from '@tanstack/react-query'
import { fetchRestaurants } from '#/lib/api'

const restaurantsQuery = queryOptions({
  queryKey: ['restaurants'],
  queryFn: fetchRestaurants,
  staleTime: 5 * 60 * 1000,
})

export const Route = createFileRoute('/restaurants/')({
  component: RestaurantList,
  loader: ({ context }) => context.queryClient.ensureQueryData(restaurantsQuery),
  head: () => ({
    meta: [
      { title: 'Restaurants — RunYourTable' },
      { name: 'description', content: 'Order delivery from Edmonton restaurants on RunYourTable.' },
    ],
  }),
})

function RestaurantList() {
  const { data: restaurants } = useSuspenseQuery(restaurantsQuery)

  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <p className="mb-2 text-sm font-semibold uppercase tracking-widest text-[var(--color-accent-dark)]">
        Local restaurants
      </p>
      <h1 className="mb-2 font-serif text-3xl font-bold text-[var(--color-primary)]">
        Order delivery
      </h1>
      <p className="mb-10 text-[var(--color-muted)]">
        Choose a restaurant and order directly. No commissions, no middleman.
      </p>

      {restaurants.length === 0 ? (
        <div className="py-20 text-center text-[var(--color-muted)]">
          <p className="text-lg font-medium">No restaurants available yet.</p>
          <p className="mt-1">Check back soon!</p>
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {restaurants.map((r) => (
            <Link
              key={r.id}
              to="/restaurants/$slug"
              params={{ slug: r.slug }}
              className="group block overflow-hidden rounded-lg border border-[var(--color-border)] bg-white no-underline transition hover:border-[var(--color-accent)] hover:shadow-md"
            >
              <div className="flex h-44 items-center justify-center bg-[var(--color-surface)] text-5xl text-gray-300">
                🍽️
              </div>
              <div className="p-5">
                <h2 className="mb-1 text-lg font-semibold text-[var(--color-primary)] group-hover:text-[var(--color-accent-dark)]">
                  {r.name}
                </h2>
                <p className="text-sm text-[var(--color-muted)]">{r.address}</p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
