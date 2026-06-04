import { useQueryClient } from '@tanstack/react-query'
import { useAgentChat } from './use-agent-chat'
import { useMenuChangeSet } from './use-menu-change-set'
import { blocksToReplyText, messagesToThread, opsToPendingChanges } from './engine-adapter'
import type { Attachment, EngineAdapter } from './engine-adapter'

interface Options {
  agentType: 'menu' | 'storefront'
  restaurantId: string
  context: string
}

/**
 * Agentic engine: text → multi-turn tool loop → staged change-set. Wraps the
 * existing agent-chat + menu-change-set hooks behind the EngineAdapter shape so
 * CommandBar stays engine-agnostic. Attachment-marker building lives here (it's
 * agentic-specific); the bar just hands raw text + attachments to submit().
 */
export function useAgenticEngine({ agentType, restaurantId, context }: Options): EngineAdapter {
  const queryClient = useQueryClient()
  const { messages, streamingBlocks, isStreaming, error, sendMessage } = useAgentChat({
    agentType,
    onStreamEnd: () => {
      queryClient.invalidateQueries({ queryKey: ['menu-change-set'] })
      queryClient.invalidateQueries({ queryKey: ['menu', restaurantId] })
    },
  })
  const { changeSet, confirm, discard, isMutating } = useMenuChangeSet(restaurantId)

  const submit = (text: string, attachments?: Attachment[]) => {
    const lines = (attachments ?? []).map((a) => `[Attached ${a.kind}: ${a.filename} — ${a.url}]`)
    const final = lines.length === 0 ? text : text ? `${text}\n\n${lines.join('\n')}` : lines.join('\n')
    sendMessage(final, context)
  }

  return {
    submit,
    status: isStreaming ? 'working' : 'idle',
    replyText: blocksToReplyText(streamingBlocks),
    threadMessages: messagesToThread(messages),
    pendingChanges: opsToPendingChanges(changeSet?.ops),
    error,
    confirm: () => void confirm(),
    discard: () => void discard(),
    busy: isMutating,
    expandable: true,
    capabilities: { attachments: true },
  }
}
