import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@clerk/react'
import { useAgentChat } from './use-agent-chat'
import { blocksToReplyText, messagesToThread } from './engine-adapter'
import { publishStorefront, discardStorefrontDraft } from '#/lib/api'
import type { Attachment, EngineAdapter, PendingChange } from './engine-adapter'

interface Options {
  /** From the ['storefront'] query — drives confirm-strip visibility. */
  hasDraft: boolean
  /** Prepended agent context (system framing). */
  context: string
}

/** One synthetic pending entry when an unpublished draft exists; none otherwise. */
export function storefrontPendingChanges(hasDraft: boolean): PendingChange[] {
  return hasDraft ? [{ id: 'storefront-draft', label: 'Unpublished changes' }] : []
}

/**
 * Agentic engine for the storefront page. Reuses use-agent-chat for the thread,
 * but maps the commit ritual onto the existing draft/publish endpoints instead
 * of a change-set: Confirm = Publish, Discard = drop the draft. The draft is the
 * not-live state, so nothing new is staged server-side (see the phase-3 design).
 */
export function useStorefrontEngine({ hasDraft, context }: Options): EngineAdapter {
  const { getToken } = useAuth()
  const queryClient = useQueryClient()

  const { messages, streamingBlocks, isStreaming, error, sendMessage } = useAgentChat({
    agentType: 'storefront',
    // Once per turn (debounced): refresh the storefront + assets queries. The
    // page's push effect watches ['storefront'] and forwards the new draft into
    // the preview iframe.
    onStreamEnd: () => {
      queryClient.invalidateQueries({ queryKey: ['storefront'] })
      queryClient.invalidateQueries({ queryKey: ['storefront-assets'] })
    },
  })

  const publish = useMutation({
    mutationFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return publishStorefront(token)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['storefront'] }),
  })

  const discardDraft = useMutation({
    mutationFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return discardStorefrontDraft(token)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['storefront'] }),
  })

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
    pendingChanges: storefrontPendingChanges(hasDraft),
    error,
    confirm: () => void publish.mutate(),
    discard: () => void discardDraft.mutate(),
    busy: publish.isPending || discardDraft.isPending,
    expandable: true,
    capabilities: { attachments: true },
    commitLabel: 'Publish',
    commitSummary: 'Unpublished changes',
  }
}
