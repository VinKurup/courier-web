import { useState, useCallback, useRef, useEffect } from 'react'
import { useAuth } from '@clerk/react'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000'
const DEFAULT_MODEL = 'anthropic/claude-sonnet-4'

// Tool names that modify restaurant data — trigger state panel / change-set refresh.
// NOTE: every staged tool (name starts with "Stage") is also treated as data-modifying
// via isDataTool() below, so new Stage* tools refresh the UI automatically without
// being listed here. This set is for the non-Stage (direct-write) data tools.
const DATA_TOOL_NAMES = new Set([
  'CreateMenuCategory', 'UpdateMenuCategory', 'DeleteMenuCategory',
  'CreateMenuItem', 'UpdateMenuItem', 'AssignItemToCategories',
  'CreateModifierGroup', 'UpdateModifierGroup',
  'AddModifier', 'UpdateModifier', 'AttachModifierGroupToItems',
  'UpdateRestaurant', 'SetOperatingHours',
  'UpdateStorefront', 'UpdateStorefrontHeader', 'UpdateStorefrontFooter',
])

/** A tool is data-modifying if it's a direct-write tool or any staged (Stage*) tool. */
export function isDataTool(name: string): boolean {
  return DATA_TOOL_NAMES.has(name) || name.startsWith('Stage')
}

export interface ToolCallMeta {
  id: string
  name: string
  args: unknown
}

export interface AgentMessage {
  role: 'user' | 'assistant' | 'tool'
  content: string
  toolCalls?: ToolCallMeta[] | null
  toolCallId?: string
  toolName?: string
  isError?: boolean
}

export interface StreamingToolCall {
  id: string
  name: string
  args: unknown
  result?: unknown
  isError?: boolean
  status: 'running' | 'done'
}

export type StreamingBlock =
  | { type: 'text'; content: string }
  | { type: 'tool_call'; toolCall: StreamingToolCall }

// ── SSE sender ──

interface SendOpts {
  message: string
  context?: string
  agentType: 'storefront' | 'promo' | 'menu'
  model: string
  sessionId: string
  getToken: () => Promise<string | null>
  onText: (content: string) => void
  onToolCall: (tc: StreamingToolCall) => void
  onToolResult: (id: string, result: unknown, isError: boolean) => void
  onDone: (totals?: { promptTokens?: number; completionTokens?: number; cost?: number; iterations?: number }) => void
  onError: (msg: string) => void
  signal: AbortSignal
}

