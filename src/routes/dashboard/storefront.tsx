import { createFileRoute } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { useAuth } from '@clerk/react'
import { fetchStorefront, fetchMyRestaurants, updateStorefront, fetchCustomDomainStatus } from '#/lib/api'
import type { Storefront, CustomDomainPhase } from '#/lib/api'
import { AgentChat } from '#/components/dashboard/AgentChat'
import { ImagePicker } from '#/components/ImagePicker'

export const Route = createFileRoute('/dashboard/storefront')({
  component: StorefrontSection,
})

const STOREFRONT_CONTEXT = `You are the storefront design agent. Build a beautiful, branded website for this restaurant using sections and theme customization.`

const STOREFRONT_PROMPTS = [
  'Build me a professional website',
  'Make it feel upscale',
  'Redesign my storefront',
]

function StorefrontSection() {
  const { getToken } = useAuth()
  const queryClient = useQueryClient()

  const { data: restaurants } = useQuery({
    queryKey: ['my-restaurants'],
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return fetchMyRestaurants(token)
    },
    staleTime: 5 * 60 * 1000,
  })

  const restaurant = restaurants?.[0]

  const { data: storefront, isLoading } = useQuery({
    queryKey: ['storefront'],
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return fetchStorefront(token)
    },
    staleTime: 30_000,
  })

  const handleDataChange = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['storefront'] })
  }, [queryClient])

  const handleToggleLive = useCallback(async () => {
    const token = await getToken()
    if (!token) return
    await updateStorefront({ isLive: !storefront?.isLive }, token)
    handleDataChange()
  }, [getToken, storefront?.isLive, handleDataChange])

  if (isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <p className="text-sm text-[var(--color-muted)]">Loading...</p>
      </div>
    )
  }

  // Storefronts now live on their own subdomain (or custom domain). Build the
  // URL from the storefront's subdomain; fall back to the customDomain if set.
  // VITE_STOREFRONT_BASE_DOMAIN: e.g. "runyourtable.com" in prod, "localhost:5174" in dev.
  const baseDomain = import.meta.env.VITE_STOREFRONT_BASE_DOMAIN || 'localhost:5174'
  const protocol = baseDomain.startsWith('localhost') ? 'http' : 'https'
  const publicUrl = storefront?.customDomain
    ? `https://${storefront.customDomain}`
    : storefront?.subdomain
      ? `${protocol}://${storefront.subdomain}.${baseDomain}`
      : null

  return (
    <div className="flex flex-1 overflow-hidden">
      {/* Main content */}
      <div className="flex-1 overflow-y-auto bg-white p-6">
        <div className="mb-6 flex items-start justify-between">
          <div>
            <h1 className="font-serif text-2xl font-bold text-[var(--color-primary)]">Storefront</h1>
            <p className="text-sm text-[var(--color-muted)]">
              {restaurant?.name ?? 'Configure your public presence'}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {publicUrl && (
              <a
                href={publicUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border)] px-3 py-1.5 text-sm text-[var(--color-muted)] transition hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]"
              >
                Preview
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M14 3h7m0 0v7m0-7L10 14" />
                </svg>
              </a>
            )}
          </div>
        </div>

        <StorefrontPanel storefront={storefront ?? null} publicUrl={publicUrl} onToggleLive={handleToggleLive} />
      </div>

      {/* Agent chat */}
      <div className="w-96 shrink-0">
        <AgentChat
          context={STOREFRONT_CONTEXT}
          onDataChange={handleDataChange}
          suggestedPrompts={STOREFRONT_PROMPTS}
          agentType="storefront"
        />
      </div>
    </div>
  )
}

