import { useCallback, useState } from 'react'
import { useAuth } from '@clerk/react'
import { composeNewsletter, sendNewsletter } from '#/lib/api'
import type { NewsletterDraft } from '#/lib/api'

type DraftState = 'pending' | 'sending' | 'sent' | 'error'

interface ComposerError {
  message: string
  suggestions: string[]
}

/**
 * Single-input newsletter composer. Mirrors usePromoComposer:
 *
 *  - submit(prompt) — first call from a fresh state
 *  - tweak(prompt) — re-prompt with priorDraftId so the LLM treats the new
 *    prompt as a refinement (preserves what the operator didn't change)
 *  - send() — fans out to all opted-in subscribers; returns recipient count
 *  - reset() — clear state to start fresh
 *
 * The send call replaces "confirm" in the promo flow — there is no draft-list
 * page; once an operator hits Send, the newsletter ships immediately.
 */
export function useNewsletterComposer(opts?: { onSent?: (recipientCount: number) => void }) {
  const { getToken } = useAuth()
  const [draft, setDraft] = useState<NewsletterDraft | null>(null)
  const [state, setState] = useState<DraftState>('pending')
  const [error, setError] = useState<ComposerError | null>(null)
  const [sendError, setSendError] = useState<string | null>(null)
  const [isComposing, setIsComposing] = useState(false)
  const [lastPrompt, setLastPrompt] = useState<string>('')

  const compose = useCallback(
    async (prompt: string, priorDraftId?: string) => {
      setIsComposing(true)
      setError(null)
      setSendError(null)
      setLastPrompt(prompt)
      try {
        const token = await getToken()
        if (!token) throw new Error('Not authenticated')
        const result = await composeNewsletter(prompt, token, priorDraftId)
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
          message: e instanceof Error ? e.message : 'Failed to draft newsletter',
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
    (prompt: string) => {
      if (!draft) return compose(prompt)
      return compose(prompt, draft.draftId)
    },
    [compose, draft],
  )

  const send = useCallback(async () => {
    if (!draft) return
    setState('sending')
    setSendError(null)
    try {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      const result = await sendNewsletter(draft.draftId, token)
      setState('sent')
      opts?.onSent?.(result.recipientCount)
      // Clear the draft so the preview + ConfirmStrip vanish once sent; the
      // "sent" banner (keyed on state) shows instead. On error we keep the draft.
      setDraft(null)
    } catch (e) {
      setState('error')
      setSendError(e instanceof Error ? e.message : 'Failed to send')
    }
  }, [draft, getToken, opts])

  const reset = useCallback(() => {
    setDraft(null)
    setState('pending')
    setError(null)
    setSendError(null)
    setLastPrompt('')
  }, [])

  return {
    draft,
    state,
    error,
    sendError,
    isComposing,
    lastPrompt,
    submit,
    tweak,
    send,
    reset,
  }
}
