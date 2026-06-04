import { formatPrice } from '#/lib/api'
import type { CouponDraft } from '#/lib/api'

export type PromoCardState = 'pending' | 'confirming' | 'confirmed' | 'cancelled' | 'error'

interface Props {
  draft: CouponDraft
  state: PromoCardState
  errorMessage?: string
  onConfirm: () => void
  onCancel: () => void
  onTweak?: () => void
  /** When true, the card renders without surrounding chat-bubble alignment. Used by the magic composer. */
  standalone?: boolean
  /** Bar-staged proposal: dashed border, no inline action buttons (commit via ConfirmStrip). */
  pending?: boolean
}

const RISK_FLAG_LABELS: Record<string, string> = {
  FULL_DISCOUNT: '100% off',
  AGGRESSIVE_DISCOUNT: 'Heavy discount',
  NO_EXPIRY: 'No expiry',
  UNLIMITED_USES: 'Unlimited uses',
  BROAD_SCOPE: 'No order minimum',
}

/**
 * Renders a coupon draft as a confirm card. Used in the promos CommandBar flow —
 * as a read-only pending proposal (pending) above the offers list, with commit
 * handled by the ConfirmStrip. Server-computed risk flags
 * surface as yellow chips above the action buttons — surfacing, not blocking.
 *
 * Confirm hits POST /v1/coupons/confirm with just the draftId. The operator's
 * click is the only path that commits; nothing about this card can write
 * directly.
 */
export function PromoCard({
  draft,
  state,
  errorMessage,
  onConfirm,
  onCancel,
  onTweak,
  standalone = false,
  pending = false,
}: Props) {
  const discount = formatDiscount(draft)
  const verb = draft.updateOfCouponId ? 'Update' : 'Activate'
  const verbActive = state === 'confirming' ? `${verb.replace(/e$/, '')}ing…` : verb

  const containerClass = standalone
    ? `rounded-xl border bg-white p-5 shadow-sm ${pending ? 'border-dashed border-[var(--color-primary)]/50' : 'border-[var(--color-border)]'}`
    : 'flex justify-start'
  const innerClass = standalone
    ? ''
    : 'w-full max-w-[95%] rounded-lg border border-[var(--color-border)] bg-white p-3 shadow-sm'

  const card = (
    <div className={standalone ? '' : innerClass}>
      <div className="mb-2 flex items-center justify-between">
        <p className="text-xs font-medium text-[var(--color-muted)]">
          {draft.updateOfCouponId ? 'Update offer — review and confirm' : 'New offer — review and activate'}
        </p>
        <code className="rounded bg-[var(--color-surface)] px-2 py-0.5 font-mono text-xs text-[var(--color-primary)]">
          {draft.code}
        </code>
      </div>

      <p className={standalone ? 'text-2xl font-bold text-[var(--color-primary)]' : 'text-base font-semibold text-[var(--color-primary)]'}>
        {discount}
      </p>

      {draft.summary && standalone && (
        <p className="mt-1 text-sm text-[var(--color-muted)]">{draft.summary}</p>
      )}

      <dl className={`mt-3 grid gap-x-3 gap-y-1 text-xs ${standalone ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2'}`}>
        {draft.minOrderInCents != null && (
          <Row label="Min order">{formatPrice(draft.minOrderInCents)}</Row>
        )}
        {draft.maxUsages != null && <Row label="Max uses">{draft.maxUsages}</Row>}
        {draft.perCustomerLimit != null && (
          <Row label="Per customer">{draft.perCustomerLimit}</Row>
        )}
        {draft.startsAt && <Row label="Starts">{draft.startsAt.slice(0, 10)}</Row>}
        {draft.expiresAt && <Row label="Expires">{draft.expiresAt.slice(0, 10)}</Row>}
        {draft.itemRestrictions && (
          <Row label="Applies to">{describeRestrictions(draft.itemRestrictions)}</Row>
        )}
        {draft.freeItem && (
          <Row label="Free item">
            {draft.freeItem.quantity > 1 ? `${draft.freeItem.quantity}× ` : ''}item
          </Row>
        )}
        {draft.customerEligibility && (
          <Row label="Eligible">{describeEligibility(draft.customerEligibility)}</Row>
        )}
      </dl>

      {draft.riskFlags && draft.riskFlags.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {draft.riskFlags.map((flag) => (
            <span
              key={flag}
              className="inline-flex items-center rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800"
              title="Server-computed warning. Review before activating."
            >
              ⚠ {RISK_FLAG_LABELS[flag] ?? flag}
            </span>
          ))}
        </div>
      )}

      {!pending && state === 'confirmed' && (
        <p className="mt-3 text-xs font-medium text-emerald-700">✓ Published</p>
      )}
      {!pending && state === 'cancelled' && (
        <p className="mt-3 text-xs text-[var(--color-muted)]">
          Cancelled — re-prompt if you change your mind.
        </p>
      )}
      {!pending && state === 'error' && (
        <p className="mt-3 text-xs text-red-600">
          {errorMessage ?? 'Failed to confirm. Drafts expire after 10 minutes — re-prompt to get a fresh one.'}
        </p>
      )}

      {!pending && (state === 'pending' || state === 'confirming') && (
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onConfirm}
            disabled={state === 'confirming'}
            className="rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-white transition hover:bg-gray-800 disabled:opacity-50"
          >
            {verbActive}
          </button>
          {onTweak && (
            <button
              type="button"
              onClick={onTweak}
              disabled={state === 'confirming'}
              className="rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm text-[var(--color-primary)] transition hover:border-[var(--color-primary)] disabled:opacity-50"
            >
              Tweak
            </button>
          )}
          <button
            type="button"
            onClick={onCancel}
            disabled={state === 'confirming'}
            className="rounded-lg px-4 py-2 text-sm text-[var(--color-muted)] transition hover:text-[var(--color-primary)] disabled:opacity-50"
          >
            {onTweak ? 'Discard' : 'Cancel'}
          </button>
        </div>
      )}
    </div>
  )

  if (standalone) return <div className={containerClass}>{card}</div>
  return <div className={containerClass}>{card}</div>
}

