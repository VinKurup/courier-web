import { createFileRoute, useSearch } from "@tanstack/react-router";
import { useAuth } from "@clerk/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createBillingCheckout,
  createBillingPortal,
  fetchBillingSubscription,
  type CheckoutLookupKey,
  type Subscription,
} from "#/lib/api";
import { RequiresAdmin } from "#/components/RequiresAdmin";
import { StatusPill } from "#/components/ui/StatusPill";
import { SUBSCRIPTION_STATUS } from "#/lib/status-labels";

interface BillingSearch {
  checkout?: "success" | "cancel";
}

export const Route = createFileRoute("/dashboard/billing")({
  validateSearch: (s: Record<string, unknown>): BillingSearch => ({
    checkout:
      s.checkout === "success" || s.checkout === "cancel"
        ? s.checkout
        : undefined,
  }),
  component: () => (
    <RequiresAdmin>
      <BillingPage />
    </RequiresAdmin>
  ),
});

function BillingPage() {
  const { getToken } = useAuth();
  const queryClient = useQueryClient();
  const search = useSearch({ from: "/dashboard/billing" });

  const subscriptionQuery = useQuery({
    queryKey: ["billing-subscription"],
    queryFn: async () => {
      const token = await getToken();
      if (!token) throw new Error("No token");
      return fetchBillingSubscription(token);
    },
    // After returning from Stripe Checkout, the webhook may take a moment to land.
    refetchInterval: search.checkout === "success" ? 2000 : false,
  });

  const checkoutMutation = useMutation({
    mutationFn: async (lookupKey: CheckoutLookupKey) => {
      const token = await getToken();
      if (!token) throw new Error("No token");
      const origin = window.location.origin;
      return createBillingCheckout(token, {
        lookupKey,
        successUrl: `${origin}/dashboard/billing?checkout=success`,
        cancelUrl: `${origin}/dashboard/billing?checkout=cancel`,
      });
    },
    onSuccess: ({ url }) => {
      window.location.href = url;
    },
  });

  const portalMutation = useMutation({
    mutationFn: async () => {
      const token = await getToken();
      if (!token) throw new Error("No token");
      return createBillingPortal(
        token,
        `${window.location.origin}/dashboard/billing`,
      );
    },
    onSuccess: ({ url }) => {
      window.location.href = url;
    },
  });

  const sub = subscriptionQuery.data;
  const hasActiveSub =
    sub && (sub.status === "TRIALING" || sub.status === "ACTIVE");

  return (
    <div className="mx-auto max-w-4xl px-6 py-10">
      <div className="mb-8">
        <h1 className="font-serif text-3xl font-bold text-[var(--color-primary)]">
          Subscription
        </h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          Your plan, renewal date, and payment details.
        </p>
      </div>

      {search.checkout === "success" && (
        <div className="mb-6 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
          Subscription started — welcome aboard.
        </div>
      )}
      {search.checkout === "cancel" && (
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
          onRefresh={() =>
            queryClient.invalidateQueries({
              queryKey: ["billing-subscription"],
            })
          }
        />
      ) : (
        <PilotPlan
          onSubscribe={() => checkoutMutation.mutate("pilot")}
          subscribing={checkoutMutation.isPending}
          error={checkoutMutation.error?.message ?? null}
        />
      )}
    </div>
  );
}

function ActiveSubscriptionCard({
  subscription,
  onManage,
  managing,
  onRefresh,
}: {
  subscription: Subscription;
  onManage: () => void;
  managing: boolean;
  onRefresh: () => void;
}) {
  const trialEnd = subscription.trialEnd
    ? new Date(subscription.trialEnd)
    : null;
  const daysLeft = trialEnd
    ? Math.max(
        0,
        Math.ceil((trialEnd.getTime() - Date.now()) / (1000 * 60 * 60 * 24)),
      )
    : null;
  const renews = new Date(subscription.currentPeriodEnd);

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
            Billed {subscription.interval === "YEAR" ? "yearly" : "monthly"} in
            CAD
          </p>
        </div>
      </div>

      <dl className="mb-6 grid gap-3 text-sm sm:grid-cols-2">
        {subscription.status === "TRIALING" && daysLeft !== null && (
          <div>
            <dt className="text-[var(--color-muted)]">Trial ends</dt>
            <dd className="font-medium text-[var(--color-primary)]">
              {trialEnd!.toLocaleDateString()} ({daysLeft} day
              {daysLeft === 1 ? "" : "s"} left)
            </dd>
          </div>
        )}
        <div>
          <dt className="text-[var(--color-muted)]">
            {subscription.cancelAtPeriodEnd ? "Ends on" : "Renews on"}
          </dt>
          <dd className="font-medium text-[var(--color-primary)]">
            {renews.toLocaleDateString()}
          </dd>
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
          {managing ? "Opening…" : "Manage subscription"}
        </button>
        <button
          onClick={onRefresh}
          className="rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm text-[var(--color-muted)] transition hover:text-[var(--color-primary)]"
        >
          Refresh
        </button>
      </div>
    </div>
  );
}

const PILOT_FEATURES = [
  "Ordering system + checkout",
  "Web presence / storefront",
  "Loyalty + coupons",
  "Manual delivery management",
];

function PilotPlan({
  onSubscribe,
  subscribing,
  error,
}: {
  onSubscribe: () => void;
  subscribing: boolean;
  error: string | null;
}) {
  return (
    <div className="mx-auto max-w-md">
      <div className="relative rounded-xl border border-[var(--color-border)] bg-white p-6">
        <span className="absolute right-4 top-4 rounded-full bg-[var(--color-primary)]/10 px-2 py-0.5 text-xs font-medium text-[var(--color-primary)]">
          Pilot
        </span>
        <h3 className="font-serif text-2xl font-bold text-[var(--color-primary)]">
          Pilot
        </h3>
        <div className="mt-3 flex items-baseline gap-1">
          <span className="text-4xl font-bold text-[var(--color-primary)]">
            $99
          </span>
          <span className="text-sm text-[var(--color-muted)]">/mo</span>
        </div>
        <p className="mt-1 text-xs text-[var(--color-muted)]">
          Billed monthly · CAD
        </p>

        <ul className="mt-5 space-y-2 text-sm text-[var(--color-primary)]">
          {PILOT_FEATURES.map((f) => (
            <li key={f} className="flex items-start gap-2">
              <span className="mt-0.5 text-[var(--color-muted)]">·</span>
              <span>{f}</span>
            </li>
          ))}
        </ul>

        <button
          onClick={onSubscribe}
          disabled={subscribing}
          className="mt-6 w-full rounded-lg bg-[var(--color-primary)] px-4 py-2.5 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-50"
        >
          {subscribing ? "Starting…" : "Subscribe"}
        </button>
      </div>

      {error && (
        <p className="mt-4 text-center text-sm text-red-600">{error}</p>
      )}

      <p className="mt-6 text-center text-xs text-[var(--color-muted)]">
        Prices in CAD. Cancel anytime.
      </p>
    </div>
  );
}

function planLabel(tier: "BASE" | "PRO"): string {
  return tier === "BASE" ? "Base" : "Pro";
}

function StatusBadge({ status }: { status: Subscription["status"] }) {
  const { label, tone } = SUBSCRIPTION_STATUS[status];
  return <StatusPill tone={tone}>{label}</StatusPill>;
}
