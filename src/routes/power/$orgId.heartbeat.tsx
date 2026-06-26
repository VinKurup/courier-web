import { createFileRoute, Link } from '@tanstack/react-router'
import { useAuth } from '@clerk/react'
import { useEffect, useState } from 'react'
import { fetchHeartbeatCycles, type HeartbeatCycleRow } from '#/lib/api'

export const Route = createFileRoute('/power/$orgId/heartbeat')({
  component: PowerHeartbeat,
})

function PowerHeartbeat() {
  const { orgId } = Route.useParams()
  const { getToken } = useAuth()
  const [rows, setRows] = useState<HeartbeatCycleRow[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    ;(async () => {
      try {
        const token = await getToken()
        if (!token) return
        setRows(await fetchHeartbeatCycles(token, orgId))
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load heartbeat')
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
          Marketing heartbeat
        </h1>
        <p className="font-mono text-xs text-[var(--color-muted)]">{orgId}</p>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        <div className="mx-auto max-w-3xl">
          {rows.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[var(--color-border)] bg-white p-5 text-sm text-[var(--color-muted)]">
              No cycles yet.
            </div>
          ) : (
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="text-xs uppercase text-[var(--color-muted)]">
                  <th className="px-2 py-2 text-left font-semibold">Status</th>
                  <th className="px-2 py-2 text-left font-semibold">Trigger</th>
                  <th className="px-2 py-2 text-left font-semibold">Subject</th>
                  <th className="px-2 py-2 text-right font-semibold">Created</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t border-[var(--color-border)]">
                    <td className="px-2 py-2">
                      <Link
                        to="/power/heartbeat/$cycleId"
                        params={{ cycleId: r.id }}
                        className="font-medium text-[var(--color-primary)] no-underline hover:underline"
                      >
                        {r.status}
                      </Link>
                    </td>
                    <td className="px-2 py-2 text-[var(--color-muted)]">
                      {r.triggerDetail}
                    </td>
                    <td className="px-2 py-2 text-[var(--color-primary)]">
                      {r.subject}
                    </td>
                    <td className="px-2 py-2 text-right text-[var(--color-muted)]">
                      {new Date(r.createdAt).toLocaleDateString()}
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
