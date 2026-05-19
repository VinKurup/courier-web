import { useState, useRef, useEffect } from 'react'
import { useAuth } from '@clerk/react'
import ReactMarkdown, { type Components } from 'react-markdown'
import { useAgentChat, type StreamingBlock, type AgentMessage } from '#/hooks/use-agent-chat'
import { confirmCouponDraft } from '#/lib/api'
import type { CouponDraft } from '#/lib/api'
import { PromoCard, type PromoCardState } from './PromoCard'

const MARKDOWN_COMPONENTS: Components = {
  p: ({ children }) => <p className="mb-2 last:mb-0 whitespace-pre-wrap">{children}</p>,
  strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
  em: ({ children }) => <em className="italic">{children}</em>,
  ul: ({ children }) => <ul className="my-1 ml-4 list-disc space-y-0.5">{children}</ul>,
  ol: ({ children }) => <ol className="my-1 ml-4 list-decimal space-y-0.5">{children}</ol>,
  li: ({ children }) => <li>{children}</li>,
  code: ({ children }) => (
    <code className="rounded bg-[var(--color-surface)] px-1 py-0.5 font-mono text-[0.85em]">{children}</code>
  ),
  pre: ({ children }) => (
    <pre className="my-1 overflow-x-auto rounded bg-[var(--color-surface)] p-2 font-mono text-xs">{children}</pre>
  ),
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noopener noreferrer" className="underline hover:text-[var(--color-accent-dark)]">
      {children}
    </a>
  ),
  h1: ({ children }) => <h3 className="mb-1 mt-2 text-sm font-semibold">{children}</h3>,
  h2: ({ children }) => <h3 className="mb-1 mt-2 text-sm font-semibold">{children}</h3>,
  h3: ({ children }) => <h3 className="mb-1 mt-2 text-sm font-semibold">{children}</h3>,
}

function AgentMarkdown({ content }: { content: string }) {
  return <ReactMarkdown components={MARKDOWN_COMPONENTS}>{content}</ReactMarkdown>
}

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000'

interface Attachment {
  url: string
  kind: 'pdf' | 'image'
  filename: string
}

interface AgentChatProps {
  context: string
  onDataChange?: () => void
  onStreamEnd?: () => void
  suggestedPrompts?: string[]
  agentType: 'storefront' | 'promo' | 'menu'
}

const COUPON_DRAFT_TOOLS = new Set(['CreateCouponDraft', 'UpdateCouponDraft'])

/**
 * Some tool results (coupon drafts) get a custom interactive card instead of
 * the generic green/red bubble. Returns a parsed draft if the tool result
 * looks like a coupon draft, else null — caller falls through to default rendering.
 */
function tryParseCouponDraft(toolName: string | undefined, content: string): CouponDraft | null {
  if (!toolName || !COUPON_DRAFT_TOOLS.has(toolName)) return null
  try {
    const parsed = JSON.parse(content)
    if (parsed && typeof parsed === 'object' && typeof parsed.draftId === 'string') {
      return parsed as CouponDraft
    }
    return null
  } catch {
    return null
  }
}

const DEFAULT_PROMPTS = [
  'Help me get started',
  'What can you do?',
]