async function sendAgentMessage(opts: SendOpts): Promise<void> {
  const token = await opts.getToken()

  const body: Record<string, unknown> = {
    message: opts.message,
    model: opts.model,
    sessionId: opts.sessionId,
    agentType: opts.agentType,
  }
  if (opts.context) body.context = opts.context

  const res = await fetch(`${API_URL}/v1/agent/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
    signal: opts.signal,
  })

  if (!res.ok) {
    const text = await res.text().catch(() => 'Request failed')
    opts.onError(text)
    return
  }

  const reader = res.body!.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })

    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''

    let eventType = ''
    let dataLine = ''
    for (const line of lines) {
      if (line.startsWith('event:')) {
        eventType = line.slice(6).trim()
      } else if (line.startsWith('data:')) {
        dataLine = line.slice(5).trim()
      } else if (line === '') {
        if (eventType && dataLine) {
          let parsed: Record<string, unknown>
          try {
            parsed = JSON.parse(dataLine)
          } catch {
            eventType = ''
            dataLine = ''
            continue
          }
          if (eventType === 'text') {
            opts.onText((parsed.content as string) ?? '')
          } else if (eventType === 'tool_call') {
            opts.onToolCall({
              id: parsed.id as string,
              name: parsed.name as string,
              args: parsed.args,
              status: 'running',
            })
          } else if (eventType === 'tool_result') {
            opts.onToolResult(
              parsed.id as string,
              parsed.result,
              (parsed.isError as boolean) ?? false,
            )
          } else if (eventType === 'done') {
            opts.onDone(parsed as any) // eslint-disable-line @typescript-eslint/no-explicit-any
            return
          } else if (eventType === 'error') {
            opts.onError((parsed.message as string) ?? 'Unknown error')
            return
          }
        }
        eventType = ''
        dataLine = ''
      }
    }
  }

  opts.onDone()
}

// ── Helpers ──

function blocksToMessages(blocks: StreamingBlock[]): AgentMessage[] {
  const messages: AgentMessage[] = []
  let currentAssistant: { content: string; toolCalls: ToolCallMeta[] } | null = null

  const flushAssistant = () => {
    if (!currentAssistant) return
    messages.push({
      role: 'assistant',
      content: currentAssistant.content,
      toolCalls: currentAssistant.toolCalls.length > 0 ? currentAssistant.toolCalls : undefined,
    })
    currentAssistant = null
  }

  for (const block of blocks) {
    if (block.type === 'text') {
      if (!currentAssistant) currentAssistant = { content: '', toolCalls: [] }
      currentAssistant.content = block.content
    } else if (block.type === 'tool_call') {
      if (!currentAssistant) currentAssistant = { content: '', toolCalls: [] }
      currentAssistant.toolCalls.push({
        id: block.toolCall.id,
        name: block.toolCall.name,
        args: block.toolCall.args,
      })
      if (block.toolCall.status === 'done') {
        flushAssistant()
        messages.push({
          role: 'tool',
          content:
            typeof block.toolCall.result === 'string'
              ? block.toolCall.result
              : JSON.stringify(block.toolCall.result),
          toolCallId: block.toolCall.id,
          toolName: block.toolCall.name,
          isError: block.toolCall.isError ?? false,
        })
      }
    }
  }
  flushAssistant()
  return messages
}

// ── Hook ──

interface UseAgentChatOptions {
  sessionId?: string
  agentType: 'storefront' | 'promo' | 'menu'
  /**
   * Fires once per successful data-modifying tool call. Use for cheap state
   * invalidation that drives badges, counters, and form panel refreshes.
   */
  onDataChange?: () => void
  /**
   * Fires exactly once when the agent's turn ends (after all tool calls
   * complete). Use for expensive refreshes — e.g. reloading a preview
   * iframe — that should debounce across multi-tool turns to avoid flicker.
   */
  onStreamEnd?: () => void
}

export function useAgentChat(options: UseAgentChatOptions) {
  const { getToken } = useAuth()
  const [messages, setMessages] = useState<AgentMessage[]>([])
  const [streamingBlocks, setStreamingBlocks] = useState<StreamingBlock[]>([])
  const [isStreaming, setIsStreaming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sessionId, setSessionId] = useState<string | undefined>(options.sessionId)
  const onDataChangeRef = useRef(options.onDataChange)
  onDataChangeRef.current = options.onDataChange
  const onStreamEndRef = useRef(options.onStreamEnd)
  onStreamEndRef.current = options.onStreamEnd
  const dataChangedThisTurnRef = useRef(false)
  const abortRef = useRef<AbortController | null>(null)

  // Sync sessionId from props
  useEffect(() => {
    if (options.sessionId && options.sessionId !== sessionId) {
      setSessionId(options.sessionId)
    }
  }, [options.sessionId]) // eslint-disable-line react-hooks/exhaustive-deps

  const createSession = useCallback(async (name: string): Promise<string> => {
    const token = await getToken()

    const res = await fetch(`${API_URL}/v1/agent/sessions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ name }),
    })
    if (!res.ok) throw new Error('Failed to create session')
    const session = await res.json()
    setSessionId(session.id)
    return session.id
  }, [getToken])

  const sendMessage = useCallback(
    async (text: string, context?: string) => {
      if (isStreaming) return

      let sid = sessionId
      if (!sid) {
        sid = await createSession(`Dashboard — ${new Date().toLocaleDateString()}`)
      }

      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller

      setMessages((prev) => [...prev, { role: 'user', content: text }])
      setStreamingBlocks([])
      setIsStreaming(true)
      setError(null)
      dataChangedThisTurnRef.current = false

      const blocks: StreamingBlock[] = []

      try {
        await sendAgentMessage({
          message: text,
          context,
          agentType: options.agentType,
          model: DEFAULT_MODEL,
          sessionId: sid,
          getToken,
          onText: (content) => {
            const last = blocks[blocks.length - 1]
            if (last?.type === 'text') {
              last.content += content
            } else {
              blocks.push({ type: 'text', content })
            }
            setStreamingBlocks([...blocks])
          },
          onToolCall: (tc) => {
            blocks.push({ type: 'tool_call', toolCall: tc })
            setStreamingBlocks([...blocks])
          },
          onToolResult: (id, result, isError) => {
            for (const block of blocks) {
              if (block.type === 'tool_call' && block.toolCall.id === id) {
                block.toolCall = { ...block.toolCall, result, isError, status: 'done' }
                break
              }
            }
            setStreamingBlocks([...blocks])

            // If a data-modifying tool succeeded, trigger refresh
            const tcBlock = blocks.find(
              (b): b is StreamingBlock & { type: 'tool_call' } =>
                b.type === 'tool_call' && b.toolCall.id === id,
            )
            if (tcBlock && !isError && isDataTool(tcBlock.toolCall.name)) {
              onDataChangeRef.current?.()
              dataChangedThisTurnRef.current = true
            }
          },
          onDone: () => {
            setMessages((prev) => [...prev, ...blocksToMessages(blocks)])
            setStreamingBlocks([])
            setIsStreaming(false)
            // Debounced: fire once at end of turn so heavy refreshes (like
            // reloading the storefront preview iframe) don't flicker across
            // a multi-tool agent turn.
            if (dataChangedThisTurnRef.current) onStreamEndRef.current?.()
          },
          onError: (msg) => {
            const converted = blocksToMessages(blocks)
            if (converted.length > 0) {
              setMessages((prev) => [...prev, ...converted])
            }
            setError(msg)
            setStreamingBlocks([])
            setIsStreaming(false)
          },
          signal: controller.signal,
        })
      } catch (e) {
        if ((e as Error).name === 'AbortError') return
        setError('Network error. Please try again.')
        setStreamingBlocks([])
        setIsStreaming(false)
      }
    },
    [sessionId, isStreaming, createSession, getToken],
  )

  return {
    messages,
    streamingBlocks,
    isStreaming,
    error,
    sendMessage,
  }
}
