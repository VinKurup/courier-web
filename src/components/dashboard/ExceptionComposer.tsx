import { useEffect, useRef, useState } from 'react'
import { useExceptionComposer } from '#/hooks/use-exception-composer'
import type { ExceptionDraft } from '#/lib/api'

const PLACEHOLDER_EXAMPLES = [
  "Canada Day, we're closed",
  'Closing 5pm Friday for a private event',
  'Closed Dec 25 and 26',
  'Opening late at noon on Sunday',
  'Closed all next week — vacation',
]

interface Props {
  restaurantId: string | null
  onActivated?: () => void
}

/**
 * Magic-input composer for operating-hour exceptions. Mirrors PromoComposer:
 * one sentence → one structured draft → one card. The card surfaces the date,
 * closed/open times, and reason; Activate writes the OperatingException row.
 */
export function ExceptionComposer({ restaurantId, onActivated }: Props) {
  const composer = useExceptionComposer({ restaurantId, onActivated })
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
                ? 'Tweaking your exception'
                : 'Your exception is ready'
              : 'Add a holiday or one-off change'}
          </h2>
          <p className="text-xs text-[var(--color-muted)]">
            {composer.draft
              ? 'Review the details below and click Activate to publish.'
              : 'Describe a closure or override. The card appears below.'}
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
            placeholder={
              tweaking ? 'What should change?' : PLACEHOLDER_EXAMPLES[placeholderIdx]
            }
            disabled={composer.isComposing || !restaurantId}
            rows={2}
            className="block w-full resize-none rounded-t-lg px-4 py-3 text-base focus:outline-none disabled:opacity-50"
          />
          <div className="flex items-center justify-between border-t border-[var(--color-border)] px-3 py-2">
            <span className="text-xs text-[var(--color-muted)]">
              {composer.isComposing ? '✨ Drafting your exception…' : '↵ to draft'}
            </span>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={composer.isComposing || !input.trim() || !restaurantId}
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
          <ExceptionCard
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

interface CardProps {
  draft: ExceptionDraft
  state: 'pending' | 'confirming' | 'confirmed' | 'cancelled' | 'error'
  errorMessage?: string
  onConfirm: () => void
  onCancel: () => void
  onTweak?: () => void
}

function ExceptionCard({
  draft,
  state,
  errorMessage,
  onConfirm,
  onCancel,
  onTweak,
}: CardProps) {
  const headline = draft.isClosed
    ? 'Closed all day'
    : draft.openTime && draft.closeTime
      ? `${draft.openTime}–${draft.closeTime}`
      : 'Open with custom hours'

  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-white p-5 shadow-sm">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-xs font-medium uppercase tracking-wide text-[var(--color-muted)]">
          New exception — review and activate
        </p>
        <code className="rounded bg-[var(--color-surface)] px-2 py-0.5 font-mono text-xs text-[var(--color-primary)]">
          {draft.date}
        </code>
      </div>

      <p className="text-2xl font-bold text-[var(--color-primary)]">{headline}</p>
      {draft.reason && (
        <p className="mt-1 text-sm text-[var(--color-muted)]">{draft.reason}</p>
      )}

      {state === 'confirmed' && (
        <p className="mt-3 text-xs font-medium text-emerald-700">✓ Published</p>
      )}
      {state === 'cancelled' && (
        <p className="mt-3 text-xs text-[var(--color-muted)]">
          Cancelled — re-prompt if you change your mind.
        </p>
      )}
      {state === 'error' && (
        <p className="mt-3 text-xs text-red-600">
          {errorMessage ?? 'Failed to confirm. Drafts expire after 10 minutes — re-prompt to get a fresh one.'}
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
            {state === 'confirming' ? 'Activating…' : 'Activate'}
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
}