function StorefrontPanel({
  storefront,
  publicUrl,
  onToggleLive,
}: {
  storefront: (Storefront & { subdomain: string | null }) | null
  publicUrl: string | null
  onToggleLive: () => void
}) {
  const isLive = storefront?.isLive ?? false
  const theme = storefront?.theme

  return (
    <div className="space-y-6">
      {/* Status */}
      <div className="flex items-center justify-between rounded-lg border border-[var(--color-border)] bg-white p-5">
        <div>
          <h3 className="font-semibold text-[var(--color-primary)]">Status</h3>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            {isLive
              ? 'Your storefront is live and visible to customers.'
              : 'Your storefront is in draft mode. Go live when ready.'}
          </p>
        </div>
        <button
          type="button"
          onClick={onToggleLive}
          className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition ${
            isLive
              ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
              : 'bg-[var(--color-primary)] text-white hover:bg-gray-800'
          }`}
        >
          {isLive ? 'Live' : 'Go Live'}
        </button>
      </div>

      {/* Public URL */}
      {publicUrl && (
        <div className="rounded-lg border border-[var(--color-border)] bg-white p-5">
          <h3 className="mb-2 font-semibold text-[var(--color-primary)]">Public URL</h3>
          <div className="flex items-center gap-2">
            <code className="flex-1 rounded bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-primary)]">
              {storefront?.subdomain
                ? `${storefront.subdomain}.${import.meta.env.VITE_BASE_DOMAIN || 'runyourtable.com'}`
                : publicUrl}
            </code>
            <a
              href={publicUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm text-[var(--color-muted)] transition hover:text-[var(--color-primary)]"
            >
              Open
            </a>
          </div>
          {storefront?.customDomain && <CustomDomainStatus />}
        </div>
      )}

      {/* Sections */}
      {storefront?.sections && (storefront.sections as Array<{ type: string }>).length > 0 && (
        <div className="rounded-lg border border-[var(--color-border)] bg-white p-5">
          <h3 className="mb-3 font-semibold text-[var(--color-primary)]">Page Sections</h3>
          <div className="flex flex-wrap gap-2">
            {(storefront.sections as Array<{ type: string; id: string }>).map((s) => (
              <span
                key={s.id}
                className="rounded-full bg-[var(--color-surface)] px-3 py-1 text-xs font-medium capitalize text-[var(--color-primary)]"
              >
                {s.type}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Theme */}
      <div className="rounded-lg border border-[var(--color-border)] bg-white p-5">
        <h3 className="mb-3 font-semibold text-[var(--color-primary)]">Theme</h3>
        <p className="mb-4 text-sm text-[var(--color-muted)]">
          Use the assistant to customize your storefront's look and feel.
        </p>
        <div className="grid grid-cols-2 gap-4">
          <ThemeField label="Primary Color" value={theme?.primaryColor} />
          <ThemeField label="Background Color" value={theme?.backgroundColor} />
          <ThemeField label="Heading Font" value={theme?.headingFont || theme?.fontFamily} isColor={false} />
          <ThemeField label="Body Font" value={theme?.bodyFont} isColor={false} />
          <ThemeField label="Accent Color" value={theme?.accentColor} />
          <ThemeField label="Border Radius" value={theme?.borderRadius} isColor={false} />
        </div>
      </div>

      {/* Image upload — drop a photo, copy the URL into the agent chat */}
      <div className="rounded-lg border border-[var(--color-border)] bg-white p-5">
        <h3 className="mb-1 font-semibold text-[var(--color-primary)]">Upload an image</h3>
        <p className="mb-3 text-sm text-[var(--color-muted)]">
          Drop a photo to host it on our CDN, then paste the URL into the assistant — "use this for the hero".
        </p>
        <ImagePicker />
      </div>

      {/* SEO */}
      <div className="rounded-lg border border-[var(--color-border)] bg-white p-5">
        <h3 className="mb-3 font-semibold text-[var(--color-primary)]">SEO</h3>
        <p className="mb-4 text-sm text-[var(--color-muted)]">
          Use the assistant to set your page title and description for search engines.
        </p>
        <div className="space-y-3">
          <div>
            <span className="text-xs font-medium text-[var(--color-muted)]">Title</span>
            <p className="mt-0.5 text-sm text-[var(--color-primary)]">
              {storefront?.seoTitle || <span className="italic text-[var(--color-muted)]">Not set</span>}
            </p>
          </div>
          <div>
            <span className="text-xs font-medium text-[var(--color-muted)]">Description</span>
            <p className="mt-0.5 text-sm text-[var(--color-primary)]">
              {storefront?.seoDescription || <span className="italic text-[var(--color-muted)]">Not set</span>}
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

/**
 * Status pill for the org's custom domain. Polls every 10s while in a transient
 * state (pending_dns / pending_ssl) so the user sees progress without refreshing.
 */
function CustomDomainStatus() {
  const { getToken } = useAuth()
  const { data } = useQuery({
    queryKey: ['custom-domain-status'],
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return fetchCustomDomainStatus(token)
    },
    refetchInterval: (q) => {
      const phase = q.state.data?.status?.phase
      return phase === 'pending_dns' || phase === 'pending_ssl' ? 10_000 : false
    },
  })

  if (!data?.connected || !data.status) return null
  const phase = data.status.phase
  const tone = PHASE_TONES[phase]

  return (
    <div className="mt-3 rounded border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[var(--color-muted)]">Custom domain</p>
          <p className="text-sm font-semibold text-[var(--color-primary)]">{data.domain}</p>
        </div>
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${tone.classes}`}>
          {tone.label}
        </span>
      </div>
      {phase !== 'active' && data.cnameTarget && (
        <p className="mt-2 text-xs text-[var(--color-muted)]">
          DNS target: <code className="text-[var(--color-primary)]">{data.cnameTarget}</code>
        </p>
      )}
      {phase === 'error' && data.status.verificationErrors?.length ? (
        <p className="mt-2 text-xs text-red-600">{data.status.verificationErrors[0]}</p>
      ) : null}
    </div>
  )
}

const PHASE_TONES: Record<CustomDomainPhase, { label: string; classes: string }> = {
  pending_dns: { label: 'Waiting for DNS', classes: 'bg-amber-100 text-amber-700' },
  pending_ssl: { label: 'Issuing SSL…', classes: 'bg-blue-100 text-blue-700' },
  active: { label: 'Live', classes: 'bg-emerald-100 text-emerald-700' },
  error: { label: 'Error', classes: 'bg-red-100 text-red-700' },
}

function ThemeField({ label, value, isColor = true }: { label: string; value?: string; isColor?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      {isColor && value && (
        <div
          className="h-6 w-6 shrink-0 rounded border border-[var(--color-border)]"
          style={{ backgroundColor: value }}
        />
      )}
      <div>
        <span className="text-xs font-medium text-[var(--color-muted)]">{label}</span>
        <p className="text-sm text-[var(--color-primary)]">
          {value || <span className="italic text-[var(--color-muted)]">Default</span>}
        </p>
      </div>
    </div>
  )
}
