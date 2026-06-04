import { useState, useCallback } from 'react'
import { useAuth } from '@clerk/react'
import { composeCoupon, confirmCouponDraft } from '#/lib/api'
import type { CouponDraft } from '#/lib/api'

type DraftState = 'pending' | 'confirming' | 'confirmed' | 'cancelled' | 'error'

interface ComposerError {
  message: string
  suggestions: string[]
}

/**
 * Single-input promo composer. Handles the full flow: prompt → draft → confirm.
 *
 * - submit(prompt) — first call from a fresh state
 * - tweak(prompt) — subsequent call carrying priorDraftId so the LLM treats
 *   the new prompt as a refinement, preserving fields the user didn't change
 * - confirm() — calls /confirm with the current draftId
 * - reset() — clears state to start a new composition
 */
export function usePromoComposer(opts?: { onActivated?: () => void }) {
  const { getToken } = useAuth()
  const [draft, setDraft] = useState<CouponDraft | null>(null)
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
        const result = await composeCoupon(prompt, token, priorDraftId)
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
          message: e instanceof Error ? e.message : 'Failed to draft promo',
          suggestions: [],
        })
      } finally {
        setIsComposing(false)
      }
    },
    [getToken],
  )

  const submit = useCallback((prompt: string) => compose(prompt), [compose])

  /**
   * Load a pre-built draft into the composer without an LLM call. Used when the
   * operator clicks "Edit" on an existing promo: the server snapshots it into a
   * draft (with updateOfCouponId), and we drop straight to the confirm card so
   * they can Update as-is or Tweak to describe a change.
   */
  const loadDraft = useCallback((seeded: CouponDraft) => {
    setDraft(seeded)
    setState('pending')
    setError(null)
    setConfirmError(null)
    setLastPrompt('')
    setIsComposing(false)
  }, [])

  const tweak = useCallback(
    (prompt: string) => {
      if (!draft) return compose(prompt)
      return compose(prompt, draft.draftId)
    },
    [compose, draft],
  )

  const confirm = useCallback(async () => {
    if (!draft) return
    setState('confirming')
    setConfirmError(null)
    try {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      await confirmCouponDraft(draft.draftId, token)
      setState('confirmed')
      opts?.onActivated?.()
      // Clear the draft so the pending card + ConfirmStrip both vanish once the
      // coupon is live (it now appears in the offers list). On error we keep the
      // draft so the operator can retry from the strip.
      setDraft(null)
    } catch (e) {
      setState('error')
      setConfirmError(e instanceof Error ? e.message : 'Failed to publish')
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
    loadDraft,
    tweak,
    confirm,
    cancel,
    reset,
  }
}
