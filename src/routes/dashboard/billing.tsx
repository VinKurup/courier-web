import { createFileRoute, useSearch } from '@tanstack/react-router'
import { useAuth } from '@clerk/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import {
  createBillingCheckout,
  createBillingPortal,
  fetchBillingSubscription,
  type BillingInterval,
  type CheckoutLookupKey,
  type Subscription,
} from '#/lib/api'
import { RequiresAdmin } from '#/components/RequiresAdmin'

interface BillingSearch {
  checkout?: 'success' | 'cancel'
}

export const Route = createFileRoute('/dashboard/billing')({
  validateSearch: (s: Record<string, unknown>): BillingSearch => ({
    checkout: s.checkout === 'success' || s.checkout === 'cancel' ? s.checkout : undefined,
  }),
  component: () => (
    <RequiresAdmin>
      <BillingPage />
    </RequiresAdmin>
  ),
})

function BillingPage() {
  const { getToken } = useAuth()
  const queryClient = useQueryClient()
  const search = useSearch({ from: '/dashboard/billing' })
  const [interval, setInterval] = useState<BillingInterval>('MONTH')

  const subscriptionQuery = useQuery({
    queryKey: ['billing-subscription'],
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('No token')
      return fetchBillingSubscription(token)
    },
    // After returning from Stripe Checkout, the webhook may take a moment to land.
    refetchInterval: search.checkout === 'success' ? 2000 : false,
  })

  const checkoutMutation = useMutation({
    mutationFn: async (lookupKey: CheckoutLookupKey) => {
      const token = await getToken()
      if (!token) throw new Error('No token')
      const origin = window.location.origin
      return createBillingCheckout(token, {
        lookupKey,
        successUrl: `${origin}/dashboard/billing?checkout=success`,
        cancelUrl: `${origin}/dashboard/billing?checkout=cancel`,
      })
    },
    onSuccess: ({ url }) => {
      window.location.href = url
    },
  })

  const portalMutation = useMutation({
    mutationFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('No token')
      return createBillingPortal(token, `${window.location.origin}/dashboard/billing`)
    },
    onSuccess: ({ url }) => {
      window.location.href = url
    },
  })

  const sub = subscriptionQuery.data
  const hasActiveSub = sub && (sub.status === 'TRIALING' || sub.status === 'ACTIVE')

  return (
    <div className="mx-auto max-w-4xl px-6 py-10">
      <div className="mb-8">
        <h1 className="font-serif text-3xl font-bold text-[var(--color-primary)]">Billing</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          Manage your RunYourTable subscription.
        </p>
      </div>

      {search.checkout === 'success' && (
        <div className="mb-6 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
          Subscription started — welcome aboard. Your 14-day trial has begun.
        </div>
      )}
      {search.checkout === 'cancel' && (
        <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Checkout canceled. You can subscribe any time below.
        </div>
      )}

      {subscriptionQuery.isPending ? (
        <p className="text-sm text-[var(--color-muted)]">Loading…</p>
      ) : hasActiveSub ? (
        <ActiveSubscriptionCard
          subscription={sub!}
          onManage={() => portalMutation.mutate()}
          managing={portalMutation.isPending}
          onRefresh={() => queryClient.invalidateQueries({ queryKey: ['billing-subscription'] })}
        />
      ) : (
        <PricingTiles
          interval={interval}
          onIntervalChange={setInterval}
          onSubscribe={(lk) => checkoutMutation.mutate(lk)}
          subscribing={checkoutMutation.isPending}
          error={checkoutMutation.error?.message ?? null}
        />
      )}
    </div>
  )
}

