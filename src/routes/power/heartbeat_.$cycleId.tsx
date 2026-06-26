import { createFileRoute } from '@tanstack/react-router'
import { useAuth } from '@clerk/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  approveHeartbeatCycle,
  fetchHeartbeatCycle,
  skipHeartbeatCycle,
  updateHeartbeatText,
  type HeartbeatCycleRow,
} from '#/lib/api'

export const Route = createFileRoute('/power/heartbeat_/$cycleId')({
  component: HeartbeatCycleDetailPage,
})

function StatusBadge({ status }: { status: string }) {
  const cls = (() => {
    switch (status) {
      case 'PROPOSED':
        return 'bg-amber-100 text-amber-700'
      case 'SENT':
        return 'bg-green-100 text-green-700'
      case 'SKIPPED':
        return 'bg-gray-100 text-gray-600'
      default:
        return 'bg-gray-100 text-gray-600'
    }
  })()
  return (
    <span className={`inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold ${cls}`}>
      {status}
    </span>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-[var(--color-border)] bg-white">
      <div className="border-b border-[var(--color-border)] px-5 py-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--color-muted)]">{title}</h2>
      </div>
      <div className="p-5">{children}</div>
    </div>
  )
}

function HeartbeatCycleDetailPage() {
  const { cycleId } = Route.useParams()
  const { getToken } = useAuth()

  const [cycle, setCycle] = useState<HeartbeatCycleRow | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [sentNote, setSentNote] = useState<string | null>(null)

  const [subject, setSubject] = useState('')
  const [bodyText, setBodyText] = useState('')
  const fieldsInitialized = useRef(false)

  const reload = useCallback(async () => {
    try {
      const token = await getToken()
      if (!token) return
      const data = await fetchHeartbeatCycle(token, cycleId)
      setCycle(data)
      if (!fieldsInitialized.current) {
        setSubject(data.subject ?? '')
        setBodyText(data.bodyText ?? '')
        fieldsInitialized.current = true
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load cycle')
    } finally {
      setLoading(false)
    }
  }, [getToken, cycleId])

  useEffect(() => {
    reload()
  }, [reload])

  const handleSave = async () => {
    setError(null)
    try {
      const token = await getToken()
      if (!token) return
      await updateHeartbeatText(token, cycleId, subject, bodyText)
      await reload()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed')
    }
  }

  const handleApprove = async () => {
    setError(null)
    try {
      const token = await getToken()
      if (!token) return
      const res = await approveHeartbeatCycle(token, cycleId)
      setSentNote(`Sent to ${res.recipientCount} customers`)
      await reload()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Approve failed')
    }
  }

  const handleSkip = async () => {
    setError(null)
    try {
      const token = await getToken()
      if (!token) return
      await skipHeartbeatCycle(token, cycleId)
      await reload()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Skip failed')
    }
  }

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <p className="text-sm text-[var(--color-muted)]">Loading...</p>
      </div>
    )
  }

  if (!cycle) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <p className="text-sm text-red-600">{error ?? 'Cycle not found'}</p>
      </div>
    )
  }

  const locked = cycle.status !== 'PROPOSED'

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Header bar */}
      <div className="border-b border-[var(--color-border)] bg-white px-6 py-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-serif text-xl font-bold text-[var(--color-primary)]">
              Heartbeat cycle
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-[var(--color-muted)]">
              <StatusBadge status={cycle.status} />
              <span className="font-mono text-xs">{cycle.triggerKind}</span>
              <span>{new Date(cycle.createdAt).toLocaleDateString()}</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleSave}
              disabled={locked}
              className="rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
            >
              Save
            </button>
            <button
              onClick={handleApprove}
              disabled={locked}
              className="rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-40"
            >
              Approve &amp; send
            </button>
            <button
              onClick={handleSkip}
              disabled={locked}
              className="rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm font-semibold text-[var(--color-primary)] hover:bg-[var(--color-surface)] disabled:opacity-40"
            >
              Skip
            </button>
            <button
              onClick={() => { fieldsInitialized.current = false; reload() }}
              className="rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm text-[var(--color-muted)] hover:bg-[var(--color-surface)]"
            >
              Refresh
            </button>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 space-y-6 overflow-y-auto p-6">
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {sentNote && cycle.status === 'SENT' && (
          <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
            {sentNote}
          </div>
        )}

        {cycle.status === 'SKIPPED' && cycle.skipReason && (
          <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-600">
            Skipped: {cycle.skipReason}
          </div>
        )}

        <Section title="Trigger">
          <p className="text-sm text-[var(--color-primary)]">{cycle.triggerDetail}</p>
        </Section>

        <Section title="Message">
          <label className="mb-1 block text-xs font-semibold uppercase text-[var(--color-muted)]">
            Subject
          </label>
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            disabled={locked}
            className="mb-4 w-full rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm text-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] disabled:opacity-60"
          />
          <label className="mb-1 block text-xs font-semibold uppercase text-[var(--color-muted)]">
            Body
          </label>
          <textarea
            value={bodyText}
            onChange={(e) => setBodyText(e.target.value)}
            disabled={locked}
            rows={10}
            className="w-full rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm text-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] disabled:opacity-60"
          />
          {locked && (
            <p className="mt-2 text-xs text-[var(--color-muted)]">
              This cycle is {cycle.status.toLowerCase()} and can no longer be edited.
            </p>
          )}
        </Section>
      </div>
    </div>
  )
}
