import { useState, useRef, useEffect } from 'react'
import { useAgentChat, type StreamingBlock, type AgentMessage } from '#/hooks/use-agent-chat'

interface AgentChatProps {
  context: string
  onDataChange?: () => void
  suggestedPrompts?: string[]
  agentType?: 'default' | 'storefront'
}

const DEFAULT_PROMPTS = [
  'Help me get started',
  'What can you do?',
]

export function AgentChat({ context, onDataChange, suggestedPrompts = DEFAULT_PROMPTS, agentType }: AgentChatProps) {
  const { messages, streamingBlocks, isStreaming, error, sendMessage } = useAgentChat({ onDataChange, agentType })
  const [input, setInput] = useState('')
  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  // Auto-scroll
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages, streamingBlocks])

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

  const hasContent = messages.length > 0 || streamingBlocks.length > 0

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
            <MessageBubble key={i} message={msg} />
          ))}

          {/* Streaming blocks */}
          {streamingBlocks.map((block, i) => (
            <StreamingBlockView key={`stream-${i}`} block={block} />
          ))}
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="mx-3 mb-2 rounded border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-red-600">
          {error}
        </div>
      )}

      {/* Input */}
      <div className="border-t border-[var(--color-border)] p-3">
        <div className="flex gap-2">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask me anything..."
            disabled={isStreaming}
            rows={1}
            className="flex-1 resize-none rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)] disabled:opacity-50"
          />
          <button
            onClick={handleSend}
            disabled={isStreaming || !input.trim()}
            className="shrink-0 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-white transition hover:bg-gray-800 disabled:opacity-50"
          >
            Send
          </button>
        </div>
      </div>
    </div>
  )
}

function MessageBubble({ message }: { message: AgentMessage }) {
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
        {message.content}
      </div>
    </div>
  )
}

function StreamingBlockView({ block }: { block: StreamingBlock }) {
  if (block.type === 'text') {
    return (
      <div className="flex justify-start">
        <div className="max-w-[85%] text-sm text-[var(--color-primary)]">
          {block.content}
          <span className="inline-block h-3 w-0.5 animate-pulse bg-[var(--color-primary)]" />
        </div>
      </div>
    )
  }

  // Tool call
  const { toolCall } = block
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
        {toolCall.status === 'done' && toolCall.result && (
          <span className="ml-1.5 line-clamp-2">
            {typeof toolCall.result === 'string' ? toolCall.result : JSON.stringify(toolCall.result)}
          </span>
        )}
      </div>
    </div>
  )
}
