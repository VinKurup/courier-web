import { useAuth } from '@clerk/react'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { fetchBillingSubscription } from '#/lib/api'

export function TrialBanner() {
  const { getToken, orgRole } = useAuth()
  const isAdmin = orgRole === 'org:admin'

  const subQuery = useQuery({
    queryKey: ['billing-subscription'],
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('No token')
      return fetchBillingSubscription(token)
    },
    enabled: isAdmin,
    staleTime: 60_000,
  })

  if (!isAdmin) return null
  if (subQuery.isPending || subQuery.isError) return null

  const sub = subQuery.data

  if (!sub) {
    return (
      <Banner tone="amber">
        <span>No subscription yet — subscribe to keep your account active.</span>
        <Link to="/dashboard/billing" className="font-semibold underline underline-offset-2">
          Choose a plan
        </Link>
      </Banner>
    )
  }

  if (sub.status === 'TRIALING' && sub.trialEnd) {
    const daysLeft = Math.max(
      0,
      Math.ceil((new Date(sub.trialEnd).getTime() - Date.now()) / (1000 * 60 * 60 * 24)),
    )
    if (daysLeft <= 7) {
      return (
        <Banner tone="blue">
          <span>
            Trial ends in {daysLeft} day{daysLeft === 1 ? '' : 's'}.
          </span>
          <Link to="/dashboard/billing" className="font-semibold underline underline-offset-2">
            Manage subscription
          </Link>
        </Banner>
      )
    }
    return null
  }

  if (sub.status === 'PAST_DUE' || sub.status === 'UNPAID') {
    return (
      <Banner tone="red">
        <span>Your last payment failed. Update your billing details to keep your subscription.</span>
        <Link to="/dashboard/billing" className="font-semibold underline underline-offset-2">
          Fix billing
        </Link>
      </Banner>
    )
  }

  return null
}

function Banner({ tone, children }: { tone: 'amber' | 'blue' | 'red'; children: React.ReactNode }) {
  const styles = {
    amber: 'bg-amber-50 text-amber-900 border-amber-200',
    blue: 'bg-blue-50 text-blue-900 border-blue-200',
    red: 'bg-red-50 text-red-900 border-red-200',
  }[tone]
  return (
    <div className={`flex items-center justify-center gap-3 border-b px-4 py-2 text-sm ${styles}`}>
      {children}
    </div>
  )
}
