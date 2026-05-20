import { useState } from 'react'

export interface ChangeEntry {
  /** Stable id per tool call; used for React keys. */
  id: string
  label: string
  isError: boolean
}

/**
 * One persisted line representing a completed write tool. Replaces the
 * green/red dev pill with a quiet receipt — ✓ + plain-English action.
 */
export function ChangeRow({ entry }: { entry: ChangeEntry }) {
  return (
    <div
      className={`flex items-start gap-2 py-0.5 text-sm ${
        entry.isError ? 'text-red-600' : 'text-[var(--color-primary)]'
      }`}
    >
      <span
        className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center text-xs font-semibold ${
          entry.isError ? 'text-red-600' : 'text-emerald-600'
        }`}
        aria-hidden="true"
      >
        {entry.isError ? '✕' : '✓'}
      </span>
      <span>{entry.label}</span>
    </div>
  )
}

/**
 * Renders a batch of completed write tool calls. With 1–2 entries we show
 * them as a flat list of {@link ChangeRow}s. With 3+ we collapse into a
 * single summary header with an expand toggle — meant for bulk operations
 * like "add 5 lunch specials" so the receipt stays glanceable.
 */
export function TurnSummary({ entries }: { entries: ChangeEntry[] }) {
  const [expanded, setExpanded] = useState(false)

  if (entries.length === 0) return null

  if (entries.length <= 2) {
    return (
      <div className="space-y-0.5">
        {entries.map((e) => (
          <ChangeRow key={e.id} entry={e} />
        ))}
      </div>
    )
  }

  const errors = entries.filter((e) => e.isError).length
  const successes = entries.length - errors
  const headline =
    errors === 0
      ? `${successes} changes made`
      : successes === 0
        ? `${errors} ${errors === 1 ? 'change' : 'changes'} failed`
        : `${successes} done, ${errors} failed`

  return (
    <div>
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center gap-2 py-0.5 text-left text-sm text-[var(--color-primary)] hover:text-[var(--color-accent-dark)]"
        aria-expanded={expanded}
      >
        <span
          className={`inline-flex h-4 w-4 shrink-0 items-center justify-center text-xs font-semibold ${
            errors === 0 ? 'text-emerald-600' : errors === entries.length ? 'text-red-600' : 'text-amber-600'
          }`}
          aria-hidden="true"
        >
          {errors === 0 ? '✓' : errors === entries.length ? '✕' : '!'}
        </span>
        <span className="font-medium">{headline}</span>
        <span
          className={`ml-auto text-xs text-[var(--color-muted)] transition-transform ${expanded ? 'rotate-90' : ''}`}
          aria-hidden="true"
        >
          ›
        </span>
      </button>
      {expanded && (
        <div className="mt-1 ml-6 space-y-0.5 border-l border-[var(--color-border)] pl-3">
          {entries.map((e) => (
            <ChangeRow key={e.id} entry={e} />
          ))}
        </div>
      )}
    </div>
  )
}
