import { createFileRoute, Link } from '@tanstack/react-router'
import { useAuth } from '@clerk/react'
import { useEffect, useState } from 'react'
import { fetchAllOrgs, type PowerOrganization } from '#/lib/api'

export const Route = createFileRoute('/power/')({
  component: PowerOrgsList,
})

function PowerOrgsList() {
  const { getToken } = useAuth()
  const [orgs, setOrgs] = useState<PowerOrganization[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    ;(async () => {
      try {
        const token = await getToken()
        if (!token) return
        const { data } = await fetchAllOrgs(token)
        setOrgs(data)
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load organizations')
      } finally {
        setLoading(false)
      }
    })()
  }, [getToken])

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div className="border-b border-[var(--color-border)] bg-white px-6 py-4">
        <h1 className="font-serif text-xl font-bold text-[var(--color-primary)]">Organizations</h1>
        <p className="text-sm text-[var(--color-muted)]">All restaurant orgs in the platform.</p>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {loading ? (
          <p className="text-sm text-[var(--color-muted)]">Loading...</p>
        ) : error ? (
          <p className="text-sm text-red-600">{error}</p>
        ) : orgs.length === 0 ? (
          <p className="text-sm text-[var(--color-muted)]">No organizations yet. Create one in Clerk to get started.</p>
        ) : (
          <div className="overflow-hidden rounded-lg border border-[var(--color-border)] bg-white">
            <table className="w-full text-sm">
              <thead className="bg-[var(--color-surface)] text-left text-xs font-semibold uppercase text-[var(--color-muted)]">
                <tr>
                  <th className="px-4 py-3">Org ID</th>
                  <th className="px-4 py-3">Stripe Connect</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody>
                {orgs.map((o) => (
                  <tr key={o.id} className="border-t border-[var(--color-border)]">
                    <td className="px-4 py-3 font-mono text-xs text-[var(--color-primary)]">{o.id}</td>
                    <td className="px-4 py-3">
                      <ConnectBadge org={o} />
                    </td>
                    <td className="px-4 py-3 text-[var(--color-muted)]">
                      {new Date(o.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        to="/power/$orgId"
                        params={{ orgId: o.id }}
                        className="text-sm font-medium text-[var(--color-primary)] underline"
                      >
                        Manage
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

function ConnectBadge({ org }: { org: PowerOrganization }) {
  if (org.stripeConnectOnboardedAt) {
    return (
      <span className="inline-flex h-6 items-center rounded-full bg-green-100 px-2.5 text-xs font-semibold text-green-700">
        Onboarded
      </span>
    )
  }
  if (org.stripeConnectAccountId) {
    return (
      <span className="inline-flex h-6 items-center rounded-full bg-amber-100 px-2.5 text-xs font-semibold text-amber-700">
        In progress
      </span>
    )
  }
  return (
    <span className="inline-flex h-6 items-center rounded-full bg-gray-100 px-2.5 text-xs font-semibold text-gray-600">
      Not started
    </span>
  )
}
