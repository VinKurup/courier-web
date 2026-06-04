import { describe, it, expect, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useOneShotEngine } from './use-one-shot-engine'

describe('useOneShotEngine', () => {
  it('exposes one pending change when a draft exists, none otherwise', () => {
    const base = {
      draft: null as { draftId: string } | null,
      isComposing: false,
      busy: false,
      error: null,
      submit: vi.fn(),
      tweak: vi.fn(),
      commit: vi.fn(),
      discard: vi.fn(),
      toPendingChange: (d: { draftId: string }) => ({ id: d.draftId, label: 'Offer' }),
    }
    const empty = renderHook(() => useOneShotEngine(base))
    expect(empty.result.current.pendingChanges).toEqual([])

    const withDraft = renderHook(() => useOneShotEngine({ ...base, draft: { draftId: 'd1' } }))
    expect(withDraft.result.current.pendingChanges).toEqual([{ id: 'd1', label: 'Offer' }])
  })

  it('routes submit to tweak when a draft already exists', () => {
    const submit = vi.fn()
    const tweak = vi.fn()
    const { result } = renderHook(() =>
      useOneShotEngine({
        draft: { draftId: 'd1' },
        isComposing: false, busy: false, error: null,
        submit, tweak, commit: vi.fn(), discard: vi.fn(),
        toPendingChange: (d: { draftId: string }) => ({ id: d.draftId, label: 'x' }),
      }),
    )
    result.current.submit('make it 30% off')
    expect(tweak).toHaveBeenCalledWith('make it 30% off')
    expect(submit).not.toHaveBeenCalled()
  })

  it('routes submit to submit when no draft exists', () => {
    const submit = vi.fn()
    const tweak = vi.fn()
    const { result } = renderHook(() =>
      useOneShotEngine({
        draft: null, isComposing: false, busy: false, error: null,
        submit, tweak, commit: vi.fn(), discard: vi.fn(),
        toPendingChange: () => ({ id: 'x', label: 'x' }),
      }),
    )
    result.current.submit('20% off this weekend')
    expect(submit).toHaveBeenCalledWith('20% off this weekend')
    expect(tweak).not.toHaveBeenCalled()
  })

  it('reports working status while composing and is non-expandable with no attachments', () => {
    const { result } = renderHook(() =>
      useOneShotEngine({
        draft: null, isComposing: true, busy: false, error: null,
        submit: vi.fn(), tweak: vi.fn(), commit: vi.fn(), discard: vi.fn(),
        toPendingChange: () => ({ id: 'x', label: 'x' }),
      }),
    )
    expect(result.current.status).toBe('working')
    expect(result.current.expandable).toBe(false)
    expect(result.current.capabilities.attachments).toBe(false)
    expect(result.current.threadMessages).toEqual([])
    expect(result.current.replyText).toBeNull()
  })
})
