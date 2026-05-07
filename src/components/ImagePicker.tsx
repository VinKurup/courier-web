import { useCallback, useRef, useState } from 'react'
import { useAuth } from '@clerk/react'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000'

interface ImagePickerProps {
  /** Called with the canonical URL after a successful upload. */
  onUploaded?: (url: string) => void
}

/**
 * Drag-and-drop or click-to-upload image picker. Uploads to
 * `POST /v1/uploads/storefront-image` and shows the canonical URL once done so
 * the user can copy-paste it into the agent chat. Intentionally scoped: does
 * not browse a library or rename. Keep the interaction simple — the agent
 * does the design work.
 */
export function ImagePicker({ onUploaded }: ImagePickerProps) {
  const { getToken } = useAuth()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastUrl, setLastUrl] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const upload = useCallback(
    async (file: File) => {
      setError(null)
      setCopied(false)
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
        const json = (await res.json()) as { url: string }
        setLastUrl(json.url)
        onUploaded?.(json.url)
      } catch (err) {
        setError((err as Error).message)
      } finally {
        setUploading(false)
      }
    },
    [getToken, onUploaded],
  )

  const handleFile = (file?: File) => {
    if (!file) return
    void upload(file)
  }

  const handleCopy = async () => {
    if (!lastUrl) return
    await navigator.clipboard.writeText(lastUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div>
      <label
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          handleFile(e.dataTransfer.files?.[0])
        }}
        className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-[var(--color-border)] bg-[var(--color-surface)] px-6 py-8 text-center transition hover:border-[var(--color-primary)]"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif,image/svg+xml"
          className="hidden"
          onChange={(e) => handleFile(e.target.files?.[0] ?? undefined)}
        />
        <p className="text-sm font-semibold text-[var(--color-primary)]">
          {uploading ? 'Uploading…' : 'Drop an image here, or click to browse'}
        </p>
        <p className="mt-1 text-xs text-[var(--color-muted)]">JPEG, PNG, WebP, GIF, or SVG · max 5 MB</p>
      </label>

      {error && <p className="mt-2 text-xs text-red-500">{error}</p>}

      {lastUrl && (
        <div className="mt-3 rounded border border-[var(--color-border)] bg-white p-3">
          <p className="mb-1 text-xs font-semibold text-[var(--color-muted)]">Image URL</p>
          <div className="flex items-center gap-2">
            <code className="flex-1 truncate text-xs text-[var(--color-primary)]">{lastUrl}</code>
            <button
              type="button"
              onClick={handleCopy}
              className="rounded border border-[var(--color-border)] px-2 py-1 text-xs font-semibold text-[var(--color-primary)] hover:bg-[var(--color-surface)]"
            >
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <p className="mt-2 text-xs text-[var(--color-muted)]">
            Paste this URL into the agent chat to use it in a section.
          </p>
        </div>
      )}
    </div>
  )
}
