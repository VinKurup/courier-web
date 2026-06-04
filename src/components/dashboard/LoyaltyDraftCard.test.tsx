import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { LoyaltyDraftCard } from './LoyaltyDraftCard'
import type { LoyaltyDraft } from '#/lib/api'

const draft: LoyaltyDraft = {
  draftId: 'draft-1',
  organizationId: 'org-1',
  name: 'Pizza Points',
  isActive: false,
  earnMode: 'PER_DOLLAR',
  earnRatePointsPerDollar: 1,
  earnPointsPerOrder: 0,
  rewards: [],
  riskFlags: [],
  summary: '1 point per dollar spent',
}

describe('LoyaltyDraftCard pending mode', () => {
  it('hides inline action buttons when pending', () => {
    render(<LoyaltyDraftCard draft={draft} state="pending" pending onConfirm={vi.fn()} onCancel={vi.fn()} />)
    expect(screen.queryByRole('button')).toBeNull()
  })
  it('shows the Activate button when not pending', () => {
    render(<LoyaltyDraftCard draft={draft} state="pending" onConfirm={vi.fn()} onCancel={vi.fn()} onTweak={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Activate' })).toBeTruthy()
  })
})
