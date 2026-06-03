import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '@clerk/react'
import { useQueryClient } from '@tanstack/react-query'
import type { StorefrontAsset, StorefrontAssetKind } from '#/lib/api'
import { AssetLibrary } from './AssetLibrary'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000'

export function AssetPickerModal({
  kind,
  onClose,
  onSelect,
}: {
  kind: StorefrontAssetKind
  onClose: () => void
  onSelect: (asset: StorefrontAsset) => void
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      onClick={onClose}
    >
      <div
        className="flex h-[80vh] w-[min(800px,90vw)] flex-col rounded-lg bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--color-border)] px-4 py-3">
          <h3 className="font-semibold text-[var(--color-primary)]">
            Pick {kind.toLowerCase()} from library
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded px-2 py-1 text-sm text-[var(--color-muted)] hover:bg-[var(--color-surface)]"
          >
            Close
          </button>
        </div>
        {kind === 'IMAGE' && <ModalUploadZone />}
        <div className="flex-1 overflow-hidden">
          <AssetLibrary
            pickKind={kind}
            onSelect={(asset) => {
              onSelect(asset)
              onClose()
            }}
          />
        </div>
      </div>
    </div>
  )
}

/**
 * Compact upload zone shown above the image grid. New uploads land in the
 * library via `POST /v1/uploads/storefront-image` (which now persists a
 * `StorefrontAsset` row), so refetching the list query is all that's needed
 * for the tile to appear below.
 */
function ModalUploadZone() {
  const { getToken } = useAuth()
  const queryClient = useQueryClient()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const upload = useCallback(
    async (file: File) => {
      setError(null)
      const token = await getToken()
      if (!token) {
        setError('Not signed in')
        return
      }
      const form = new FormData()
      form.append('file', file)
      setUploading(true)
      try {
        const res = await fetch(`${API_URL}/v1/uploads/storefront-image`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: form,
        })
        if (!res.ok) {
          const text = await res.text()
          throw new Error(text || `Upload failed (${res.status})`)
        }
        await queryClient.invalidateQueries({ queryKey: ['storefront-assets'] })
      } catch (err) {
        setError((err as Error).message)
      } finally {
        setUploading(false)
      }
    },
    [getToken, queryClient],
  )

  const handleFile = (file?: File) => {
    if (!file) return
    void upload(file)
  }

  return (
    <div className="border-b border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3">
      <label
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          handleFile(e.dataTransfer.files?.[0])
        }}
        className="flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-[var(--color-border)] bg-white px-4 py-2 text-xs text-[var(--color-muted)] transition hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif,image/svg+xml"
          className="hidden"
          onChange={(e) => handleFile(e.target.files?.[0] ?? undefined)}
        />
        {uploading ? (
          <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-[var(--color-muted)] border-t-transparent" />
        ) : (
          <UploadIcon />
        )}
        <span>{uploading ? 'Uploading…' : 'Drop a new image here or click to upload'}</span>
      </label>
      {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
    </div>
  )
}

function UploadIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  )
}
