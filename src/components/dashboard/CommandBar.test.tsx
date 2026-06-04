import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { CommandBar } from './CommandBar'
import type { EngineAdapter } from '#/hooks/engine-adapter'

// CommandBar calls useAuth() at the top level (to obtain getToken for the
// attachment upload path). The hook throws without a <ClerkProvider>, so we
// mock the module here. getToken is only ever called inside async handlers
// which none of these tests exercise, so a no-op stub is sufficient.
vi.mock('@clerk/react', () => ({
  useAuth: () => ({ getToken: vi.fn().mockResolvedValue('test-token') }),
}))

function makeEngine(overrides: Partial<EngineAdapter> = {}): EngineAdapter {
  return {
    submit: vi.fn(),
    status: 'idle',
    replyText: null,
    threadMessages: [],
    pendingChanges: [],
    error: null,
    confirm: vi.fn(),
    discard: vi.fn(),
    busy: false,
    expandable: false,
    capabilities: { attachments: false },
    ...overrides,
  }
}

describe('CommandBar', () => {
  it('forwards typed text to engine.submit on Send', () => {
    const engine = makeEngine()
    render(<CommandBar engine={engine} placeholder="type…" />)
    fireEvent.change(screen.getByPlaceholderText('type…'), { target: { value: 'add cola' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(engine.submit).toHaveBeenCalledWith('add cola', [])
  })

  it('shows the confirm strip when there are pending changes', () => {
    const engine = makeEngine({ pendingChanges: [{ id: '1', label: 'Add cola' }] })
    render(<CommandBar engine={engine} placeholder="type…" />)
    expect(screen.getByText('1 change ready')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    expect(engine.confirm).toHaveBeenCalledOnce()
  })

  it('passes commitLabel/commitDetail to the strip', () => {
    const engine = makeEngine({
      pendingChanges: [{ id: '1', label: 'newsletter' }],
      commitLabel: 'Send',
      commitDetail: 'to 12 subscribers',
    })
    render(<CommandBar engine={engine} placeholder="type…" />)
    // commitLabel='Send' appears in the ConfirmStrip; the bar's own submit button
    // also renders 'Send', so we use getAllByRole to tolerate both.
    expect(screen.getAllByRole('button', { name: 'Send' }).length).toBeGreaterThan(0)
    expect(screen.getByText('to 12 subscribers')).toBeTruthy()
  })

  it('hides the attach button when attachments are not supported', () => {
    render(<CommandBar engine={makeEngine()} placeholder="type…" />)
    expect(screen.queryByLabelText('Attach file')).toBeNull()
  })

  it('shows the attach button when attachments are supported', () => {
    render(<CommandBar engine={makeEngine({ capabilities: { attachments: true } })} placeholder="type…" />)
    expect(screen.getByLabelText('Attach file')).toBeTruthy()
  })

  it('does not offer the expand toggle when not expandable, even with thread messages', () => {
    const engine = makeEngine({ threadMessages: [{ role: 'assistant', content: 'hi' }], expandable: false })
    render(<CommandBar engine={engine} placeholder="type…" />)
    expect(screen.queryByLabelText('Expand conversation')).toBeNull()
  })
})
