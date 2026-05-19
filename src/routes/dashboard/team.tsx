import { createFileRoute } from '@tanstack/react-router'
import { OrganizationProfile } from '@clerk/react'
import { RequiresAdmin } from '#/components/RequiresAdmin'
import { PageHeader } from '#/components/ui/PageHeader'

export const Route = createFileRoute('/dashboard/team')({
  component: TeamSection,
})

function TeamSection() {
  return (
    <RequiresAdmin>
      <div className="flex flex-1 flex-col overflow-hidden">
        <PageHeader
          title="Staff"
          subtitle="Invite your team and choose what each person can do."
        />
        <div className="flex-1 overflow-y-auto p-6">
          <div className="mx-auto max-w-3xl">
            <OrganizationProfile routing="hash" />
          </div>
        </div>
      </div>
    </RequiresAdmin>
  )
}
