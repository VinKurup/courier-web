import { useState, useRef, useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import ReactMarkdown from 'react-markdown'
import { useAgentChat } from '#/hooks/use-agent-chat'
import { useMenuChangeSet } from '#/hooks/use-menu-change-set'
import { ConfirmStrip } from './ConfirmStrip'

interface Props {
  restaurantId: string
  context: string
}

/**
 * Bottom-docked command bar for the menu page. Type an instruction → the menu
 * agent stages changes → they appear as pending rows above and in the confirm
 * strip. The conversation is tucked: collapsed by default, expands upward.
 */
export function CommandBar({ restaurantId, context }: Props) {
  const queryClient = useQueryClient()
  const { messages, streamingBlocks, isStreaming, error, sendMessage } = useAgentChat({
    agentType: 'menu',
    onStreamEnd: () => {
      queryClient.invalidateQueries({ queryKey: ['menu-change-set'] })
      queryClient.invalidateQueries({ queryKey: ['menu', restaurantId] })
    },
  })
  const { changeSet, confirm, discard, isMutating } = useMenuChangeSet(restaurantId)
  const pendingCount = changeSet?.ops.length ?? 0

  const [input, setInput] = useState('')
  const [expanded, setExpanded] = useState(false)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const threadRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (expanded && threadRef.current) threadRef.current.scrollTop = threadRef.current.scrollHeight
  }, [messages, streamingBlocks, expanded])

  const hasThread = messages.length > 0 || streamingBlocks.length > 0
  const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant' && m.content)
  const streamingText = streamingBlocks.filter((b) => b.type === 'text').map((b) => (b.type === 'text' ? b.content : '')).join('')

  const statusLabel = isStreaming ? 'Working…' : null
  const replyText = streamingText || (isStreaming ? '' : lastAssistant?.content) || ''

  const handleSend = () => {
    const text = input.trim()
    if (!text || isStreaming) return
    setInput('')
    sendMessage(text, context)
  }
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center px-4 pb-4">
      <div className="pointer-events-auto w-full max-w-3xl">
        {/* Tucked thread (expanded) */}
        {expanded && hasThread && (
          <div
            ref={threadRef}
            className="mb-2 max-h-[50vh] overflow-y-auto rounded-xl border border-[var(--color-border)] bg-white p-3 shadow-xl"
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-wide text-[var(--color-muted)]">Conversation</span>
              <button type="button" onClick={() => setExpanded(false)} className="text-xs text-[var(--color-muted)] hover:text-[var(--color-primary)]">
                Collapse ▾
              </button>
            </div>
            <div className="space-y-2">
              {messages.filter((m) => m.role === 'user' || (m.role === 'assistant' && m.content)).map((m, i) => (
                <Bubble key={i} role={m.role as 'user' | 'assistant'} content={m.content} />
              ))}
              {streamingText && <Bubble role="assistant" content={streamingText} />}
            </div>
          </div>
        )}

        {/* Collapsed reply bubble (single latest line) */}
        {!expanded && replyText && (
          <div className="mb-2 max-w-[85%] rounded-xl bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-primary)] shadow">
            <ReactMarkdown>{replyText}</ReactMarkdown>
          </div>
        )}

        {/* Confirm strip */}
        {pendingCount > 0 && (
          <div className="mb-2">
            <ConfirmStrip
              count={pendingCount}
              busy={isMutating}
              onConfirm={() => confirm()}
              onDiscard={() => discard()}
            />
          </div>
        )}

        {error && (
          <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-600 shadow">{error}</div>
        )}

        {/* The bar */}
        <div className="flex items-center gap-2 rounded-full border border-[var(--color-primary)] bg-white px-2 py-1.5 shadow-lg">
          <textarea
            ref={inputRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isStreaming}
            placeholder={statusLabel ?? 'Add a Margherita pizza, $14…'}
            className="flex-1 resize-none bg-transparent px-3 py-1.5 text-sm focus:outline-none disabled:opacity-60"
          />
          {hasThread && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-label={expanded ? 'Collapse conversation' : 'Expand conversation'}
              className="shrink-0 rounded-full px-2 py-1 text-xs text-[var(--color-muted)] hover:text-[var(--color-primary)]"
            >
              {expanded ? '▾' : '▴'}
            </button>
          )}
          <button
            type="button"
            onClick={handleSend}
            disabled={isStreaming || !input.trim()}
            className="shrink-0 rounded-full bg-[var(--color-primary)] px-4 py-1.5 text-sm font-medium text-white transition hover:bg-gray-800 disabled:opacity-50"
          >
            {isStreaming ? '…' : 'Send'}
          </button>
        </div>
      </div>
    </div>
  )
}

function Bubble({ role, content }: { role: 'user' | 'assistant'; content: string }) {
  if (role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-lg bg-[var(--color-primary)] px-3 py-2 text-sm text-white">{content}</div>
      </div>
    )
  }
  return (
    <div className="flex justify-start">
      <div className="max-w-[85%] text-sm text-[var(--color-primary)]">
        <ReactMarkdown>{content}</ReactMarkdown>
      </div>
    </div>
  )
}
