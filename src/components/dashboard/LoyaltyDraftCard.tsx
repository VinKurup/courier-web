import type { LoyaltyDraft } from '#/lib/api'

interface Props {
  draft: LoyaltyDraft
  state: 'pending' | 'confirming' | 'confirmed' | 'cancelled' | 'error'
  errorMessage?: string
  onConfirm: () => void
  onCancel: () => void
  onTweak?: () => void
  /** Bar-staged proposal: dashed border, no inline action buttons (commit via ConfirmStrip). */
  pending?: boolean
}

export function LoyaltyDraftCard({ draft, state, errorMessage, onConfirm, onCancel, onTweak, pending = false }: Props) {
  const verb = state === 'confirming' ? 'Activating…' : 'Activate'
  const earnLabel =
    draft.earnMode === 'PER_ORDER'
      ? `${draft.earnPointsPerOrder} pt/order`
      : `${draft.earnRatePointsPerDollar} pt/$1`

  return (
    <div className={`rounded-xl border bg-white p-5 shadow-sm ${pending ? 'border-dashed border-[var(--color-primary)]/50' : 'border-[var(--color-border)]'}`}>
      <div className="mb-2 flex items-center justify-between">
        <p className="text-xs font-medium text-[var(--color-muted)]">
          Rewards program — review and activate
        </p>
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-medium ${
            draft.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-[var(--color-muted)]'
          }`}
        >
          {draft.isActive ? 'On' : 'Off'}
        </span>
      </div>

      <p className="text-2xl font-bold text-[var(--color-primary)]">{draft.name}</p>

      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
        <Row label="Earn">{earnLabel}</Row>
        <Row label="Rewards">{draft.rewards.length}</Row>
      </dl>

      {draft.rewards.length > 0 && (
        <div className="mt-4">
          <p className="mb-2 text-xs font-medium text-[var(--color-muted)]">
            Reward catalog
          </p>
          <ul className="divide-y divide-[var(--color-border)] rounded-lg border border-[var(--color-border)]">
            {draft.rewards.map((r) => (
              <li key={`${r.menuItemId}-${r.name}`} className="flex items-center justify-between px-3 py-2 text-sm">
                <span className="text-[var(--color-primary)]">{r.name}</span>
                <span className="font-medium text-[var(--color-primary)]">{r.pointCost} pts</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {draft.riskFlags.length > 0 && (
        <div className="mt-3 flex flex-col gap-1.5">
          {draft.riskFlags.map((flag) => (
            <span
              key={flag}
              className="inline-flex items-start rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-800"
            >
              ⚠ {flag}
            </span>
          ))}
        </div>
      )}

      {!pending && state === 'confirmed' && <p className="mt-3 text-xs font-medium text-emerald-700">✓ Applied</p>}
      {!pending && state === 'cancelled' && (
        <p className="mt-3 text-xs text-[var(--color-muted)]">Cancelled — re-prompt to try again.</p>
      )}
      {!pending && state === 'error' && (
        <p className="mt-3 text-xs text-red-600">
          {errorMessage ?? 'Failed to apply. Drafts expire after 10 minutes — re-prompt to get a fresh one.'}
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
            {verb}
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
            Discard
          </button>
        </div>
      )}
    </div>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-[var(--color-muted)]">{label}</dt>
      <dd className="text-[var(--color-primary)]">{children}</dd>
    </>
  )
}
