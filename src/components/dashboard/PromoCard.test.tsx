import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { PromoCard } from './PromoCard'
import type { CouponDraft } from '#/lib/api'

const draft: CouponDraft = {
  draftId: 'draft-1',
  organizationId: 'org-1',
  code: 'SAVE10',
  description: null,
  discountType: 'PERCENTAGE',
  discountValue: 10,
  minOrderInCents: null,
  maxUsages: null,
  perCustomerLimit: null,
  itemRestrictions: null,
  freeItem: null,
  customerEligibility: null,
  startsAt: null,
  expiresAt: null,
  summary: 'Save 10% on your order',
  riskFlags: [],
}

describe('PromoCard pending mode', () => {
  it('hides inline action buttons when pending (commit goes through the strip)', () => {
    render(<PromoCard draft={draft} state="pending" pending standalone onConfirm={vi.fn()} onCancel={vi.fn()} />)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('shows inline action buttons when not pending', () => {
    render(<PromoCard draft={draft} state="pending" standalone onConfirm={vi.fn()} onCancel={vi.fn()} onTweak={vi.fn()} />)
    expect(screen.getByRole('button', { name: /Activate|Update/ })).toBeTruthy()
  })
})
