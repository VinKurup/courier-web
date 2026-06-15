import { createFileRoute, Link } from '@tanstack/react-router'
import { useAuth } from '@clerk/react'
import { useCallback, useEffect, useState } from 'react'
import {
  fetchContentCycles,
  triggerContentTick,
  type ContentCycleRow,
} from '#/lib/api'

export const Route = createFileRoute('/power/content')({
  component: ContentCockpit,
})

const ALL_STATUSES = [
  'All',
  'PROPOSED',
  'ASKED',
  'SLOTS_FILLED',
  'RENDERING',
  'DELIVERED',
  'POSTED',
  'RENDER_FAILED',
  'SKIPPED',
] as const

type StatusFilter = (typeof ALL_STATUSES)[number]

function statusBadgeClasses(status: string): string {
  switch (status) {
    case 'PROPOSED':
      return 'bg-amber-100 text-amber-700'
    case 'ASKED':
      return 'bg-blue-100 text-blue-700'
    case 'SLOTS_FILLED':
    case 'RENDERING':
      return 'bg-purple-100 text-purple-700'
    case 'DELIVERED':
      return 'bg-green-100 text-green-700'
    case 'POSTED':
      return 'bg-emerald-100 text-emerald-800'
    case 'RENDER_FAILED':
      return 'bg-red-100 text-red-700'
    case 'SKIPPED':
      return 'bg-gray-100 text-gray-600'
    default:
      return 'bg-gray-100 text-gray-600'
  }
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold ${statusBadgeClasses(status)}`}
    >
      {status}
    </span>
  )
}

function ContentCockpit() {
  const { getToken } = useAuth()
  const [cycles, setCycles] = useState<ContentCycleRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<StatusFilter>('All')
  const [ticking, setTicking] = useState(false)

  const load = useCallback(
    async (status: StatusFilter) => {
      setLoading(true)
      setError(null)
      try {
        const token = await getToken()
        if (!token) return
        const data = await fetchContentCycles(token, status === 'All' ? undefined : status)
        setCycles(data)
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load cycles')
      } finally {
        setLoading(false)
      }
    },
    [getToken],
  )

  useEffect(() => {
    load(activeTab)
  }, [activeTab, load])

  const handleTabChange = (tab: StatusFilter) => {
    setActiveTab(tab)
  }

  const handleTick = async () => {
    setTicking(true)
    try {
      const token = await getToken()
      if (!token) return
      await triggerContentTick(token)
      setTimeout(() => {
        load(activeTab)
        setTicking(false)
      }, 3000)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to trigger tick')
      setTicking(false)
    }
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div className="border-b border-[var(--color-border)] bg-white px-6 py-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-serif text-xl font-bold text-[var(--color-primary)]">Content</h1>
            <p className="text-sm text-[var(--color-muted)]">Content cycle queue across all restaurants.</p>
          </div>
          <button
            onClick={handleTick}
            disabled={ticking}
            className="rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {ticking ? 'Tick running…' : 'Run tick now'}
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-1">
          {ALL_STATUSES.map((tab) => (
            <button
              key={tab}
              onClick={() => handleTabChange(tab)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                activeTab === tab
                  ? 'bg-[var(--color-primary)] text-white'
                  : 'bg-[var(--color-surface)] text-[var(--color-muted)] hover:text-[var(--color-primary)]'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {loading ? (
          <p className="text-sm text-[var(--color-muted)]">Loading...</p>
        ) : error ? (
          <p className="text-sm text-red-600">{error}</p>
        ) : cycles.length === 0 ? (
          <p className="text-sm text-[var(--color-muted)]">No cycles found.</p>
        ) : (
          <div className="overflow-hidden rounded-lg border border-[var(--color-border)] bg-white">
            <table className="w-full text-sm">
              <thead className="bg-[var(--color-surface)] text-left text-xs font-semibold uppercase text-[var(--color-muted)]">
                <tr>
                  <th className="px-4 py-3">Restaurant</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Template</th>
                  <th className="px-4 py-3">Angle</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody>
                {cycles.map((c) => (
                  <tr key={c.id} className="border-t border-[var(--color-border)]">
                    <td className="px-4 py-3 font-medium text-[var(--color-primary)]">
                      {c.restaurantName}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={c.status} />
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[var(--color-muted)]">
                      {c.templateId}
                    </td>
                    <td className="max-w-xs px-4 py-3 text-[var(--color-muted)]">
                      <span className="block truncate">{c.angle ?? '—'}</span>
                    </td>
                    <td className="px-4 py-3 text-[var(--color-muted)]">
                      {new Date(c.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        to="/power/content/$cycleId"
                        params={{ cycleId: c.id }}
                        className="text-sm font-medium text-[var(--color-primary)] underline"
                      >
                        Open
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
