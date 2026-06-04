import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '@clerk/react'
import {
  fetchStorefront,
  fetchMyRestaurants,
  updateStorefront,
  mintStorefrontPreviewToken,
} from '#/lib/api'
import type {
  Storefront,
  StorefrontSection,
  StorefrontTheme,
  StorefrontAsset,
  StorefrontAssetKind,
  StorefrontColorPayload,
  ResolvedFont,
} from '#/lib/api'
import { useIsOperator } from '#/lib/auth'
import { CommandBar } from '#/components/dashboard/CommandBar'
import { useStorefrontEngine } from '#/hooks/use-storefront-engine'
import { PREVIEW_UPDATE, storefrontPreviewContent, isPreviewReadyMessage } from '#/lib/preview-bridge'
import { ImagePicker } from '#/components/ImagePicker'
import { AssetLibrary } from '#/components/storefront/AssetLibrary'
import { IngestRunner } from '#/components/storefront/IngestRunner'
import { SectionComposer } from '#/components/storefront/SectionComposer'
import { HeaderEditor } from '#/components/storefront/HeaderEditor'
import { FooterEditor } from '#/components/storefront/FooterEditor'
import { AssetPickerModal } from '#/components/storefront/AssetPickerModal'
import { FontCatalogModal } from '#/components/storefront/FontCatalogModal'
import { RequiresAdmin } from '#/components/RequiresAdmin'

export const Route = createFileRoute('/dashboard/storefront')({
  component: () => (
    <RequiresAdmin>
      <StorefrontSection />
    </RequiresAdmin>
  ),
})

const STOREFRONT_CONTEXT = `You are the storefront design agent. Help the restaurant edit their storefront — sections, theme, and the sticky header/footer chrome.`

function StorefrontSection() {
  const { getToken } = useAuth()
  const queryClient = useQueryClient()
  const isOperator = useIsOperator()
  const [tab, setTab] = useState<'preview' | 'settings'>('preview')

  const iframeRef = useRef<HTMLIFrameElement>(null)
  const previewReadyRef = useRef(false)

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

  const { data: previewTokenData } = useQuery({
    queryKey: ['storefront-preview-token'],
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return mintStorefrontPreviewToken(token)
    },
    staleTime: 50 * 60 * 1000,
    refetchInterval: 50 * 60 * 1000,
  })

  const storefrontEngine = useStorefrontEngine({
    hasDraft: storefront?.hasDraft ?? false,
    context: STOREFRONT_CONTEXT,
  })

  const handleDataChange = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['storefront'] })
    queryClient.invalidateQueries({ queryKey: ['storefront-assets'] })
  }, [queryClient])

  const handleToggleLive = useCallback(async () => {
    const token = await getToken()
    if (!token) return
    await updateStorefront({ isLive: !storefront?.isLive }, token)
    handleDataChange()
  }, [getToken, storefront?.isLive, handleDataChange])

  const baseDomain = import.meta.env.VITE_STOREFRONT_BASE_DOMAIN || 'localhost:5174'
  const protocol = baseDomain.startsWith('localhost') ? 'http' : 'https'
  const publicHost = storefront?.customDomain
    ? storefront.customDomain
    : storefront?.subdomain
      ? `${storefront.subdomain}.${baseDomain}`
      : null
  const scheme = storefront?.customDomain ? 'https' : protocol
  const publicUrl = publicHost ? `${scheme}://${publicHost}` : null
  // Same value as publicUrl; named separately as the postMessage targetOrigin.
  const storefrontOrigin = publicUrl

  const previewUrl = useMemo(() => {
    if (!publicHost || !previewTokenData?.token) return null
    const params = new URLSearchParams({ token: previewTokenData.token })
    return `${scheme}://${publicHost}/preview?${params.toString()}`
  }, [publicHost, previewTokenData?.token, scheme])

  // Push the current draft content into the preview iframe. No reload — the
  // iframe loaded once via token and merges pushed content in place.
  const pushPreview = useCallback(() => {
    const win = iframeRef.current?.contentWindow
    if (!win || !storefront || !storefrontOrigin) return
    win.postMessage({ type: PREVIEW_UPDATE, storefront: storefrontPreviewContent(storefront) }, storefrontOrigin)
  }, [storefront, storefrontOrigin])

  // The iframe remounts when previewUrl changes (e.g. token rotation). Wait for
  // the fresh iframe's ready handshake before pushing again.
  useEffect(() => {
    previewReadyRef.current = false
  }, [previewUrl])

  // Re-push whenever the storefront content changes (agent turn, manual edit,
  // publish, or discard all invalidate ['storefront']).
  useEffect(() => {
    if (previewReadyRef.current) pushPreview()
  }, [pushPreview])

  // Handshake: when the iframe says it's listening, push current state.
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (!isPreviewReadyMessage(e, storefrontOrigin)) return
      previewReadyRef.current = true
      pushPreview()
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [storefrontOrigin, pushPreview])

  if (isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <p className="text-sm text-[var(--color-muted)]">Loading...</p>
      </div>
    )
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden bg-white">
      <div className="flex items-start justify-between border-b border-[var(--color-border)] px-6 py-5">
        <div>
          <h1 className="font-serif text-2xl font-bold text-[var(--color-primary)]">Your page</h1>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            {restaurant?.name ? `What customers see when they visit ${restaurant.name} online.` : 'What customers see when they visit you online.'}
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
              View live page
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M14 3h7m0 0v7m0-7L10 14" />
              </svg>
            </a>
          )}
        </div>
      </div>

      <div className="flex items-center gap-4 border-b border-[var(--color-border)] px-6">
        <TabButton active={tab === 'preview'} onClick={() => setTab('preview')}>
          Preview
        </TabButton>
        <TabButton active={tab === 'settings'} onClick={() => setTab('settings')}>
          Settings
        </TabButton>
      </div>

      {tab === 'preview' ? (
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 overflow-hidden bg-[var(--color-surface)] p-4 pb-28">
            {previewUrl ? (
              <iframe
                ref={iframeRef}
                src={previewUrl}
                title="Storefront preview"
                className="h-full w-full rounded-lg border border-[var(--color-border)] bg-white shadow-sm"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-[var(--color-muted)]">
                Set up your subdomain in Settings to enable the preview.
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-6 pb-44">
          <StorefrontPanel
            storefront={storefront ?? null}
            publicUrl={publicUrl}
            onToggleLive={handleToggleLive}
            isOperator={isOperator}
          />
        </div>
      )}

      <CommandBar engine={storefrontEngine} placeholder="Describe a change to your page…" />
    </div>
  )
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`-mb-px border-b-2 px-1 py-3 text-sm font-medium transition ${
        active
          ? 'border-[var(--color-primary)] text-[var(--color-primary)]'
          : 'border-transparent text-[var(--color-muted)] hover:text-[var(--color-primary)]'
      }`}
    >
      {children}
    </button>
  )
}

