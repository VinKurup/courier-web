import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useAuth } from '@clerk/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  approveContentCycle,
  fetchContentCycleDetail,
  markContentCyclePosted,
  regenerateContentCycle,
  rerenderContentCycle,
  setContentCycleViews,
  skipContentCycle,
  updateContentClipTags,
  updateContentCycleText,
  type ContentCycleDetail,
} from '#/lib/api'

export const Route = createFileRoute('/power/content_/$cycleId')({
  component: ContentCycleDetailPage,
})

// ─── Small shared components ─────────────────────────────────────────────────

function StatusBadge({ status }: { status: string }) {
  const cls = (() => {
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
  })()
  return (
    <span className={`inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold ${cls}`}>
      {status}
    </span>
  )
}

function CopyButton({ value, label = 'Copy' }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false)
  const handleCopy = () => {
    navigator.clipboard.writeText(value).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }
  return (
    <button
      onClick={handleCopy}
      className="ml-2 rounded-md bg-[var(--color-surface)] px-2 py-1 text-xs font-semibold text-[var(--color-primary)] hover:bg-[var(--color-border)]"
    >
      {copied ? 'Copied!' : label}
    </button>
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

// ─── Main page ────────────────────────────────────────────────────────────────

function ContentCycleDetailPage() {
  const { cycleId } = Route.useParams()
  const { getToken } = useAuth()
  const navigate = useNavigate()

  const [detail, setDetail] = useState<ContentCycleDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Approve result panel
  const [approveResult, setApproveResult] = useState<{ uploadUrl: string; askMessage: string } | null>(null)

  // Caption editor
  const [caption, setCaption] = useState('')
  const captionInitialized = useRef(false)

  // Mark-posted form
  const [postPlatform, setPostPlatform] = useState('instagram')
  const [postUrl, setPostUrl] = useState('')

  const reload = useCallback(async () => {
    try {
      const token = await getToken()
      if (!token) return
      const data = await fetchContentCycleDetail(token, cycleId)
      setDetail(data)
      if (!captionInitialized.current) {
        setCaption(data.caption ?? '')
        captionInitialized.current = true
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

  const handleApprove = async () => {
    setError(null)
    try {
      const token = await getToken()
      if (!token) return
      const res = await approveContentCycle(token, cycleId)
      if (res.status === 'ASKED' && res.uploadUrl && res.askMessage) {
        setApproveResult({ uploadUrl: res.uploadUrl, askMessage: res.askMessage })
      }
      await reload()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Approve failed')
    }
  }

  const handleSkip = async () => {
    const reason = window.prompt('Reason for skipping?')
    if (reason === null) return
    setError(null)
    try {
      const token = await getToken()
      if (!token) return
      await skipContentCycle(token, cycleId, reason)
      await reload()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Skip failed')
    }
  }

  const handleRegenerate = async () => {
    setError(null)
    try {
      const token = await getToken()
      if (!token) return
      const res = await regenerateContentCycle(token, cycleId)
      if (res.ok && res.cycleId) {
        await navigate({ to: '/power/content/$cycleId', params: { cycleId: res.cycleId } })
      } else {
        await reload()
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Regenerate failed')
    }
  }

  const handleRerender = async () => {
    setError(null)
    try {
      const token = await getToken()
      if (!token) return
      await rerenderContentCycle(token, cycleId)
      await reload()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Re-render failed')
    }
  }

  const handleSaveCaption = async () => {
    setError(null)
    try {
      const token = await getToken()
      if (!token) return
      await updateContentCycleText(token, cycleId, { caption })
      await reload()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save caption failed')
    }
  }

  const handleSaveAndRerender = async () => {
    setError(null)
    try {
      const token = await getToken()
      if (!token) return
      await updateContentCycleText(token, cycleId, { caption })
      await rerenderContentCycle(token, cycleId)
      await reload()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save & re-render failed')
    }
  }

  const handleMarkPosted = async () => {
    if (!postPlatform.trim()) return
    setError(null)
    try {
      const token = await getToken()
      if (!token) return
      await markContentCyclePosted(token, cycleId, { platform: postPlatform.trim(), url: postUrl.trim() || undefined })
      await reload()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Mark posted failed')
    }
  }

  const handleClipTagsBlur = async (clipId: string, value: string) => {
    const tags = value
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    try {
      const token = await getToken()
      if (!token) return
      await updateContentClipTags(token, clipId, tags)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Tag update failed')
    }
  }

  const handleViewsBlur = async (value: string) => {
    const n = parseInt(value, 10)
    if (!Number.isFinite(n) || n < 0) return
    try {
      const token = await getToken()
      if (!token) return
      await setContentCycleViews(token, cycleId, n)
      await reload()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Views update failed')
    }
  }

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <p className="text-sm text-[var(--color-muted)]">Loading...</p>
      </div>
    )
  }

  if (!detail) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <p className="text-sm text-red-600">{error ?? 'Cycle not found'}</p>
      </div>
    )
  }

  const canRerender = detail.status === 'DELIVERED' || detail.status === 'RENDER_FAILED'

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Header bar */}
      <div className="border-b border-[var(--color-border)] bg-white px-6 py-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-serif text-xl font-bold text-[var(--color-primary)]">
              {detail.restaurantName}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-[var(--color-muted)]">
              <StatusBadge status={detail.status} />
              <span className="font-mono text-xs">{detail.templateId}</span>
              <span>{new Date(detail.createdAt).toLocaleDateString()}</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {detail.status === 'PROPOSED' && (
              <>
                <button
                  onClick={handleApprove}
                  className="rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700"
                >
                  Approve
                </button>
                <button
                  onClick={handleSkip}
                  className="rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm font-semibold text-[var(--color-primary)] hover:bg-[var(--color-surface)]"
                >
                  Skip
                </button>
                <button
                  onClick={handleRegenerate}
                  className="rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm font-semibold text-[var(--color-primary)] hover:bg-[var(--color-surface)]"
                >
                  Regenerate
                </button>
              </>
            )}
            {(detail.status === 'DELIVERED' || detail.status === 'RENDER_FAILED') && (
              <button
                onClick={handleRerender}
                className="rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm font-semibold text-[var(--color-primary)] hover:bg-[var(--color-surface)]"
              >
                {detail.status === 'RENDER_FAILED' ? 'Retry render' : 'Re-render'}
              </button>
            )}
            <button
              onClick={() => { captionInitialized.current = false; reload() }}
              className="rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm text-[var(--color-muted)] hover:bg-[var(--color-surface)]"
            >
              Refresh
            </button>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 space-y-6 overflow-y-auto p-6">
        {/* Error banner */}
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Approve handoff panel */}
        {approveResult && (
          <div className="rounded-lg border border-blue-200 bg-blue-50 p-5">
            <p className="mb-3 text-sm font-semibold text-blue-800">Wizard-of-Oz WhatsApp handoff</p>
            <div className="mb-4">
              <p className="mb-1 text-xs font-semibold uppercase text-blue-700">Upload URL</p>
              <div className="flex items-center gap-2">
                <code className="break-all rounded bg-white px-2 py-1 text-xs text-blue-900">
                  {approveResult.uploadUrl}
                </code>
                <CopyButton value={approveResult.uploadUrl} label="Copy URL" />
              </div>
            </div>
            <div>
              <p className="mb-1 text-xs font-semibold uppercase text-blue-700">Ask message</p>
              <pre className="whitespace-pre-wrap rounded bg-white p-3 text-xs text-blue-900">
                {approveResult.askMessage}
              </pre>
              <CopyButton value={approveResult.askMessage} label="Copy message" />
            </div>
          </div>
        )}

        {/* Editorial decision */}
        {detail.decision && (
          <Section title="Editorial decision">
            {detail.decision.rejectionReason && (
              <p className="mb-3 text-sm text-red-600">
                Rejection reason: {detail.decision.rejectionReason}
              </p>
            )}
            {detail.decision.candidates && detail.decision.candidates.length > 0 ? (
              <table className="w-full text-sm">
                <thead className="text-left text-xs font-semibold uppercase text-[var(--color-muted)]">
                  <tr>
                    <th className="pb-2 pr-4">Angle</th>
                    <th className="pb-2 pr-4">Score</th>
                    <th className="pb-2">Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.decision.candidates.map((c, i) => (
                    <tr key={i} className="border-t border-[var(--color-border)]">
                      <td className="py-2 pr-4 font-medium text-[var(--color-primary)]">{c.angle}</td>
                      <td className="py-2 pr-4 text-[var(--color-muted)]">{c.score}</td>
                      <td className="py-2 text-[var(--color-muted)]">{c.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="text-sm text-[var(--color-muted)]">No candidates.</p>
            )}
          </Section>
        )}

        {/* Script & shots */}
        {(detail.textParams || detail.requests.length > 0) && (
          <Section title="Script & shots">
            {detail.textParams && Object.keys(detail.textParams).length > 0 && (
              <div className="mb-4">
                <p className="mb-2 text-xs font-semibold uppercase text-[var(--color-muted)]">Text params</p>
                <dl className="space-y-1">
                  {Object.entries(detail.textParams).map(([k, v]) => (
                    <div key={k} className="flex gap-3 text-sm">
                      <dt className="w-32 shrink-0 font-medium text-[var(--color-primary)]">{k}</dt>
                      <dd className="text-[var(--color-muted)]">{v}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}

            {detail.requests.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-semibold uppercase text-[var(--color-muted)]">Shot requests</p>
                <ul className="space-y-1">
                  {detail.requests.map((r) => (
                    <li key={r.id} className="flex items-start gap-2 text-sm">
                      <span className="mt-0.5 text-base">
                        {r.fulfilledByClipId ? '✓' : '○'}
                      </span>
                      <span className="text-[var(--color-primary)]">{r.description}</span>
                      <span className="text-[var(--color-muted)]">~{r.targetSeconds}s</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Section>
        )}

        {/* Clips */}
        {detail.clips.length > 0 && (
          <Section title="Clips">
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
              {detail.clips.map((clip) => (
                <ClipCard
                  key={clip.id}
                  clip={clip}
                  onTagsBlur={(val) => handleClipTagsBlur(clip.id, val)}
                />
              ))}
            </div>
          </Section>
        )}

        {/* Caption editor */}
        <Section title="Caption">
          <textarea
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            rows={5}
            className="w-full rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm text-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
          />
          {detail.hashtags && detail.hashtags.length > 0 && (
            <p className="mt-2 text-xs text-[var(--color-muted)]">
              Hashtags (read-only): {detail.hashtags.join(' ')}
            </p>
          )}
          <div className="mt-3 flex gap-2">
            <button
              onClick={handleSaveCaption}
              className="rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-semibold text-white"
            >
              Save
            </button>
            <button
              onClick={handleSaveAndRerender}
              disabled={!canRerender}
              className="rounded-lg border border-[var(--color-primary)] px-4 py-2 text-sm font-semibold text-[var(--color-primary)] disabled:opacity-40"
            >
              Save & re-render
            </button>
          </div>
        </Section>

        {/* Final video */}
        {detail.finalVideoUrl && (
          <Section title="Final video">
            <video
              controls
              className="max-h-96 rounded-lg bg-black"
              src={detail.finalVideoUrl}
            />
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <a
                href={detail.finalVideoUrl}
                download
                className="rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm font-medium text-[var(--color-primary)] hover:bg-[var(--color-surface)]"
              >
                Download
              </a>
            </div>

            {detail.status === 'DELIVERED' && (
              <div className="mt-4 rounded-lg border border-[var(--color-border)] p-4">
                <p className="mb-3 text-sm font-semibold text-[var(--color-primary)]">Mark as posted</p>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={postPlatform}
                    onChange={(e) => setPostPlatform(e.target.value)}
                    placeholder="Platform (e.g. instagram)"
                    className="rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                  />
                  <input
                    type="text"
                    value={postUrl}
                    onChange={(e) => setPostUrl(e.target.value)}
                    placeholder="Post URL (optional)"
                    className="w-64 rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                  />
                  <button
                    onClick={handleMarkPosted}
                    className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                  >
                    Mark posted
                  </button>
                </div>
              </div>
            )}

            {detail.status === 'POSTED' && (
              <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
                <p className="mb-2 text-sm font-semibold text-emerald-800">Posted</p>
                {detail.postedPlatform && (
                  <p className="text-sm text-emerald-700">
                    Platform: <span className="font-medium">{detail.postedPlatform}</span>
                  </p>
                )}
                {detail.postedUrl && (
                  <p className="text-sm text-emerald-700">
                    URL:{' '}
                    <a href={detail.postedUrl} target="_blank" rel="noreferrer" className="underline">
                      {detail.postedUrl}
                    </a>
                  </p>
                )}
                <div className="mt-3 flex items-center gap-2">
                  <label className="text-sm text-emerald-700">Views (day 7):</label>
                  <input
                    type="number"
                    min={0}
                    defaultValue={detail.viewsDay7 ?? ''}
                    onBlur={(e) => handleViewsBlur(e.target.value)}
                    className="w-28 rounded-lg border border-emerald-300 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>
            )}
          </Section>
        )}
      </div>
    </div>
  )
}

// ─── Clip card ────────────────────────────────────────────────────────────────

function ClipCard({
  clip,
  onTagsBlur,
}: {
  clip: { id: string; url: string; tags: string[]; durationSeconds: number | null; timesUsed: number }
  onTagsBlur: (value: string) => void
}) {
  const [tagsValue, setTagsValue] = useState(clip.tags.join(', '))

  return (
    <div className="flex flex-col gap-2">
      <video
        src={clip.url}
        controls
        preload="metadata"
        className="h-48 w-full rounded-lg bg-black object-contain"
      />
      <p className="text-xs text-[var(--color-muted)]">
        {clip.durationSeconds != null ? `${clip.durationSeconds.toFixed(1)}s` : '—'}
        {' · '}
        used {clip.timesUsed}×
      </p>
      <input
        type="text"
        value={tagsValue}
        onChange={(e) => setTagsValue(e.target.value)}
        onBlur={(e) => onTagsBlur(e.target.value)}
        placeholder="tags, comma-separated"
        className="rounded-lg border border-[var(--color-border)] px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
      />
    </div>
  )
}
