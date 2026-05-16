import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@clerk/react'
import {
  listStorefrontAssets,
  updateStorefrontAsset,
  deleteStorefrontAsset,
  type StorefrontAsset,
  type StorefrontAssetKind,
  type StorefrontImagePayload,
  type StorefrontColorPayload,
  type StorefrontFontPayload,
  type StorefrontTextPayload,
} from '#/lib/api'

const TABS: Array<{ kind: StorefrontAssetKind; label: string }> = [
  { kind: 'IMAGE', label: 'Images' },
  { kind: 'COLOR', label: 'Colors' },
  { kind: 'FONT', label: 'Fonts' },
  { kind: 'TEXT', label: 'Text' },
]

interface AssetLibraryProps {
  /**
   * When provided, the library renders in picker mode: clicking an asset calls
   * `onSelect` instead of showing hide/delete affordances. Use this from
   * SectionComposer's section editors.
   */
  onSelect?: (asset: StorefrontAsset) => void
  /** Restrict picker to one kind. Tabs are hidden when set. */
  pickKind?: StorefrontAssetKind
}

export function AssetLibrary({ onSelect, pickKind }: AssetLibraryProps) {
  const [activeKind, setActiveKind] = useState<StorefrontAssetKind>(pickKind ?? 'IMAGE')
  const kind = pickKind ?? activeKind
  const pickerMode = Boolean(onSelect)
  const { getToken } = useAuth()
  const queryClient = useQueryClient()

  const { data, isLoading } = useQuery({
    queryKey: ['storefront-assets', kind],
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return listStorefrontAssets(token, { kind })
    },
    staleTime: 30_000,
  })

  const hideMutation = useMutation({
    mutationFn: async (asset: StorefrontAsset) => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return updateStorefrontAsset(asset.id, { hidden: !asset.hidden }, token)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['storefront-assets'] }),
  })

  const deleteMutation = useMutation({
    mutationFn: async (asset: StorefrontAsset) => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      await deleteStorefrontAsset(asset.id, token)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['storefront-assets'] }),
  })

  const assets = data?.assets ?? []

  return (
    <div className="flex h-full flex-col">
      {!pickKind && (
        <div className="flex gap-1 border-b border-[var(--color-border)]">
          {TABS.map((t) => (
            <button
              key={t.kind}
              type="button"
              onClick={() => setActiveKind(t.kind)}
              className={`px-3 py-2 text-sm font-medium transition ${
                activeKind === t.kind
                  ? 'border-b-2 border-[var(--color-primary)] text-[var(--color-primary)]'
                  : 'text-[var(--color-muted)] hover:text-[var(--color-primary)]'
              }`}
            >
              {t.label}
              <span className="ml-1.5 rounded-full bg-[var(--color-surface)] px-1.5 py-0.5 text-xs">
                {activeKind === t.kind ? data?.count ?? 0 : ''}
              </span>
            </button>
          ))}
        </div>
      )}

      <div className="flex-1 overflow-auto p-4">
        {isLoading && <p className="text-sm text-[var(--color-muted)]">Loading…</p>}
        {!isLoading && assets.length === 0 && (
          <p className="text-sm text-[var(--color-muted)]">
            No {kind.toLowerCase()} assets yet. Run an ingest to populate your library.
          </p>
        )}
        {!isLoading && assets.length > 0 && (
          <AssetGrid
            kind={kind}
            assets={assets}
            pickerMode={pickerMode}
            onSelect={onSelect}
            onToggleHide={(a) => hideMutation.mutate(a)}
            onDelete={(a) => {
              if (confirm('Delete this asset permanently? Use Hide instead if you might want it back.')) {
                deleteMutation.mutate(a)
              }
            }}
          />
        )}
      </div>
    </div>
  )
}

function AssetGrid({
  kind,
  assets,
  pickerMode,
  onSelect,
  onToggleHide,
  onDelete,
}: {
  kind: StorefrontAssetKind
  assets: StorefrontAsset[]
  pickerMode: boolean
  onSelect?: (a: StorefrontAsset) => void
  onToggleHide: (a: StorefrontAsset) => void
  onDelete: (a: StorefrontAsset) => void
}) {
  if (kind === 'IMAGE') {
    return (
      <div className="grid grid-cols-3 gap-3">
        {assets.map((a) => (
          <ImageAssetCard
            key={a.id}
            asset={a}
            pickerMode={pickerMode}
            onSelect={onSelect}
            onToggleHide={onToggleHide}
            onDelete={onDelete}
          />
        ))}
      </div>
    )
  }
  if (kind === 'COLOR') {
    return (
      <div className="grid grid-cols-2 gap-2">
        {assets.map((a) => (
          <ColorAssetCard
            key={a.id}
            asset={a}
            pickerMode={pickerMode}
            onSelect={onSelect}
            onToggleHide={onToggleHide}
            onDelete={onDelete}
          />
        ))}
      </div>
    )
  }
  if (kind === 'FONT') {
    return (
      <div className="space-y-2">
        {assets.map((a) => (
          <FontAssetCard
            key={a.id}
            asset={a}
            pickerMode={pickerMode}
            onSelect={onSelect}
            onToggleHide={onToggleHide}
            onDelete={onDelete}
          />
        ))}
      </div>
    )
  }
  return (
    <div className="space-y-2">
      {assets.map((a) => (
        <TextAssetCard
          key={a.id}
          asset={a}
          pickerMode={pickerMode}
          onSelect={onSelect}
          onToggleHide={onToggleHide}
          onDelete={onDelete}
        />
      ))}
    </div>
  )
}

