interface Props {
  count: number
  busy?: boolean
  /** Commit-button verb. Default 'Confirm'. */
  label?: string
  /** Replaces the "N changes ready" text when set (e.g. "Unpublished changes"). */
  summary?: string
  /** Optional subtitle shown next to the count (e.g. audience size). */
  detail?: string
  onConfirm: () => void
  onDiscard: () => void
}

/**
 * The single, consistent commit surface: shows how many bar-driven changes are
 * staged and lets the operator apply or drop them all. Renders nothing when
 * there's nothing pending. Sits just above the CommandBar.
 */
export function ConfirmStrip({ count, busy, label = 'Confirm', summary, detail, onConfirm, onDiscard }: Props) {
  if (count <= 0) return null
  // Simple gerund: strip a trailing 'e' before 'ing'. Correct for the labels in
  // use ('Confirm' → 'Confirming…', 'Send' → 'Sending…'). Labels that need
  // consonant doubling (e.g. 'Submit') would need an explicit override here.
  const busyLabel = `${label.replace(/e$/, '')}ing…`
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg bg-[var(--color-primary)] px-3 py-2 text-white shadow-lg">
      <span className="text-xs font-medium">
        {summary ?? `${count} change${count === 1 ? '' : 's'} ready`}
        {detail && <><span className="mx-1 font-normal text-white/80">·</span><span className="font-normal text-white/80">{detail}</span></>}
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onDiscard}
          disabled={busy}
          className="rounded-md border border-white/30 px-2.5 py-1 text-xs text-white/90 transition hover:bg-white/10 disabled:opacity-50"
        >
          Discard
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          className="rounded-md bg-white px-3 py-1 text-xs font-semibold text-[var(--color-primary)] transition hover:bg-gray-100 disabled:opacity-50"
        >
          {busy ? busyLabel : label}
        </button>
      </div>
    </div>
  )
}
