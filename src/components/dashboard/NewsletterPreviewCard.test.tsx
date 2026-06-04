import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { NewsletterPreviewCard } from './NewsletterPreviewCard'
import type { NewsletterDraft } from '#/lib/api'

const draft: NewsletterDraft = {
  draftId: 'draft-001',
  organizationId: 'org-001',
  subject: 'Fall menu is here',
  bodyText: 'Check out our new fall menu items.',
  bodyHtml: '<p>Check out our new fall menu items.</p>',
  promptUsed: 'Tell our regulars about the fall menu',
}

describe('NewsletterPreviewCard', () => {
  it('renders the subject and has no action buttons (commit via the strip)', () => {
    render(<NewsletterPreviewCard draft={draft} />)
    expect(screen.getByText('Fall menu is here')).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
  })
  it('shows a send error when provided', () => {
    render(<NewsletterPreviewCard draft={draft} sendError="Network error" />)
    expect(screen.getByText('Network error')).toBeTruthy()
  })
})