function ActiveSubscriptionCard({
  subscription,
  onManage,
  managing,
  onRefresh,
}: {
  subscription: Subscription
  onManage: () => void
  managing: boolean
  onRefresh: () => void
}) {
  const trialEnd = subscription.trialEnd ? new Date(subscription.trialEnd) : null
  const daysLeft = trialEnd
    ? Math.max(0, Math.ceil((trialEnd.getTime() - Date.now()) / (1000 * 60 * 60 * 24)))
    : null
  const renews = new Date(subscription.currentPeriodEnd)

  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-white p-6">
      <div className="mb-4 flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-serif text-2xl font-bold text-[var(--color-primary)]">
              {planLabel(subscription.planTier)}
            </h2>
            <StatusBadge status={subscription.status} />
          </div>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            Billed {subscription.interval === 'YEAR' ? 'yearly' : 'monthly'} in CAD
          </p>
        </div>
      </div>

      <dl className="mb-6 grid gap-3 text-sm sm:grid-cols-2">
        {subscription.status === 'TRIALING' && daysLeft !== null && (
          <div>
            <dt className="text-[var(--color-muted)]">Trial ends</dt>
            <dd className="font-medium text-[var(--color-primary)]">
              {trialEnd!.toLocaleDateString()} ({daysLeft} day{daysLeft === 1 ? '' : 's'} left)
            </dd>
          </div>
        )}
        <div>
          <dt className="text-[var(--color-muted)]">
            {subscription.cancelAtPeriodEnd ? 'Ends on' : 'Renews on'}
          </dt>
          <dd className="font-medium text-[var(--color-primary)]">{renews.toLocaleDateString()}</dd>
        </div>
      </dl>

      {subscription.cancelAtPeriodEnd && (
        <div className="mb-4 rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Subscription will end at the current period and won't renew.
        </div>
      )}

      <div className="flex gap-2">
        <button
          onClick={onManage}
          disabled={managing}
          className="rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-50"
        >
          {managing ? 'Opening…' : 'Manage subscription'}
        </button>
        <button
          onClick={onRefresh}
          className="rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm text-[var(--color-muted)] transition hover:text-[var(--color-primary)]"
        >
          Refresh
        </button>
      </div>
    </div>
  )
}

function PricingTiles({
  interval,
  onIntervalChange,
  onSubscribe,
  subscribing,
  error,
}: {
  interval: BillingInterval
  onIntervalChange: (i: BillingInterval) => void
  onSubscribe: (lookupKey: CheckoutLookupKey) => void
  subscribing: boolean
  error: string | null
}) {
  return (
    <div>
      <div className="mb-6 flex justify-center">
        <div className="inline-flex rounded-lg border border-[var(--color-border)] bg-white p-1">
          <button
            onClick={() => onIntervalChange('MONTH')}
            className={`rounded-md px-4 py-1.5 text-sm font-medium transition ${
              interval === 'MONTH'
                ? 'bg-[var(--color-primary)] text-white'
                : 'text-[var(--color-muted)]'
            }`}
          >
            Monthly
          </button>
          <button
            onClick={() => onIntervalChange('YEAR')}
            className={`rounded-md px-4 py-1.5 text-sm font-medium transition ${
              interval === 'YEAR'
                ? 'bg-[var(--color-primary)] text-white'
                : 'text-[var(--color-muted)]'
            }`}
          >
            Yearly <span className="text-xs opacity-80">(save 20%)</span>
          </button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <PlanCard
          name="Base"
          monthlyPrice={249}
          yearlyMonthlyPrice={199}
          interval={interval}
          features={[
            'Ordering system + checkout',
            'Web presence / storefront',
            'Loyalty + coupons',
            'Manual delivery management',
          ]}
          ctaLabel={subscribing ? 'Starting…' : 'Start 14-day free trial'}
          ctaDisabled={subscribing}
          onCta={() => onSubscribe(interval === 'YEAR' ? 'base_yearly' : 'base_monthly')}
        />
        <PlanCard
          name="Pro"
          monthlyPrice={399}
          yearlyMonthlyPrice={319}
          interval={interval}
          features={[
            'Everything in Base',
            'Automated delivery routing',
            'Priority support',
          ]}
          ctaLabel="Coming soon"
          ctaDisabled
          comingSoon
          onCta={() => {}}
        />
      </div>

      {error && (
        <p className="mt-4 text-center text-sm text-red-600">{error}</p>
      )}

      <p className="mt-6 text-center text-xs text-[var(--color-muted)]">
        Prices in CAD. Card required upfront; no charge during the 14-day trial.
      </p>
    </div>
  )
}

