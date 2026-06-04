import { useState, useRef, useEffect } from 'react'
import { useAuth } from '@clerk/react'
import ReactMarkdown from 'react-markdown'
import { ConfirmStrip } from './ConfirmStrip'
import { AssetPickerModal } from '#/components/storefront/AssetPickerModal'
import type { StorefrontAsset, StorefrontImagePayload } from '#/lib/api'
import type { Attachment, EngineAdapter } from '#/hooks/engine-adapter'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000'

interface Props {
  engine: EngineAdapter
  placeholder?: string
}

/**
 * Bottom-docked, engine-agnostic command bar. It renders an injected
 * EngineAdapter's state (status line, reply bubble, tucked thread, confirm
 * strip) and forwards user intent. The agentic engine (menu/storefront) and the
 * one-shot engine (promos/loyalty/newsletters) both implement EngineAdapter.
 *
 * Attach/gallery/paste are offered only when engine.capabilities.attachments is
 * true. The thread expand affordance is offered only when engine.expandable.
 */
export function CommandBar({ engine, placeholder }: Props) {
  const { getToken } = useAuth()
  const attachmentsEnabled = engine.capabilities.attachments
  const working = engine.status === 'working'
  const pendingCount = engine.pendingChanges.length

  const [input, setInput] = useState('')
  const [expanded, setExpanded] = useState(false)
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [attachError, setAttachError] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const threadRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const hasThread = engine.expandable && (engine.threadMessages.length > 0 || engine.replyText != null)

  useEffect(() => {
    if (expanded && threadRef.current) threadRef.current.scrollTop = threadRef.current.scrollHeight
  }, [engine.threadMessages, engine.replyText, expanded])

  const handleSend = () => {
    const text = input.trim()
    if ((!text && attachments.length === 0) || working) return
    setInput('')
    setAttachments([])
    setAttachError(null)
    if (engine.expandable) setExpanded(true)
    engine.submit(text, attachments)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  const handleAttachFile = async (file: File) => {
    setAttachError(null)
    const token = await getToken()
    if (!token) {
      setAttachError('Not signed in')
      return
    }
    const form = new FormData()
    form.append('file', file)
    setUploading(true)
    try {
      const res = await fetch(`${API_URL}/v1/uploads/menu-source`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      })
      if (!res.ok) {
        const t = await res.text()
        throw new Error(t || `Upload failed (${res.status})`)
      }
      const json = (await res.json()) as { url: string; kind: 'pdf' | 'image' }
      setAttachments((prev) => [...prev, { url: json.url, kind: json.kind, filename: file.name }])
    } catch (err) {
      setAttachError((err as Error).message)
    } finally {
      setUploading(false)
    }
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) void handleAttachFile(file)
    e.target.value = ''
  }

  const removeAttachment = (idx: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== idx))
  }

  const handlePickFromLibrary = (asset: StorefrontAsset) => {
    if (asset.kind !== 'IMAGE') return
    const payload = asset.payload as StorefrontImagePayload
    setAttachments((prev) => [
      ...prev,
      { url: payload.url, kind: 'image', filename: asset.contextHint ?? 'library image' },
    ])
    setAttachError(null)
  }

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (!attachmentsEnabled) return
    const items = e.clipboardData.items
    let foundImage = false
    for (let i = 0; i < items.length; i++) {
      const item = items[i]
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const file = item.getAsFile()
        if (file) {
          foundImage = true
          void handleAttachFile(file)
        }
      }
    }
    if (foundImage) e.preventDefault()
  }

  return (
    <>
      {/* Offset by the dashboard sidebar (w-56) so the bar centers within the
          page content area, not the full viewport. */}
      <div className="pointer-events-none fixed bottom-0 left-56 right-0 z-30 flex justify-center px-4 pb-4">
        <div className="pointer-events-auto w-full max-w-3xl">
          {/* Tucked thread (expanded) */}
          {expanded && hasThread && (
            <div
              ref={threadRef}
              className="mb-2 max-h-[50vh] overflow-y-auto rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3 shadow-2xl ring-1 ring-black/5"
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[10px] uppercase tracking-wide text-[var(--color-muted)]">Conversation</span>
                <button type="button" onClick={() => setExpanded(false)} className="text-xs text-[var(--color-muted)] hover:text-[var(--color-primary)]">
                  Collapse ▾
                </button>
              </div>
              <div className="space-y-2">
                {engine.threadMessages.map((m, i) => (
                  <Bubble key={i} role={m.role} content={m.content} />
                ))}
                {engine.replyText != null && <Bubble role="assistant" content={engine.replyText} />}
              </div>
            </div>
          )}

          {/* Confirm strip */}
          {pendingCount > 0 && (
            <div className="mb-2">
              <ConfirmStrip
                count={pendingCount}
                busy={engine.busy}
                label={engine.commitLabel}
                summary={engine.commitSummary}
                detail={engine.commitDetail}
                onConfirm={engine.confirm}
                onDiscard={engine.discard}
              />
            </div>
          )}

          {engine.error && (
            <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-600 shadow">{engine.error}</div>
          )}

          {attachError && (
            <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-600 shadow">{attachError}</div>
          )}

          {/* Attachment chips */}
          {attachments.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5 px-1">
              {attachments.map((a, i) => (
                <span
                  key={i}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--color-border)] bg-white px-2 py-0.5 text-xs text-[var(--color-primary)] shadow-sm"
                >
                  <span className="font-mono text-[10px] uppercase text-[var(--color-muted)]">{a.kind}</span>
                  <span className="max-w-[160px] truncate">{a.filename}</span>
                  <button
                    type="button"
                    onClick={() => removeAttachment(i)}
                    className="text-[var(--color-muted)] hover:text-red-600"
                    aria-label={`Remove ${a.filename}`}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}

          {/* The bar */}
          <div className="flex items-center gap-2 rounded-full border border-[var(--color-primary)] bg-white px-2 py-1.5 shadow-lg">
            {attachmentsEnabled && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  className="hidden"
                  onChange={handleFileChange}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={working || uploading}
                  title="Attach a PDF or photo of your menu"
                  aria-label="Attach file"
                  className="shrink-0 rounded-full p-1.5 text-[var(--color-muted)] transition hover:bg-[var(--color-surface)] hover:text-[var(--color-primary)] disabled:opacity-50"
                >
                  {uploading ? (
                    <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-[var(--color-muted)] border-t-transparent" />
                  ) : (
                    <PaperclipIcon />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  disabled={working || uploading}
                  title="Pick an image from your library"
                  aria-label="Pick from library"
                  className="shrink-0 rounded-full p-1.5 text-[var(--color-muted)] transition hover:bg-[var(--color-surface)] hover:text-[var(--color-primary)] disabled:opacity-50"
                >
                  <GalleryIcon />
                </button>
              </>
            )}
            <textarea
              ref={inputRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              disabled={working}
              placeholder={working ? 'Working…' : (placeholder ?? 'Type a command…')}
              className="flex-1 resize-none bg-transparent px-3 py-1.5 text-sm focus:outline-none disabled:opacity-60"
            />
            {hasThread && (
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                aria-label={expanded ? 'Collapse conversation' : 'Expand conversation'}
                className="shrink-0 rounded-full bg-[var(--color-surface)] px-2.5 py-1 text-sm font-semibold leading-none text-[var(--color-primary)] transition hover:bg-[var(--color-border)]"
              >
                {expanded ? '▾' : '▴'}
              </button>
            )}
            <button
              type="button"
              onClick={handleSend}
              disabled={working || (!input.trim() && attachments.length === 0)}
              className="shrink-0 rounded-full bg-[var(--color-primary)] px-4 py-1.5 text-sm font-medium text-white transition hover:bg-gray-800 disabled:opacity-50"
            >
              {working ? '…' : 'Send'}
            </button>
          </div>
        </div>
      </div>

      {pickerOpen && (
        <AssetPickerModal
          kind="IMAGE"
          onClose={() => setPickerOpen(false)}
          onSelect={handlePickFromLibrary}
        />
      )}
    </>
  )
}

function PaperclipIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21.44 11.05l-9.19 9.19a6 6 0 01-8.49-8.49l9.19-9.19a4 4 0 015.66 5.66l-9.2 9.19a2 2 0 01-2.83-2.83l8.49-8.48" />
    </svg>
  )
}

function GalleryIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <circle cx="9" cy="9" r="1.5" />
      <path d="M21 15l-5-5L5 21" />
    </svg>
  )
}

function Bubble({ role, content }: { role: 'user' | 'assistant'; content: string }) {
  if (role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-lg bg-[var(--color-primary)] px-3 py-2 text-sm text-white">{content}</div>
      </div>
    )
  }
  return (
    <div className="flex justify-start">
      <div className="max-w-[85%] rounded-lg bg-white px-3 py-2 text-sm text-[var(--color-primary)] shadow-sm">
        <ReactMarkdown>{content}</ReactMarkdown>
      </div>
    </div>
  )
}
