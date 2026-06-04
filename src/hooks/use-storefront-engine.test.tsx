import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

const publishStorefront = vi.fn()
const discardStorefrontDraft = vi.fn()

vi.mock('#/lib/api', () => ({
  publishStorefront: (...a: unknown[]) => publishStorefront(...a),
  discardStorefrontDraft: (...a: unknown[]) => discardStorefrontDraft(...a),
}))
vi.mock('@clerk/react', () => ({
  useAuth: () => ({ getToken: async () => 'test-token' }),
}))
vi.mock('./use-agent-chat', () => ({
  useAgentChat: () => ({
    messages: [],
    streamingBlocks: [],
    isStreaming: false,
    error: null,
    sendMessage: vi.fn(),
  }),
}))

import { useStorefrontEngine, storefrontPendingChanges } from './use-storefront-engine'

function wrapper({ children }: { children: ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>
}

describe('storefrontPendingChanges', () => {
  it('is empty with no draft', () => {
    expect(storefrontPendingChanges(false)).toEqual([])
  })
  it('has one entry when a draft exists', () => {
    expect(storefrontPendingChanges(true)).toEqual([
      { id: 'storefront-draft', label: 'Unpublished changes' },
    ])
  })
})

describe('useStorefrontEngine', () => {
  beforeEach(() => {
    publishStorefront.mockReset().mockResolvedValue({})
    discardStorefrontDraft.mockReset().mockResolvedValue({})
  })

  it('exposes the publish commit surface and draft pending change', () => {
    const { result } = renderHook(() => useStorefrontEngine({ hasDraft: true, context: 'ctx' }), { wrapper })
    expect(result.current.commitLabel).toBe('Publish')
    expect(result.current.commitSummary).toBe('Unpublished changes')
    expect(result.current.expandable).toBe(true)
    expect(result.current.capabilities.attachments).toBe(true)
    expect(result.current.pendingChanges).toHaveLength(1)
  })

  it('confirm() publishes the draft', async () => {
    const { result } = renderHook(() => useStorefrontEngine({ hasDraft: true, context: 'ctx' }), { wrapper })
    act(() => result.current.confirm())
    await waitFor(() => expect(publishStorefront).toHaveBeenCalledWith('test-token'))
  })

  it('discard() drops the draft', async () => {
    const { result } = renderHook(() => useStorefrontEngine({ hasDraft: true, context: 'ctx' }), { wrapper })
    act(() => result.current.discard())
    await waitFor(() => expect(discardStorefrontDraft).toHaveBeenCalledWith('test-token'))
  })
})
