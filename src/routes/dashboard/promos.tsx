import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@clerk/react";
import { Printer } from "lucide-react";
import {
  fetchCoupons,
  toggleCoupon,
  deleteCoupon,
  seedCouponDraft,
  formatPrice,
  fetchBrand,
  fetchStorefront,
  fetchRestaurants,
} from "#/lib/api";
import type { Coupon, CouponDraft } from "#/lib/api";
import { RequiresAdmin } from "#/components/RequiresAdmin";
import { usePromoComposer } from "#/hooks/use-promo-composer";
import { useOneShotEngine } from "#/hooks/use-one-shot-engine";
import { CommandBar } from "#/components/dashboard/CommandBar";
import { PromoCard } from "#/components/dashboard/PromoCard";
import { PromoCardPrintDialog } from "#/components/dashboard/PromoCardPrintDialog";

export const Route = createFileRoute("/dashboard/promos")({
  component: () => (
    <RequiresAdmin>
      <PromosSection />
    </RequiresAdmin>
  ),
});

function PromosSection() {
  const queryClient = useQueryClient();
  const [seedDraft, setSeedDraft] = useState<CouponDraft | null>(null);

  const handleDataChange = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ["coupons"] });
  }, [queryClient]);

  const composer = usePromoComposer({ onActivated: handleDataChange });
  const { loadDraft } = composer;

  // "Edit" on a live coupon snapshots it into a draft; surface it as the pending card.
  useEffect(() => {
    if (!seedDraft) return;
    loadDraft(seedDraft);
    setSeedDraft(null);
  }, [seedDraft, loadDraft]);

  const engine = useOneShotEngine({
    draft: composer.draft,
    isComposing: composer.isComposing,
    busy: composer.state === "confirming",
    error: composer.error?.message ?? composer.confirmError ?? null,
    submit: composer.submit,
    tweak: composer.tweak,
    commit: composer.confirm,
    discard: composer.reset,
    toPendingChange: (d) => ({ id: d.draftId, label: d.summary || d.code }),
  });

  return (
    <div className="flex-1 overflow-y-auto bg-white">
      <div className="mx-auto max-w-4xl space-y-6 p-6 pb-32">
        <div>
          <h1 className="font-serif text-2xl font-bold text-[var(--color-primary)]">
            Offers
          </h1>
          <p className="text-sm text-[var(--color-muted)]">
            Run a discount, a free item, or a buy-one-get-one. Describe it in the bar below.
          </p>
        </div>

        {composer.draft && (
          <PromoCard
            draft={composer.draft}
            state={composer.state}
            errorMessage={composer.confirmError ?? undefined}
            onConfirm={composer.confirm}
            onCancel={composer.reset}
            standalone
            pending
          />
        )}

        <ExistingPromos onEdit={setSeedDraft} />
      </div>

      <CommandBar engine={engine} placeholder="20% off orders over $30 this weekend…" />
    </div>
  );
}

type PromoTab = "active" | "all";
type PromoStatus = "live" | "scheduled" | "expired" | "off";

function statusOf(coupon: Coupon, now: number): PromoStatus {
  if (coupon.expiresAt && new Date(coupon.expiresAt).getTime() <= now) return "expired";
  if (!coupon.isActive) return "off";
  if (coupon.startsAt && new Date(coupon.startsAt).getTime() > now) return "scheduled";
  return "live";
}