function StorefrontPanel({
  storefront,
  publicUrl,
  onToggleLive,
  isOperator,
}: {
  storefront: (Storefront & { subdomain: string | null }) | null
  publicUrl: string | null
  onToggleLive: () => void
  isOperator: boolean
}) {
  const isLive = storefront?.isLive ?? false

  return (
    <div className="space-y-6">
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

      {publicUrl && (
        <div className="rounded-lg border border-[var(--color-border)] bg-white p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h3 className="mb-2 font-semibold text-[var(--color-primary)]">Web address</h3>
              <div className="flex items-center gap-2">
                <span className="flex-1 truncate rounded bg-[var(--color-surface)] px-3 py-2 font-mono text-sm text-[var(--color-primary)]">
                  {storefront?.subdomain
                    ? `${storefront.subdomain}.${import.meta.env.VITE_BASE_DOMAIN || 'runyourtable.com'}`
                    : publicUrl}
                </span>
                <a
                  href={publicUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm text-[var(--color-muted)] transition hover:text-[var(--color-primary)]"
                >
                  Open
                </a>
              </div>
            </div>
          </div>
          <Link
            to="/dashboard/settings/web-address"
            className="mt-3 inline-block text-xs text-[var(--color-muted)] hover:text-[var(--color-primary)]"
          >
            Manage web address →
          </Link>
        </div>
      )}

      {/* Theme — interactive for operators, read-only for restaurants */}
      <ThemePanel theme={storefront?.theme ?? null} isOperator={isOperator} />

      {isOperator && (
        <>
          <div className="rounded-lg border border-[var(--color-border)] bg-white p-5">
            <h3 className="mb-1 font-semibold text-[var(--color-primary)]">Import from existing site</h3>
            <p className="mb-3 text-sm text-[var(--color-muted)]">
              Paste a URL to extract images, colors, fonts, and text into the asset library.
            </p>
            <IngestRunner />
          </div>

          <div className="rounded-lg border border-[var(--color-border)] bg-white p-5">
            <h3 className="mb-1 font-semibold text-[var(--color-primary)]">Asset library</h3>
            <p className="mb-3 text-sm text-[var(--color-muted)]">
              Reusable images, colors, fonts, and text snippets — populated by ingestion.
            </p>
            <div className="h-96 overflow-hidden rounded border border-[var(--color-border)]">
              <AssetLibrary />
            </div>
          </div>

          <div className="rounded-lg border border-[var(--color-border)] bg-white p-5">
            <HeaderEditor
              initialHeader={storefront?.header}
              sections={(storefront?.sections as StorefrontSection[]) ?? []}
            />
          </div>

          <div className="rounded-lg border border-[var(--color-border)] bg-white p-5">
            <SectionComposer initialSections={(storefront?.sections as StorefrontSection[]) ?? []} />
          </div>

          <div className="rounded-lg border border-[var(--color-border)] bg-white p-5">
            <FooterEditor initialFooter={storefront?.footer} />
          </div>

          <div className="rounded-lg border border-[var(--color-border)] bg-white p-5">
            <h3 className="mb-1 font-semibold text-[var(--color-primary)]">Upload an image</h3>
            <p className="mb-3 text-sm text-[var(--color-muted)]">
              For images that aren't on the source site. Lands in the library's IMAGE tab.
            </p>
            <ImagePicker />
          </div>
        </>
      )}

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

type ThemeColorKey = 'primaryColor' | 'accentColor' | 'backgroundColor' | 'textColor'
type ThemeFontKey = 'headingFont' | 'bodyFont'

interface PickerTarget {
  field: ThemeColorKey | ThemeFontKey
  kind: 'COLOR' | 'FONT'
}

function ThemePanel({ theme, isOperator }: { theme: StorefrontTheme | null; isOperator: boolean }) {
  const { getToken } = useAuth()
  const queryClient = useQueryClient()
  const [picker, setPicker] = useState<PickerTarget | null>(null)
  const [fontField, setFontField] = useState<ThemeFontKey | null>(null)

  const applyAsset = async (target: PickerTarget, asset: StorefrontAsset) => {
    const token = await getToken()
    if (!token) return
    const next: StorefrontTheme = { ...(theme ?? {}) }
    const p = asset.payload as StorefrontColorPayload
    next[target.field as ThemeColorKey] = p.hex
    await updateStorefront({ theme: next as unknown as Record<string, unknown> }, token)
    queryClient.invalidateQueries({ queryKey: ['storefront'] })
  }

  const applyFont = async (field: ThemeFontKey, family: string) => {
    const token = await getToken()
    if (!token) return
    const next: StorefrontTheme = { ...(theme ?? {}), [field]: family }
    await updateStorefront({ theme: next as unknown as Record<string, unknown> }, token)
    queryClient.invalidateQueries({ queryKey: ['storefront'] })
  }

  return (
    <div className="rounded-lg border border-[var(--color-border)] bg-white p-5">
      <h3 className="mb-3 font-semibold text-[var(--color-primary)]">Theme</h3>
      <p className="mb-4 text-sm text-[var(--color-muted)]">
        {isOperator
          ? 'Click any field to change it. Fonts are picked from the supported palette.'
          : 'Ask the assistant to update colors, fonts, or layout.'}
      </p>
      <div className="grid grid-cols-2 gap-4">
        <ThemeField
          label="Primary Color"
          value={theme?.primaryColor}
          onClick={isOperator ? () => setPicker({ field: 'primaryColor', kind: 'COLOR' }) : undefined}
        />
        <ThemeField
          label="Background Color"
          value={theme?.backgroundColor}
          onClick={isOperator ? () => setPicker({ field: 'backgroundColor', kind: 'COLOR' }) : undefined}
        />
        <ThemeField
          label="Accent Color"
          value={theme?.accentColor}
          onClick={isOperator ? () => setPicker({ field: 'accentColor', kind: 'COLOR' }) : undefined}
        />
        <ThemeField
          label="Text Color"
          value={theme?.textColor}
          onClick={isOperator ? () => setPicker({ field: 'textColor', kind: 'COLOR' }) : undefined}
        />
        <FontField
          label="Heading Font"
          requested={theme?.headingFont || theme?.fontFamily}
          resolved={theme?.resolvedFonts?.heading}
          isOperator={isOperator}
          onPick={() => setFontField('headingFont')}
        />
        <FontField
          label="Body Font"
          requested={theme?.bodyFont}
          resolved={theme?.resolvedFonts?.body}
          isOperator={isOperator}
          onPick={() => setFontField('bodyFont')}
        />
        <ThemeField label="Border Radius" value={theme?.borderRadius} isColor={false} />
      </div>

      {picker && (
        <AssetPickerModal
          kind={picker.kind as StorefrontAssetKind}
          onClose={() => setPicker(null)}
          onSelect={(asset) => {
            void applyAsset(picker, asset)
          }}
        />
      )}

      {fontField && (
        <FontCatalogModal
          current={fontField === 'headingFont' ? theme?.headingFont || theme?.fontFamily : theme?.bodyFont}
          onClose={() => setFontField(null)}
          onSelect={(family) => {
            void applyFont(fontField, family)
          }}
        />
      )}
    </div>
  )
}

/**
 * A theme font field that's honest about what visitors actually see. If the
 * stored font (often imported from the restaurant's old site) isn't one the
 * platform can render, we say so plainly and offer the two real choices —
 * pick a supported font, or request the exact font as a white-glove setup —
 * rather than implying a font that silently falls back to the default.
 */
function FontField({
  label,
  requested,
  resolved,
  isOperator,
  onPick,
}: {
  label: string
  requested?: string
  resolved?: ResolvedFont | null
  isOperator: boolean
  onPick: () => void
}) {
  const unavailable = Boolean(requested) && resolved?.renderable === false
  const Wrapper = isOperator ? 'button' : 'div'
  return (
    <div className="flex flex-col gap-1">
      <Wrapper
        type={isOperator ? 'button' : undefined}
        onClick={isOperator ? onPick : undefined}
        className={`flex items-center gap-2 text-left ${
          isOperator ? 'rounded p-1.5 transition hover:bg-[var(--color-surface)]' : ''
        }`}
      >
        <div className="min-w-0">
          <span className="text-xs font-medium text-[var(--color-muted)]">{label}</span>
          <p className="flex items-center gap-1.5 text-sm text-[var(--color-primary)]">
            {requested || <span className="italic text-[var(--color-muted)]">Default</span>}
            {resolved?.renderable && resolved.source === 'fontshare' && (
              <span className="rounded bg-[var(--color-surface)] px-1.5 py-0.5 text-[10px] font-medium uppercase text-[var(--color-muted)]">
                Fontshare
              </span>
            )}
            {unavailable && (
              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium uppercase text-amber-700">
                Not available
              </span>
            )}
          </p>
        </div>
      </Wrapper>
      {unavailable && (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs text-amber-800">
          <p>
            <span className="font-semibold">{requested}</span> isn’t available on the platform, so
            visitors currently see your default font instead.
          </p>
          {isOperator && (
            <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
              <button
                type="button"
                onClick={onPick}
                className="font-medium text-amber-900 underline hover:no-underline"
              >
                Choose a supported font
              </button>
              <a
                href={`mailto:support@runyourtable.com?subject=${encodeURIComponent(
                  `Custom font request: ${requested}`,
                )}&body=${encodeURIComponent(
                  `We'd like to use "${requested}" on our storefront. Can you set it up?`,
                )}`}
                className="font-medium text-amber-900 underline hover:no-underline"
              >
                Request this exact font
              </a>
            </p>
          )}
        </div>
      )}
    </div>
  )
}

function ThemeField({
  label,
  value,
  isColor = true,
  onClick,
}: {
  label: string
  value?: string
  isColor?: boolean
  onClick?: () => void
}) {
  const clickable = Boolean(onClick)
  const Wrapper = clickable ? 'button' : 'div'
  return (
    <Wrapper
      type={clickable ? 'button' : undefined}
      onClick={onClick}
      className={`flex items-center gap-2 text-left ${
        clickable ? 'rounded p-1.5 transition hover:bg-[var(--color-surface)]' : ''
      }`}
    >
      {isColor && value && (
        <div
          className="h-6 w-6 shrink-0 rounded border border-[var(--color-border)]"
          style={{ backgroundColor: value }}
        />
      )}
      <div className="min-w-0">
        <span className="text-xs font-medium text-[var(--color-muted)]">{label}</span>
        <p className="text-sm text-[var(--color-primary)]">
          {value || <span className="italic text-[var(--color-muted)]">Default</span>}
        </p>
      </div>
    </Wrapper>
  )
}
