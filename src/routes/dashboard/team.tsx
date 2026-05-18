import { createFileRoute } from '@tanstack/react-router'
import { OrganizationProfile } from '@clerk/react'
import { RequiresAdmin } from '#/components/RequiresAdmin'

export const Route = createFileRoute('/dashboard/team')({
  component: TeamSection,
})

function TeamSection() {
  return (
    <RequiresAdmin>
      <div className="flex flex-1 flex-col overflow-hidden">
        <div className="border-b border-[var(--color-border)] bg-white px-6 py-4">
          <h1 className="font-serif text-xl font-bold text-[var(--color-primary)]">Team</h1>
          <p className="text-sm text-[var(--color-muted)]">
            Invite staff to your restaurant and manage their access.
          </p>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          <div className="mx-auto max-w-3xl">
            <OrganizationProfile routing="hash" />
          </div>
        </div>
      </div>
    </RequiresAdmin>
  )
}