interface CardProps {
  asset: StorefrontAsset
  pickerMode: boolean
  onSelect?: (a: StorefrontAsset) => void
  onToggleHide: (a: StorefrontAsset) => void
  onDelete: (a: StorefrontAsset) => void
}

function ImageAssetCard({ asset, pickerMode, onSelect, onToggleHide, onDelete }: CardProps) {
  const p = asset.payload as StorefrontImagePayload
  return (
    <div className={`group relative overflow-hidden rounded border border-[var(--color-border)] ${asset.hidden ? 'opacity-50' : ''}`}>
      <button
        type="button"
        onClick={() => pickerMode && onSelect?.(asset)}
        disabled={!pickerMode}
        className="block w-full"
      >
        <img src={p.url} alt={p.alt ?? ''} className="aspect-square w-full object-cover" />
      </button>
      {asset.contextHint && (
        <div className="absolute bottom-0 left-0 right-0 bg-black/50 px-2 py-1 text-xs text-white">
          {asset.contextHint}
        </div>
      )}
      {!pickerMode && (
        <AssetActions asset={asset} onToggleHide={onToggleHide} onDelete={onDelete} />
      )}
    </div>
  )
}

function ColorAssetCard({ asset, pickerMode, onSelect, onToggleHide, onDelete }: CardProps) {
  const p = asset.payload as StorefrontColorPayload
  return (
    <div className={`group relative flex items-center gap-3 rounded border border-[var(--color-border)] bg-white p-3 ${asset.hidden ? 'opacity-50' : ''}`}>
      <button
        type="button"
        onClick={() => pickerMode && onSelect?.(asset)}
        disabled={!pickerMode}
        className="flex flex-1 items-center gap-3 text-left"
      >
        <div
          className="h-10 w-10 shrink-0 rounded border border-[var(--color-border)]"
          style={{ backgroundColor: p.hex }}
        />
        <div className="min-w-0">
          <p className="text-sm font-medium text-[var(--color-primary)]">{p.hex}</p>
          <p className="text-xs text-[var(--color-muted)] capitalize">{p.role}</p>
        </div>
      </button>
      {!pickerMode && <AssetActions asset={asset} onToggleHide={onToggleHide} onDelete={onDelete} />}
    </div>
  )
}

function FontAssetCard({ asset, pickerMode, onSelect, onToggleHide, onDelete }: CardProps) {
  const p = asset.payload as StorefrontFontPayload
  return (
    <div className={`group relative flex items-center justify-between gap-3 rounded border border-[var(--color-border)] bg-white p-3 ${asset.hidden ? 'opacity-50' : ''}`}>
      <button
        type="button"
        onClick={() => pickerMode && onSelect?.(asset)}
        disabled={!pickerMode}
        className="flex-1 text-left"
      >
        <p className="text-lg" style={{ fontFamily: `"${p.family}", sans-serif` }}>
          {p.family}
        </p>
        <p className="text-xs text-[var(--color-muted)] capitalize">{p.role}</p>
      </button>
      {!pickerMode && <AssetActions asset={asset} onToggleHide={onToggleHide} onDelete={onDelete} />}
    </div>
  )
}

function TextAssetCard({ asset, pickerMode, onSelect, onToggleHide, onDelete }: CardProps) {
  const p = asset.payload as StorefrontTextPayload
  return (
    <div className={`group relative rounded border border-[var(--color-border)] bg-white p-3 ${asset.hidden ? 'opacity-50' : ''}`}>
      <button
        type="button"
        onClick={() => pickerMode && onSelect?.(asset)}
        disabled={!pickerMode}
        className="block w-full text-left"
      >
        <p className="line-clamp-3 text-sm text-[var(--color-primary)]">{p.content}</p>
        <div className="mt-2 flex items-center gap-2 text-xs text-[var(--color-muted)]">
          <span className="rounded bg-[var(--color-surface)] px-1.5 py-0.5 capitalize">{p.kind}</span>
          {asset.contextHint && <span>· {asset.contextHint}</span>}
        </div>
      </button>
      {!pickerMode && (
        <div className="mt-2">
          <AssetActions asset={asset} onToggleHide={onToggleHide} onDelete={onDelete} />
        </div>
      )}
    </div>
  )
}

function AssetActions({
  asset,
  onToggleHide,
  onDelete,
}: {
  asset: StorefrontAsset
  onToggleHide: (a: StorefrontAsset) => void
  onDelete: (a: StorefrontAsset) => void
}) {
  return (
    <div className="absolute right-2 top-2 flex gap-1 opacity-0 transition group-hover:opacity-100">
      <button
        type="button"
        onClick={() => onToggleHide(asset)}
        className="rounded bg-white/90 px-2 py-1 text-xs font-medium text-[var(--color-primary)] shadow hover:bg-white"
        title={asset.hidden ? 'Unhide' : 'Hide'}
      >
        {asset.hidden ? 'Unhide' : 'Hide'}
      </button>
      <button
        type="button"
        onClick={() => onDelete(asset)}
        className="rounded bg-white/90 px-2 py-1 text-xs font-medium text-red-600 shadow hover:bg-white"
        title="Delete permanently"
      >
        Del
      </button>
    </div>
  )
}
