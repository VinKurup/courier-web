import type { MenuChangeOp } from '#/lib/api'
import type { AgentMessage, StreamingBlock } from './use-agent-chat'

export interface Attachment {
  url: string
  kind: 'pdf' | 'image'
  filename: string
}

export interface ThreadMessage {
  role: 'user' | 'assistant'
  content: string
}

export interface PendingChange {
  id: string
  label: string
}

/**
 * The single interface CommandBar renders against. Both engine families
 * (agentic, one-shot) implement it; the bar never knows which is behind it.
 */
export interface EngineAdapter {
  submit: (text: string, attachments?: Attachment[]) => void
  status: 'idle' | 'working'
  /** Streaming assistant text — agentic only; null for one-shot. */
  replyText: string | null
  /** Conversation history — [] for one-shot. */
  threadMessages: ThreadMessage[]
  /** Staged proposals; drives the confirm strip count and (per page) in-view cards. */
  pendingChanges: PendingChange[]
  error: string | null
  confirm: () => void
  discard: () => void
  /** True mid confirm/discard (or mid-compose) — disables the strip. */
  busy: boolean
  /** Whether the thread expand affordance is offered. */
  expandable: boolean
  capabilities: { attachments: boolean }
  /** Commit-button verb. Defaults to 'Confirm' in ConfirmStrip. */
  commitLabel?: string
  /** Replaces the strip's "N changes ready" text (e.g. "Unpublished changes"). */
  commitSummary?: string
  /** Optional subtitle next to the count, e.g. "to 1,240 subscribers". */
  commitDetail?: string
}

export function opsToPendingChanges(ops: MenuChangeOp[] | null | undefined): PendingChange[] {
  return (ops ?? []).map((op) => ({ id: op.opId, label: op.summary }))
}

export function blocksToReplyText(blocks: StreamingBlock[]): string | null {
  const text = blocks
    .filter((b): b is Extract<StreamingBlock, { type: 'text' }> => b.type === 'text')
    .map((b) => b.content)
    .join('')
  return text.length > 0 ? text : null
}

export function messagesToThread(messages: AgentMessage[]): ThreadMessage[] {
  return messages
    .filter((m): m is AgentMessage & { role: 'user' | 'assistant' } =>
      m.role === 'user' || (m.role === 'assistant' && !!m.content),
    )
    .map((m) => ({ role: m.role, content: m.content }))
}
