import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@clerk/react'
import {
  startStorefrontIngest,
  getStorefrontIngestJob,
  type IngestionJob,
} from '#/lib/api'

type Phase = 'idle' | 'pending' | 'crawling' | 'extracting' | 'ready' | 'failed'

export function IngestRunner() {
  const { getToken } = useAuth()
  const queryClient = useQueryClient()
  const [url, setUrl] = useState('')
  const [jobId, setJobId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const startMutation = useMutation({
    mutationFn: async (sourceUrl: string) => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return startStorefrontIngest(sourceUrl, token)
    },
    onSuccess: (job) => {
      setJobId(job.id)
      setError(null)
    },
    onError: (err: Error) => setError(err.message),
  })

  const { data: job } = useQuery<IngestionJob>({
    queryKey: ['storefront-ingest-job', jobId],
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return getStorefrontIngestJob(jobId!, token)
    },
    enabled: Boolean(jobId),
    refetchInterval: (q) => {
      const status = q.state.data?.status
      const terminal = status === 'ready' || status === 'failed' || status === 'applied'
      return terminal ? false : 2_500
    },
  })

  // When a job finishes, refresh the asset library queries so the new assets appear.
  useEffect(() => {
    if (job?.status === 'ready') {
      queryClient.invalidateQueries({ queryKey: ['storefront-assets'] })
    }
  }, [job?.status, queryClient])

  const phase: Phase = !jobId
    ? 'idle'
    : (job?.status as Phase) ?? 'pending'

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!url.trim()) return
    startMutation.mutate(url.trim())
  }

  return (
    <div>
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="url"
          placeholder="https://your-existing-site.com"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          disabled={startMutation.isPending || (phase !== 'idle' && phase !== 'ready' && phase !== 'failed')}
          className="flex-1 rounded border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={!url.trim() || startMutation.isPending}
          className="rounded bg-[var(--color-primary)] px-4 py-2 text-sm font-semibold text-white transition hover:bg-gray-800 disabled:opacity-50"
        >
          {startMutation.isPending ? 'Starting…' : 'Ingest'}
        </button>
      </form>

      {error && <p className="mt-2 text-xs text-red-500">{error}</p>}

      {jobId && phase !== 'idle' && (
        <div className="mt-3 rounded border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
          <PhaseLabel phase={phase} sourceUrl={job?.sourceUrl} />
          {phase === 'failed' && job?.errorMessage && (
            <p className="mt-1 text-xs text-red-600">{job.errorMessage}</p>
          )}
          {phase === 'ready' && (
            <p className="mt-1 text-xs text-[var(--color-muted)]">
              Assets are in your library. Compose your storefront below.
            </p>
          )}
        </div>
      )}
    </div>
  )
}

function PhaseLabel({ phase, sourceUrl }: { phase: Phase; sourceUrl?: string }) {
  const label: Record<Phase, string> = {
    idle: '',
    pending: 'Queued…',
    crawling: 'Crawling site…',
    extracting: 'Extracting assets…',
    ready: 'Done',
    failed: 'Failed',
  }
  const tone: Record<Phase, string> = {
    idle: '',
    pending: 'text-[var(--color-muted)]',
    crawling: 'text-blue-600',
    extracting: 'text-blue-600',
    ready: 'text-emerald-700',
    failed: 'text-red-600',
  }
  return (
    <p className={`text-sm font-medium ${tone[phase]}`}>
      {label[phase]} {sourceUrl && <span className="text-[var(--color-muted)] font-normal">· {sourceUrl}</span>}
    </p>
  )
}