function ExistingPromos({ onEdit }: { onEdit: (draft: CouponDraft) => void }) {
  const { getToken } = useAuth();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<PromoTab>("active");
  const [printCoupon, setPrintCoupon] = useState<Coupon | null>(null);

  const { data: coupons, isLoading } = useQuery({
    queryKey: ["coupons"],
    queryFn: async () => {
      const token = await getToken();
      if (!token) throw new Error("Not authenticated");
      return fetchCoupons(token);
    },
    staleTime: 15_000,
  });

  const { data: brand } = useQuery({
    queryKey: ["brand"],
    enabled: !!printCoupon,
    queryFn: async () => {
      const token = await getToken();
      if (!token) throw new Error("Not authenticated");
      return fetchBrand(token);
    },
    staleTime: 60_000,
  });

  const { data: storefront } = useQuery({
    queryKey: ["storefront"],
    enabled: !!printCoupon,
    queryFn: async () => {
      const token = await getToken();
      if (!token) throw new Error("Not authenticated");
      return fetchStorefront(token);
    },
    staleTime: 60_000,
  });

  const { data: restaurants } = useQuery({
    queryKey: ["my-restaurants"],
    enabled: !!printCoupon,
    queryFn: () => fetchRestaurants(),
    staleTime: 60_000,
  });

  const toggleMutation = useMutation({
    mutationFn: async (id: string) => {
      const token = await getToken();
      if (!token) throw new Error("Not authenticated");
      return toggleCoupon(id, token);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["coupons"] }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const token = await getToken();
      if (!token) throw new Error("Not authenticated");
      return deleteCoupon(id, token);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["coupons"] }),
  });

  const editMutation = useMutation({
    mutationFn: async (id: string) => {
      const token = await getToken();
      if (!token) throw new Error("Not authenticated");
      return seedCouponDraft(id, token);
    },
    onSuccess: (draft) => onEdit(draft),
  });

  const now = Date.now();
  const enriched = (coupons ?? []).map((c) => ({ coupon: c, status: statusOf(c, now) }));
  const isActiveBucket = (s: PromoStatus) => s === "live" || s === "scheduled";
  const activeCount = enriched.filter((x) => isActiveBucket(x.status)).length;
  const totalCount = enriched.length;
  const visible =
    tab === "active" ? enriched.filter((x) => isActiveBucket(x.status)) : enriched;

  const tabs: Array<{ key: PromoTab; label: string; count: number }> = [
    { key: "active", label: "Active", count: activeCount },
    { key: "all", label: "All", count: totalCount },
  ];

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="font-serif text-base font-bold text-[var(--color-primary)]">
          Your offers
        </h2>
        <div className="flex gap-1 rounded-lg bg-[var(--color-surface)] p-1 text-xs">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                tab === t.key
                  ? "bg-white text-[var(--color-primary)] shadow-sm"
                  : "text-[var(--color-muted)] hover:text-[var(--color-primary)]"
              }`}
            >
              {t.label}
              <span className="ml-1 text-[var(--color-muted)]">{t.count}</span>
            </button>
          ))}
        </div>
      </div>
      {isLoading && (
        <p className="text-sm text-[var(--color-muted)]">Loading…</p>
      )}
      {!isLoading && totalCount === 0 && (
        <p className="rounded-lg bg-[var(--color-surface)] p-4 text-sm text-[var(--color-muted)]">
          No offers yet — describe one above to get started.
        </p>
      )}
      {!isLoading && totalCount > 0 && visible.length === 0 && (
        <p className="rounded-lg bg-[var(--color-surface)] p-4 text-sm text-[var(--color-muted)]">
          Nothing running right now.
        </p>
      )}
      {visible.length > 0 && (
        <ul className="space-y-2">
          {visible.map(({ coupon: c, status }) => (
            <CouponRow
              key={c.id}
              coupon={c}
              status={status}
              onEdit={() => editMutation.mutate(c.id)}
              onPrint={() => setPrintCoupon(c)}
              onToggle={() => toggleMutation.mutate(c.id)}
              onDelete={() => {
                if (
                  confirm(`Delete coupon "${c.code}"? This cannot be undone.`)
                ) {
                  deleteMutation.mutate(c.id);
                }
              }}
              isMutating={
                toggleMutation.isPending ||
                deleteMutation.isPending ||
                editMutation.isPending
              }
            />
          ))}
        </ul>
      )}
      {printCoupon && (
        <PromoCardPrintDialog
          coupons={coupons ?? [printCoupon]}
          initialCouponId={printCoupon.id}
          brand={brand}
          restaurant={(restaurants ?? [])[0]}
          storefront={storefront}
          onClose={() => setPrintCoupon(null)}
        />
      )}
    </div>
  );
}

function CouponRow({
  coupon,
  status,
  onEdit,
  onPrint,
  onToggle,
  onDelete,
  isMutating,
}: {
  coupon: Coupon;
  status: PromoStatus;
  onEdit: () => void;
  onPrint: () => void;
  onToggle: () => void;
  onDelete: () => void;
  isMutating: boolean;
}) {
  const discount =
    coupon.discountType === "PERCENTAGE"
      ? `${coupon.discountValue}% off`
      : coupon.discountType === "FIXED_AMOUNT"
        ? `${formatPrice(coupon.discountValue)} off`
        : coupon.discountValue === 100
          ? "Free item with order"
          : `${coupon.discountValue}% off bonus item`;

  return (
    <li className="rounded-lg border border-[var(--color-border)] bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <code className="rounded bg-[var(--color-surface)] px-2 py-0.5 font-mono text-sm font-semibold text-[var(--color-primary)]">
              {coupon.code}
            </code>
            <StatusBadge status={status} />
            {coupon.discountType === "BOGO" && (
              <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs text-blue-700">
                BOGO
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-[var(--color-primary)]">{discount}</p>
          <CouponMeta coupon={coupon} />
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <ToggleSwitch
            checked={coupon.isActive}
            onChange={onToggle}
            disabled={isMutating}
            label={coupon.isActive ? "Deactivate promo" : "Activate promo"}
          />
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onPrint}
              disabled={isMutating}
              aria-label="Print promo cards"
              title="Print promo cards"
              className="text-[var(--color-muted)] hover:text-[var(--color-primary)] disabled:opacity-50"
            >
              <Printer className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onEdit}
              disabled={isMutating}
              className="text-xs text-[var(--color-muted)] hover:text-[var(--color-primary)] hover:underline disabled:opacity-50"
            >
              Edit
            </button>
            <button
              type="button"
              onClick={onDelete}
              disabled={isMutating}
              className="text-xs text-red-600 hover:underline disabled:opacity-50"
            >
              Delete
            </button>
          </div>
        </div>
      </div>
    </li>
  );
}

function StatusBadge({ status }: { status: PromoStatus }) {
  if (status === "live") return null;
  const styles: Record<Exclude<PromoStatus, "live">, { cls: string; label: string }> = {
    scheduled: { cls: "bg-blue-50 text-blue-700", label: "Scheduled" },
    expired: { cls: "bg-gray-100 text-[var(--color-muted)]", label: "Expired" },
    off: { cls: "bg-amber-50 text-amber-800", label: "Off" },
  };
  const { cls, label } = styles[status];
  return <span className={`rounded-full px-2 py-0.5 text-xs ${cls}`}>{label}</span>;
}

function ToggleSwitch({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      disabled={disabled}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
        checked ? "bg-emerald-500" : "bg-gray-300"
      }`}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
          checked ? "translate-x-5" : "translate-x-0.5"
        }`}
      />
    </button>
  );
}

function CouponMeta({ coupon }: { coupon: Coupon }) {
  const bits: string[] = [];
  if (coupon.minOrderInCents)
    bits.push(`min ${formatPrice(coupon.minOrderInCents)}`);
  if (coupon.maxUsages)
    bits.push(`${coupon.usageCount}/${coupon.maxUsages} used`);
  else if (coupon.usageCount > 0) bits.push(`${coupon.usageCount} used`);
  if (coupon.perCustomerLimit) bits.push(`${coupon.perCustomerLimit}/customer`);
  if (coupon.expiresAt) bits.push(`expires ${coupon.expiresAt.slice(0, 10)}`);
  if (coupon.itemRestrictions) {
    const items = coupon.itemRestrictions.menuItemIds?.length ?? 0;
    const cats = coupon.itemRestrictions.categoryIds?.length ?? 0;
    if (items + cats > 0) bits.push(`${items + cats} restricted`);
  }
  if (coupon.customerEligibility) {
    const e = coupon.customerEligibility;
    if (e.firstOrderOnly) bits.push("first order only");
    else if (e.requireMember) bits.push("members only");
    if (e.minLifetimeOrders) bits.push(`${e.minLifetimeOrders}+ orders`);
    if (e.minLoyaltyPoints) bits.push(`${e.minLoyaltyPoints}+ pts`);
  }
  if (bits.length === 0) return null;
  return (
    <p className="mt-1 text-xs text-[var(--color-muted)]">{bits.join(" • ")}</p>
  );
}
