import { createFileRoute, Link } from '@tanstack/react-router'
import { useAuth } from '@clerk/react'
import { useEffect, useState } from 'react'
import { fetchAttributionCampaigns, type AttributionCampaign } from '#/lib/api'

export const Route = createFileRoute('/power/$orgId/attribution')({
  component: PowerAttribution,
})

function PowerAttribution() {
  const { orgId } = Route.useParams()
  const { getToken } = useAuth()
  const [rows, setRows] = useState<AttributionCampaign[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    ;(async () => {
      try {
        const token = await getToken()
        if (!token) return
        setRows(await fetchAttributionCampaigns(token, orgId))
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load attribution')
      } finally {
        setLoading(false)
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId, getToken])

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <p className="text-sm text-[var(--color-muted)]">Loading...</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <p className="text-sm text-red-600">{error}</p>
      </div>
    )
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div className="border-b border-[var(--color-border)] bg-white px-6 py-4">
        <Link
          to="/power/$orgId"
          params={{ orgId }}
          className="text-xs text-[var(--color-muted)] no-underline hover:underline"
        >
          ← Organization
        </Link>
        <h1 className="mt-1 text-base font-semibold text-[var(--color-primary)]">
          Message conversion
        </h1>
        <p className="font-mono text-xs text-[var(--color-muted)]">{orgId}</p>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        <div className="mx-auto max-w-3xl">
          {rows.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[var(--color-border)] bg-white p-5 text-sm text-[var(--color-muted)]">
              No campaigns yet.
            </div>
          ) : (
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="text-xs uppercase text-[var(--color-muted)]">
                  <th className="px-2 py-2 text-left font-semibold">Campaign</th>
                  <th className="px-2 py-2 text-right font-semibold">Sent</th>
                  <th className="px-2 py-2 text-right font-semibold">Tapped</th>
                  <th className="px-2 py-2 text-right font-semibold">Ordered</th>
                  <th className="px-2 py-2 text-right font-semibold">Revenue</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.campaignKey} className="border-t border-[var(--color-border)]">
                    <td className="px-2 py-2 font-mono text-[var(--color-primary)]">
                      {r.campaignKey}
                    </td>
                    <td className="px-2 py-2 text-right">{r.sent}</td>
                    <td className="px-2 py-2 text-right">{r.tapped}</td>
                    <td className="px-2 py-2 text-right">{r.ordered}</td>
                    <td className="px-2 py-2 text-right">
                      ${(r.revenueInCents / 100).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  )
}