export function AgentChat({ context, onDataChange, onStreamEnd, suggestedPrompts = DEFAULT_PROMPTS, agentType }: AgentChatProps) {
  const { messages, streamingBlocks, isStreaming, error, sendMessage } = useAgentChat({ onDataChange, onStreamEnd, agentType })
  const [input, setInput] = useState('')
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [attachError, setAttachError] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [draftStates, setDraftStates] = useState<Record<string, PromoCardState>>({})
  const [draftErrors, setDraftErrors] = useState<Record<string, string>>({})
  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const { getToken } = useAuth()

  // Auto-scroll
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages, streamingBlocks])

  // Attachments are surfaced to the agent as a marker block appended to the
  // user's message. The agent's system prompt teaches it to read these and
  // route to the right IngestMenuFrom* tool.
  const buildMessageWithAttachments = (text: string): string => {
    if (attachments.length === 0) return text
    const lines = attachments.map(
      (a) => `[Attached ${a.kind}: ${a.filename} — ${a.url}]`,
    )
    return text ? `${text}\n\n${lines.join('\n')}` : lines.join('\n')
  }

  const handleSend = () => {
    const text = input.trim()
    if ((!text && attachments.length === 0) || isStreaming) return
    const final = buildMessageWithAttachments(text)
    setInput('')
    setAttachments([])
    setAttachError(null)
    sendMessage(final, context)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  const handleAttachFile = async (file: File) => {
    setAttachError(null)
    const token = await getToken()
    if (!token) {
      setAttachError('Not signed in')
      return
    }
    const form = new FormData()
    form.append('file', file)
    setUploading(true)
    try {
      const res = await fetch(`${API_URL}/v1/uploads/menu-source`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      })
      if (!res.ok) {
        const t = await res.text()
        throw new Error(t || `Upload failed (${res.status})`)
      }
      const json = (await res.json()) as { url: string; kind: 'pdf' | 'image' }
      setAttachments((prev) => [...prev, { url: json.url, kind: json.kind, filename: file.name }])
    } catch (err) {
      setAttachError((err as Error).message)
    } finally {
      setUploading(false)
    }
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) void handleAttachFile(file)
    // Reset so the same file can be picked again later.
    e.target.value = ''
  }

  const removeAttachment = (idx: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== idx))
  }

  const hasContent = messages.length > 0 || streamingBlocks.length > 0

  const handleConfirmDraft = async (draftId: string) => {
    setDraftStates((s) => ({ ...s, [draftId]: 'confirming' }))
    try {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      await confirmCouponDraft(draftId, token)
      setDraftStates((s) => ({ ...s, [draftId]: 'confirmed' }))
      onDataChange?.()
    } catch (e) {
      setDraftStates((s) => ({ ...s, [draftId]: 'error' }))
      setDraftErrors((s) => ({ ...s, [draftId]: e instanceof Error ? e.message : 'Failed to confirm' }))
    }
  }
  const handleCancelDraft = (draftId: string) => {
    setDraftStates((s) => ({ ...s, [draftId]: 'cancelled' }))
  }

  return (
    <div className="flex h-full flex-col border-l border-[var(--color-border)]">
      {/* Header */}
      <div className="flex h-12 items-center border-b border-[var(--color-border)] px-4">
        <h3 className="text-sm font-semibold text-[var(--color-primary)]">Assistant</h3>
        {isStreaming && (
          <span className="ml-2 text-xs text-[var(--color-muted)]">thinking...</span>
        )}
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-3">
        {!hasContent && (
          <div className="flex h-full items-center justify-center px-4">
            <div className="text-center">
              <p className="text-sm text-[var(--color-muted)]">
                Tell me what you'd like to do.
              </p>
              <div className="mt-3 flex flex-wrap justify-center gap-1.5">
                {suggestedPrompts.map((s) => (
                  <button
                    key={s}
                    onClick={() => { setInput(s); inputRef.current?.focus() }}
                    className="rounded-full border border-[var(--color-border)] px-2.5 py-1 text-xs text-[var(--color-muted)] transition hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="space-y-2">
          {/* Persisted messages */}
          {messages.map((msg, i) => (
            <MessageBubble
              key={i}
              message={msg}
              draftStates={draftStates}
              draftErrors={draftErrors}
              onConfirmDraft={handleConfirmDraft}
              onCancelDraft={handleCancelDraft}
            />
          ))}

          {/* Streaming blocks */}
          {streamingBlocks.map((block, i) => (
            <StreamingBlockView
              key={`stream-${i}`}
              block={block}
              draftStates={draftStates}
              draftErrors={draftErrors}
              onConfirmDraft={handleConfirmDraft}
              onCancelDraft={handleCancelDraft}
            />
          ))}
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="mx-3 mb-2 rounded border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-red-600">
          {error}
        </div>
      )}

      {/* Attach error */}
      {attachError && (
        <div className="mx-3 mb-2 rounded border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-red-600">
          {attachError}
        </div>
      )}

      {/* Input */}
      <div className="border-t border-[var(--color-border)] p-3">
        {attachments.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {attachments.map((a, i) => (
              <span
                key={i}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-0.5 text-xs text-[var(--color-primary)]"
              >
                <span className="font-mono text-[10px] uppercase text-[var(--color-muted)]">{a.kind}</span>
                <span className="max-w-[160px] truncate">{a.filename}</span>
                <button
                  type="button"
                  onClick={() => removeAttachment(i)}
                  className="text-[var(--color-muted)] hover:text-red-600"
                  aria-label={`Remove ${a.filename}`}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
        <div className="flex items-end gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            className="hidden"
            onChange={handleFileChange}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isStreaming || uploading}
            title="Attach a PDF or photo of your menu"
            className="shrink-0 rounded-lg border border-[var(--color-border)] px-2.5 py-2 text-sm text-[var(--color-muted)] transition hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] disabled:opacity-50"
            aria-label="Attach file"
          >
            {uploading ? (
              <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-[var(--color-muted)] border-t-transparent" />
            ) : (
              <PaperclipIcon />
            )}
          </button>
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={attachments.length > 0 ? "Add a note (optional)..." : "Ask me anything..."}
            disabled={isStreaming}
            rows={1}
            className="flex-1 resize-none rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)] disabled:opacity-50"
          />
          <button
            onClick={handleSend}
            disabled={isStreaming || (!input.trim() && attachments.length === 0)}
            className="shrink-0 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-white transition hover:bg-gray-800 disabled:opacity-50"
          >
            Send
          </button>
        </div>
      </div>
    </div>
  )
}

function PaperclipIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21.44 11.05l-9.19 9.19a6 6 0 01-8.49-8.49l9.19-9.19a4 4 0 015.66 5.66l-9.2 9.19a2 2 0 01-2.83-2.83l8.49-8.48" />
    </svg>
  )
}

interface DraftHandlers {
  draftStates: Record<string, PromoCardState>
  draftErrors: Record<string, string>
  onConfirmDraft: (draftId: string) => void
  onCancelDraft: (draftId: string) => void
}

function MessageBubble({
  message,
  draftStates,
  draftErrors,
  onConfirmDraft,
  onCancelDraft,
}: { message: AgentMessage } & DraftHandlers) {
  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-lg bg-[var(--color-primary)] px-3 py-2 text-sm text-white">
          {message.content}
        </div>
      </div>
    )
  }

  if (message.role === 'tool') {
    const draft = !message.isError ? tryParseCouponDraft(message.toolName, message.content) : null
    if (draft) {
      return (
        <PromoCard
          draft={draft}
          state={draftStates[draft.draftId] ?? 'pending'}
          errorMessage={draftErrors[draft.draftId]}
          onConfirm={() => onConfirmDraft(draft.draftId)}
          onCancel={() => onCancelDraft(draft.draftId)}
        />
      )
    }
    return (
      <div className="flex justify-start">
        <div
          className={`max-w-[85%] rounded border px-2.5 py-1.5 text-xs ${
            message.isError
              ? 'border-red-200 bg-red-50 text-red-600'
              : 'border-emerald-200 bg-emerald-50 text-emerald-700'
          }`}
        >
          <span className="font-mono font-semibold">{message.toolName}</span>
          <span className="ml-1.5 line-clamp-2">{message.content}</span>
        </div>
      </div>
    )
  }

  // Assistant
  return (
    <div className="flex justify-start">
      <div className="max-w-[85%] text-sm text-[var(--color-primary)]">
        <AgentMarkdown content={message.content} />
      </div>
    </div>
  )
}

function StreamingBlockView({
  block,
  draftStates,
  draftErrors,
  onConfirmDraft,
  onCancelDraft,
}: { block: StreamingBlock } & DraftHandlers) {
  if (block.type === 'text') {
    return (
      <div className="flex justify-start">
        <div className="max-w-[85%] text-sm text-[var(--color-primary)]">
          <AgentMarkdown content={block.content} />
          <span className="inline-block h-3 w-0.5 animate-pulse bg-[var(--color-primary)]" />
        </div>
      </div>
    )
  }

  // Tool call
  const { toolCall } = block
  const resultText =
    toolCall.status === 'done' && toolCall.result != null
      ? typeof toolCall.result === 'string'
        ? toolCall.result
        : JSON.stringify(toolCall.result)
      : ''
  const draft =
    toolCall.status === 'done' && !toolCall.isError
      ? tryParseCouponDraft(toolCall.name, resultText)
      : null

  if (draft) {
    return (
      <PromoCard
        draft={draft}
        state={draftStates[draft.draftId] ?? 'pending'}
        errorMessage={draftErrors[draft.draftId]}
        onConfirm={() => onConfirmDraft(draft.draftId)}
        onCancel={() => onCancelDraft(draft.draftId)}
      />
    )
  }

  return (
    <div className="flex justify-start">
      <div
        className={`rounded border px-2.5 py-1.5 text-xs ${
          toolCall.status === 'running'
            ? 'border-blue-200 bg-blue-50 text-blue-600'
            : toolCall.isError
              ? 'border-red-200 bg-red-50 text-red-600'
              : 'border-emerald-200 bg-emerald-50 text-emerald-700'
        }`}
      >
        <span className="font-mono font-semibold">{toolCall.name}</span>
        {toolCall.status === 'running' && (
          <span className="ml-1.5 animate-pulse">running...</span>
        )}
        {toolCall.status === 'done' && resultText && (
          <span className="ml-1.5 line-clamp-2">{resultText}</span>
        )}
      </div>
    </div>
  )
}

