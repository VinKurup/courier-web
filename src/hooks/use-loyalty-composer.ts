import { useState, useCallback } from 'react'
import { useAuth } from '@clerk/react'
import { composeLoyaltyProgram, confirmLoyaltyDraft } from '#/lib/api'
import type { LoyaltyDraft } from '#/lib/api'

type DraftState = 'pending' | 'confirming' | 'confirmed' | 'cancelled' | 'error'

interface ComposerError {
  message: string
  suggestions: string[]
}

/**
 * Single-input loyalty composer. Mirrors usePromoComposer:
 *
 * - submit(prompt) — fresh draft, no prior context
 * - tweak(prompt) — passes the current draftId as priorDraftId so the LLM
 *   preserves fields (rewards, earn mode, name) the operator didn't mention
 * - confirm() — calls /confirm with the current draftId; applies the draft
 * - reset() — clears state to start over
 */
export function useLoyaltyComposer(opts?: { onActivated?: () => void }) {
  const { getToken } = useAuth()
  const [draft, setDraft] = useState<LoyaltyDraft | null>(null)
  const [state, setState] = useState<DraftState>('pending')
  const [error, setError] = useState<ComposerError | null>(null)
  const [confirmError, setConfirmError] = useState<string | null>(null)
  const [isComposing, setIsComposing] = useState(false)
  const [lastPrompt, setLastPrompt] = useState<string>('')

  const compose = useCallback(
    async (prompt: string, priorDraftId?: string) => {
      setIsComposing(true)
      setError(null)
      setConfirmError(null)
      setLastPrompt(prompt)
      try {
        const token = await getToken()
        if (!token) throw new Error('Not authenticated')
        const result = await composeLoyaltyProgram(prompt, token, priorDraftId)
        if (result.ok) {
          setDraft(result.draft)
          setState('pending')
          setError(null)
        } else {
          setDraft(null)
          setError({ message: result.error, suggestions: result.suggestions })
        }
      } catch (e) {
        setDraft(null)
        setError({
          message: e instanceof Error ? e.message : 'Failed to draft program',
          suggestions: [],
        })
      } finally {
        setIsComposing(false)
      }
    },
    [getToken],
  )

  const submit = useCallback((prompt: string) => compose(prompt), [compose])
  const tweak = useCallback(
    (prompt: string) => compose(prompt, draft?.draftId),
    [compose, draft?.draftId],
  )

  const confirm = useCallback(async () => {
    if (!draft) return
    setState('confirming')
    setConfirmError(null)
    try {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      await confirmLoyaltyDraft(draft.draftId, token)
      setState('confirmed')
      opts?.onActivated?.()
      // Clear the draft so the pending card + ConfirmStrip both vanish once the
      // program is live. On error we keep the draft so the operator can retry.
      setDraft(null)
    } catch (e) {
      setState('error')
      setConfirmError(e instanceof Error ? e.message : 'Failed to apply')
    }
  }, [draft, getToken, opts])

  const reset = useCallback(() => {
    setDraft(null)
    setState('pending')
    setError(null)
    setConfirmError(null)
    setLastPrompt('')
  }, [])

  const cancel = useCallback(() => {
    setState('cancelled')
  }, [])

  return {
    draft,
    state,
    error,
    confirmError,
    isComposing,
    lastPrompt,
    submit,
    tweak,
    confirm,
    cancel,
    reset,
  }
}
