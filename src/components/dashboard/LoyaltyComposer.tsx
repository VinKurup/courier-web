import { useState, useEffect, useRef } from 'react'
import { useLoyaltyComposer } from '#/hooks/use-loyalty-composer'
import type { LoyaltyDraft } from '#/lib/api'

const PLACEHOLDER_EXAMPLES = [
  'Set up a simple rewards program',
  '1 point per dollar, 100 points for $5 off',
  'Make our rewards more generous',
  'Pizza Points — earn 2 points per dollar',
  'Turn loyalty off for now',
]

interface Props {
  onActivated?: () => void
}

/**
 * Magic surface for loyalty program setup.
 *
 * One input → one structured-output LLM call → one card. Activate calls
 * /loyalty/confirm with just the draftId. Mirrors PromoComposer.
 */
export function LoyaltyComposer({ onActivated }: Props) {
  const composer = useLoyaltyComposer({ onActivated })
  const [input, setInput] = useState('')
  const [placeholderIdx, setPlaceholderIdx] = useState(0)
  const [tweaking, setTweaking] = useState(false)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (composer.draft || composer.isComposing || composer.error) return
    const id = setInterval(() => {
      setPlaceholderIdx((i) => (i + 1) % PLACEHOLDER_EXAMPLES.length)
    }, 4000)
    return () => clearInterval(id)
  }, [composer.draft, composer.isComposing, composer.error])

  const handleSubmit = () => {
    const text = input.trim()
    if (!text || composer.isComposing) return
    setInput('')
    setTweaking(false)
    if (tweaking && composer.draft) {
      composer.tweak(text)
    } else {
      composer.submit(text)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSubmit()
    }
  }

  const handleTweak = () => {
    setTweaking(true)
    setInput(composer.lastPrompt ? `${composer.lastPrompt} — ` : '')
    setTimeout(() => inputRef.current?.focus(), 0)
  }

  const handleStartOver = () => {
    composer.reset()
    setInput('')
    setTweaking(false)
    setTimeout(() => inputRef.current?.focus(), 0)
  }

  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="font-serif text-lg font-bold text-[var(--color-primary)]">
            {composer.draft
              ? tweaking
                ? 'Tweaking your program'
                : 'Your rewards program is ready'
              : 'Compose a rewards program'}
          </h2>
          <p className="text-xs text-[var(--color-muted)]">
            {composer.draft
              ? 'Review the details below and click Activate to apply.'
              : 'Describe what you want. The program card appears below.'}
          </p>
        </div>
        {composer.draft && composer.state !== 'confirming' && (
          <button
            type="button"
            onClick={handleStartOver}
            className="text-xs text-[var(--color-muted)] hover:text-[var(--color-primary)] hover:underline"
          >
            Start over
          </button>
        )}
      </div>

      {(!composer.draft || tweaking) && (
        <div className="rounded-lg border border-[var(--color-border)] bg-white">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={tweaking ? 'What should change?' : PLACEHOLDER_EXAMPLES[placeholderIdx]}
            disabled={composer.isComposing}
            rows={2}
            className="block w-full resize-none rounded-t-lg px-4 py-3 text-base focus:outline-none disabled:opacity-50"
          />
          <div className="flex items-center justify-between border-t border-[var(--color-border)] px-3 py-2">
            <span className="text-xs text-[var(--color-muted)]">
              {composer.isComposing ? '✨ Drafting your program…' : '↵ to draft'}
            </span>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={composer.isComposing || !input.trim()}
              className="rounded-md bg-[var(--color-primary)] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-gray-800 disabled:opacity-50"
            >
              {composer.isComposing ? 'Drafting…' : tweaking ? 'Refine' : 'Draft'}
            </button>
          </div>
        </div>
      )}

      {composer.error && !composer.isComposing && (
        <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
          <p className="text-amber-900">{composer.error.message}</p>
          {composer.error.suggestions.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {composer.error.suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setInput(s)
                    setTimeout(() => inputRef.current?.focus(), 0)
                  }}
                  className="rounded-full border border-amber-300 bg-white px-2.5 py-1 text-xs text-amber-900 transition hover:bg-amber-100"
                >
                  Try: {s}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {composer.draft && !tweaking && (
        <div className="mt-4">
          <LoyaltyDraftCard
            draft={composer.draft}
            state={composer.state}
            errorMessage={composer.confirmError ?? undefined}
            onConfirm={composer.confirm}
            onCancel={composer.cancel}
            onTweak={composer.state === 'pending' ? handleTweak : undefined}
          />
        </div>
      )}
    </div>
  )
}

interface DraftCardProps {
  draft: LoyaltyDraft
  state: 'pending' | 'confirming' | 'confirmed' | 'cancelled' | 'error'
  errorMessage?: string
  onConfirm: () => void
  onCancel: () => void
  onTweak?: () => void
}

function LoyaltyDraftCard({ draft, state, errorMessage, onConfirm, onCancel, onTweak }: DraftCardProps) {
  const verb = state === 'confirming' ? 'Activating…' : 'Activate'
  const earnLabel =
    draft.earnMode === 'PER_ORDER'
      ? `${draft.earnPointsPerOrder} pt/order`
      : `${draft.earnRatePointsPerDollar} pt/$1`

  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-white p-5 shadow-sm">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-xs font-medium uppercase tracking-wide text-[var(--color-muted)]">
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
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-[var(--color-muted)]">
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

      {state === 'confirmed' && <p className="mt-3 text-xs font-medium text-emerald-700">✓ Applied</p>}
      {state === 'cancelled' && (
        <p className="mt-3 text-xs text-[var(--color-muted)]">Cancelled — re-prompt to try again.</p>
      )}
      {state === 'error' && (
        <p className="mt-3 text-xs text-red-600">
          {errorMessage ?? 'Failed to apply. Drafts expire after 10 minutes — re-prompt to get a fresh one.'}
        </p>
      )}

      {(state === 'pending' || state === 'confirming') && (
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
