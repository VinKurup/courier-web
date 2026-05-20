/**
 * Single dynamic status line rendered while the agent is working.
 *
 * Replaces the dev-style "running…" pill on individual tool calls. The label
 * swaps in place as each new tool call starts; when no tool is running yet,
 * we show a generic "Thinking…". Styled as quiet inline text with a three-dot
 * pulse and a shimmer gradient on the label itself — a real loading
 * affordance instead of `animate-pulse` opacity flicker.
 */

interface Props {
  label: string
}

export function ActivityLine({ label }: Props) {
  return (
    <div
      className="flex items-center gap-2 py-1 text-sm"
      role="status"
      aria-live="polite"
    >
      <span className="inline-flex items-center gap-1" aria-hidden="true">
        <span className="agent-dot" />
        <span className="agent-dot" />
        <span className="agent-dot" />
      </span>
      <span className="agent-shimmer-text font-medium">{label}</span>
    </div>
  )
}
