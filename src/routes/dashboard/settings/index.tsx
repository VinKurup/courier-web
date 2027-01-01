import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '@clerk/react'
import {
  fetchConnectStatus,
  fetchCustomDomainStatus,
  fetchMyRestaurants,
  fetchStorefront,
} from '#/lib/api'
import { storefrontHost } from '#/lib/promo-card'
import { PageHeader } from '#/components/ui/PageHeader'
import { TaskTile } from '#/components/ui/TaskTile'
import type { TaskStatus } from '#/components/ui/TaskTile'

export const Route = createFileRoute('/dashboard/settings/')({
  component: SettingsHub,
})

function SettingsHub() {
  const { getToken } = useAuth()

  const { data: restaurants } = useQuery({
    queryKey: ['my-restaurants'],
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return fetchMyRestaurants(token)
    },
    staleTime: 5 * 60 * 1000,
  })
  const restaurant = restaurants?.[0]

  const { data: connectStatus } = useQuery({
    queryKey: ['connect-status'],
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return fetchConnectStatus(token)
    },
  })

  const { data: storefront } = useQuery({
    queryKey: ['storefront'],
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return fetchStorefront(token)
    },
    staleTime: 30_000,
  })

  const { data: domainStatus } = useQuery({
    queryKey: ['custom-domain-status'],
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return fetchCustomDomainStatus(token)
    },
  })

  const getPaidStatus: TaskStatus | undefined = connectStatus
    ? connectStatus.onboardingComplete && connectStatus.chargesEnabled && connectStatus.payoutsEnabled
      ? 'done'
      : 'attention'
    : undefined

  const getPaidMeta = connectStatus
    ? getPaidStatus === 'done'
      ? 'Ready to accept payments'
      : connectStatus.connected
        ? 'Finish setup to start payouts'
        : 'Connect a bank account'
    : undefined

  const webAddressStatus: TaskStatus | undefined = (() => {
    if (!storefront) return undefined
    if (!domainStatus?.connected) return undefined
    const phase = domainStatus.status?.phase
    if (phase === 'active') return 'done'
    if (phase === 'error') return 'attention'
    return undefined
  })()

  const webAddressMeta = (() => {
    if (!storefront) return undefined
    if (domainStatus?.connected && domainStatus.status) {
      const phase = domainStatus.status.phase
      if (phase === 'active') return domainStatus.domain
      if (phase === 'pending_dns' || phase === 'pending_ssl') return 'Setting up your domain'
      if (phase === 'error') return 'Needs attention'
    }
    return storefrontHost({ subdomain: storefront.subdomain }) ?? 'Not set up yet'
  })()

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <PageHeader
        title="Settings"
        subtitle={
          restaurant
            ? `Manage ${restaurant.name}.`
            : 'Manage your restaurant.'
        }
      />
      <div className="flex-1 overflow-y-auto p-6">
        <div className="mx-auto max-w-3xl">
          <div className="grid gap-3 sm:grid-cols-2">
            <TaskTile
              title="Restaurant info"
              description="Name, address, phone, and contact email."
              href="/dashboard/settings/restaurant"
              meta={restaurant ? `${restaurant.address}, ${restaurant.city}` : undefined}
            />
            <TaskTile
              title="Hours"
              description="When you're open for pickup, delivery, and dine-in."
              href="/dashboard/settings/hours"
            />
            <TaskTile
              title="Get paid"
              description="Connect a bank so customers can pay by card."
              href="/dashboard/settings/get-paid"
              status={getPaidStatus}
              meta={getPaidMeta}
            />
            <TaskTile
              title="Checkout"
              description="How customers pay — online or at pickup."
              href="/dashboard/settings/checkout"
            />
            <TaskTile
              title="Web address"
              description="The link customers use to reach your page."
              href="/dashboard/settings/web-address"
              status={webAddressStatus}
              meta={webAddressMeta}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