function PlanCard({
  name,
  monthlyPrice,
  yearlyMonthlyPrice,
  interval,
  features,
  ctaLabel,
  ctaDisabled,
  comingSoon,
  onCta,
}: {
  name: string
  monthlyPrice: number
  yearlyMonthlyPrice: number
  interval: BillingInterval
  features: string[]
  ctaLabel: string
  ctaDisabled: boolean
  comingSoon?: boolean
  onCta: () => void
}) {
  const displayPrice = interval === 'YEAR' ? yearlyMonthlyPrice : monthlyPrice
  return (
    <div
      className={`relative rounded-xl border bg-white p-6 ${
        comingSoon ? 'border-dashed border-[var(--color-border)] opacity-75' : 'border-[var(--color-border)]'
      }`}
    >
      {comingSoon && (
        <span className="absolute right-4 top-4 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
          Coming soon
        </span>
      )}
      <h3 className="font-serif text-2xl font-bold text-[var(--color-primary)]">{name}</h3>
      <div className="mt-3 flex items-baseline gap-1">
        <span className="text-4xl font-bold text-[var(--color-primary)]">${displayPrice}</span>
        <span className="text-sm text-[var(--color-muted)]">/mo</span>
      </div>
      <p className="mt-1 text-xs text-[var(--color-muted)]">
        {interval === 'YEAR' ? `Billed yearly ($${yearlyMonthlyPrice * 12} CAD/yr)` : 'Billed monthly · CAD'}
      </p>

      <ul className="mt-5 space-y-2 text-sm text-[var(--color-primary)]">
        {features.map((f) => (
          <li key={f} className="flex items-start gap-2">
            <span className="mt-0.5 text-[var(--color-muted)]">·</span>
            <span>{f}</span>
          </li>
        ))}
      </ul>

      <button
        onClick={onCta}
        disabled={ctaDisabled}
        className={`mt-6 w-full rounded-lg px-4 py-2.5 text-sm font-medium transition ${
          comingSoon
            ? 'cursor-not-allowed border border-[var(--color-border)] text-[var(--color-muted)]'
            : 'bg-[var(--color-primary)] text-white hover:opacity-90 disabled:opacity-50'
        }`}
      >
        {ctaLabel}
      </button>
    </div>
  )
}

function planLabel(tier: 'BASE' | 'PRO'): string {
  return tier === 'BASE' ? 'Base' : 'Pro'
}

function StatusBadge({ status }: { status: Subscription['status'] }) {
  const styles: Record<Subscription['status'], string> = {
    TRIALING: 'bg-blue-100 text-blue-800',
    ACTIVE: 'bg-green-100 text-green-800',
    PAST_DUE: 'bg-red-100 text-red-800',
    CANCELED: 'bg-gray-100 text-gray-800',
    UNPAID: 'bg-red-100 text-red-800',
    INCOMPLETE: 'bg-amber-100 text-amber-800',
    INCOMPLETE_EXPIRED: 'bg-gray-100 text-gray-800',
    PAUSED: 'bg-gray-100 text-gray-800',
  }
  const labels: Record<Subscription['status'], string> = {
    TRIALING: 'Trial',
    ACTIVE: 'Active',
    PAST_DUE: 'Past due',
    CANCELED: 'Canceled',
    UNPAID: 'Unpaid',
    INCOMPLETE: 'Incomplete',
    INCOMPLETE_EXPIRED: 'Expired',
    PAUSED: 'Paused',
  }
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${styles[status]}`}>
      {labels[status]}
    </span>
  )
}
