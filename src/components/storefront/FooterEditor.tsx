import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@clerk/react'
import {
  updateStorefront,
  type StorefrontFooter,
  type StorefrontSocialLink,
  type StorefrontTextPayload,
} from '#/lib/api'
import { AssetPickerModal } from './AssetPickerModal'

const EMPTY_FOOTER: StorefrontFooter = { socialLinks: [], showPoweredBy: true }

/**
 * Operator UI for the page footer (top-level Storefront.footer, not a section).
 * Pull text from the TEXT asset library or write freeform.
 */
export function FooterEditor({ initialFooter }: { initialFooter: StorefrontFooter | undefined }) {
  const { getToken } = useAuth()
  const queryClient = useQueryClient()
  const [footer, setFooter] = useState<StorefrontFooter>(initialFooter ?? EMPTY_FOOTER)
  const [pickerOpen, setPickerOpen] = useState(false)

  useEffect(() => {
    setFooter(initialFooter ?? EMPTY_FOOTER)
  }, [initialFooter])

  const initialJson = JSON.stringify(initialFooter ?? EMPTY_FOOTER)
  const dirty = JSON.stringify(footer) !== initialJson

  const saveMutation = useMutation({
    mutationFn: async (next: StorefrontFooter) => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return updateStorefront({ footer: next }, token)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['storefront'] }),
  })

  const updateSocial = (idx: number, patch: Partial<StorefrontSocialLink>) => {
    setFooter((f) => ({
      ...f,
      socialLinks: (f.socialLinks ?? []).map((s, i) => (i === idx ? { ...s, ...patch } : s)),
    }))
  }

  const addSocial = () => {
    setFooter((f) => ({
      ...f,
      socialLinks: [...(f.socialLinks ?? []), { platform: 'instagram', url: '' }],
    }))
  }

  const removeSocial = (idx: number) => {
    setFooter((f) => ({
      ...f,
      socialLinks: (f.socialLinks ?? []).filter((_, i) => i !== idx),
    }))
  }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-semibold text-[var(--color-primary)]">Footer</h3>
        <div className="flex items-center gap-2">
          {dirty && <span className="text-xs italic text-amber-600">Unsaved changes</span>}
          <button
            type="button"
            onClick={() => saveMutation.mutate(footer)}
            disabled={!dirty || saveMutation.isPending}
            className="rounded bg-[var(--color-primary)] px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-gray-800 disabled:opacity-50"
          >
            {saveMutation.isPending ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>

      <div className="space-y-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--color-muted)]">Text</label>
          <textarea
            value={footer.text ?? ''}
            onChange={(e) => setFooter({ ...footer, text: e.target.value })}
            rows={2}
            placeholder="© 2026 Joe's Burgers"
            className="w-full rounded border border-[var(--color-border)] bg-white px-2 py-1.5 text-sm"
          />
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="mt-1 rounded border border-[var(--color-border)] px-2 py-1 text-xs font-medium text-[var(--color-primary)] hover:bg-[var(--color-surface)]"
          >
            Pick from library
          </button>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--color-muted)]">Social links</label>
          {(footer.socialLinks ?? []).length === 0 && (
            <p className="rounded border border-dashed border-[var(--color-border)] p-2 text-xs text-[var(--color-muted)]">
              No social links yet.
            </p>
          )}
          <div className="space-y-2">
            {(footer.socialLinks ?? []).map((link, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <select
                  value={link.platform}
                  onChange={(e) => updateSocial(idx, { platform: e.target.value })}
                  className="w-32 rounded border border-[var(--color-border)] bg-white px-2 py-1.5 text-xs"
                >
                  <option value="instagram">Instagram</option>
                  <option value="facebook">Facebook</option>
                  <option value="tiktok">TikTok</option>
                  <option value="twitter">X / Twitter</option>
                  <option value="youtube">YouTube</option>
                  <option value="linkedin">LinkedIn</option>
                </select>
                <input
                  type="url"
                  value={link.url}
                  onChange={(e) => updateSocial(idx, { url: e.target.value })}
                  placeholder="https://"
                  className="flex-1 rounded border border-[var(--color-border)] bg-white px-2 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => removeSocial(idx)}
                  className="rounded px-1.5 py-1 text-xs text-red-600 hover:bg-[var(--color-surface)]"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={addSocial}
            className="mt-2 rounded border border-[var(--color-border)] px-2 py-1 text-xs font-medium text-[var(--color-primary)] hover:bg-[var(--color-surface)]"
          >
            + Add social link
          </button>
        </div>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={footer.showPoweredBy !== false}
            onChange={(e) => setFooter({ ...footer, showPoweredBy: e.target.checked })}
          />
          <span className="text-[var(--color-primary)]">Show "Powered by Courier" attribution</span>
        </label>
      </div>

      {pickerOpen && (
        <AssetPickerModal
          kind="TEXT"
          onClose={() => setPickerOpen(false)}
          onSelect={(asset) => {
            const p = asset.payload as StorefrontTextPayload
            setFooter({ ...footer, text: p.content })
          }}
        />
      )}
    </div>
  )
}