function formatDiscount(draft: CouponDraft): string {
  if (draft.discountType === 'PERCENTAGE') return `${draft.discountValue}% off`
  if (draft.discountType === 'FIXED_AMOUNT') return `${formatPrice(draft.discountValue)} off`
  if (draft.discountType === 'BOGO') {
    return draft.discountValue === 100 ? 'Free item with order' : `${draft.discountValue}% off bonus item`
  }
  return ''
}

function describeRestrictions(r: { menuItemIds?: string[]; categoryIds?: string[] }): string {
  const items = r.menuItemIds?.length ?? 0
  const cats = r.categoryIds?.length ?? 0
  const parts: string[] = []
  if (items) parts.push(`${items} item${items > 1 ? 's' : ''}`)
  if (cats) parts.push(`${cats} categor${cats > 1 ? 'ies' : 'y'}`)
  return parts.join(', ')
}

function describeEligibility(e: {
  requireMember?: boolean
  firstOrderOnly?: boolean
  minLifetimeOrders?: number
  minLoyaltyPoints?: number
}): string {
  const parts: string[] = []
  if (e.firstOrderOnly) parts.push('First order only')
  else if (e.requireMember) parts.push('Members only')
  if (e.minLifetimeOrders) parts.push(`${e.minLifetimeOrders}+ orders`)
  if (e.minLoyaltyPoints) parts.push(`${e.minLoyaltyPoints}+ pts`)
  return parts.join(', ') || '—'
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-[var(--color-muted)]">{label}</dt>
      <dd className="text-right text-[var(--color-primary)]">{children}</dd>
    </>
  )
}
