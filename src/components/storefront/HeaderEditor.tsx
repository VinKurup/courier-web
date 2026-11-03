import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@clerk/react'
import {
  updateStorefront,
  type StorefrontHeader,
  type StorefrontImagePayload,
  type StorefrontNavItem,
  type StorefrontSection,
} from '#/lib/api'
import { AssetPickerModal } from './AssetPickerModal'

const EMPTY_HEADER: StorefrontHeader = { navItems: [], sticky: true }

/**
 * Operator UI for the sticky-chrome header. Edits Storefront.header (top-level
 * field, NOT a section). Each nav item's anchor must reference a real section.id
 * so the in-page anchor works.
 */
export function HeaderEditor({
  initialHeader,
  sections,
}: {
  initialHeader: StorefrontHeader | undefined
  sections: StorefrontSection[]
}) {
  const { getToken } = useAuth()
  const queryClient = useQueryClient()
  const [header, setHeader] = useState<StorefrontHeader>(initialHeader ?? EMPTY_HEADER)
  const [pickerOpen, setPickerOpen] = useState(false)

  useEffect(() => {
    setHeader(initialHeader ?? EMPTY_HEADER)
  }, [initialHeader])

  const initialJson = JSON.stringify(initialHeader ?? EMPTY_HEADER)
  const dirty = JSON.stringify(header) !== initialJson

  const saveMutation = useMutation({
    mutationFn: async (next: StorefrontHeader) => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return updateStorefront({ header: next }, token)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['storefront'] }),
  })

  const updateNavItem = (idx: number, patch: Partial<StorefrontNavItem>) => {
    setHeader((h) => ({
      ...h,
      navItems: (h.navItems ?? []).map((n, i) => (i === idx ? { ...n, ...patch } : n)),
    }))
  }

  const addNavItem = () => {
    const firstSectionId = sections[0]?.id ?? ''
    setHeader((h) => ({
      ...h,
      navItems: [...(h.navItems ?? []), { label: 'New link', anchor: firstSectionId }],
    }))
  }

  const removeNavItem = (idx: number) => {
    setHeader((h) => ({
      ...h,
      navItems: (h.navItems ?? []).filter((_, i) => i !== idx),
    }))
  }

  const moveNavItem = (idx: number, dir: -1 | 1) => {
    setHeader((h) => {
      const items = [...(h.navItems ?? [])]
      const target = idx + dir
      if (target < 0 || target >= items.length) return h
      ;[items[idx], items[target]] = [items[target], items[idx]]
      return { ...h, navItems: items }
    })
  }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-semibold text-[var(--color-primary)]">Header (sticky chrome)</h3>
        <div className="flex items-center gap-2">
          {dirty && <span className="text-xs italic text-amber-600">Unsaved changes</span>}
          <button
            type="button"
            onClick={() => saveMutation.mutate(header)}
            disabled={!dirty || saveMutation.isPending}
            className="rounded bg-[var(--color-primary)] px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-gray-800 disabled:opacity-50"
          >
            {saveMutation.isPending ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>

      <div className="space-y-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--color-muted)]">Logo</label>
          <div className="flex items-center gap-2">
            {header.logoUrl ? (
              <img
                src={header.logoUrl}
                alt="Logo preview"
                className="h-12 w-12 rounded border border-[var(--color-border)] object-contain bg-white p-1"
              />
            ) : (
              <div className="h-12 w-12 rounded border border-dashed border-[var(--color-border)]" />
            )}
            <input
              type="text"
              value={header.logoUrl ?? ''}
              onChange={(e) => setHeader({ ...header, logoUrl: e.target.value || undefined })}
              placeholder="Paste URL or pick from library"
              className="flex-1 rounded border border-[var(--color-border)] bg-white px-2 py-1.5 text-xs"
            />
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="rounded border border-[var(--color-border)] px-2 py-1.5 text-xs font-medium text-[var(--color-primary)] hover:bg-[var(--color-surface)]"
            >
              Pick
            </button>
            {header.logoUrl && (
              <button
                type="button"
                onClick={() => setHeader({ ...header, logoUrl: undefined, logoAssetId: undefined })}
                className="rounded px-2 py-1.5 text-xs text-red-600 hover:bg-[var(--color-surface)]"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--color-muted)]">Nav items</label>
          {(header.navItems ?? []).length === 0 && (
            <p className="rounded border border-dashed border-[var(--color-border)] p-2 text-xs text-[var(--color-muted)]">
              No nav items. Add anchors to make sections jumpable from the header.
            </p>
          )}
          <div className="space-y-2">
            {(header.navItems ?? []).map((item, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  value={item.label}
                  onChange={(e) => updateNavItem(idx, { label: e.target.value })}
                  placeholder="Label"
                  className="w-32 rounded border border-[var(--color-border)] bg-white px-2 py-1.5 text-xs"
                />
                <select
                  value={item.anchor}
                  onChange={(e) => updateNavItem(idx, { anchor: e.target.value })}
                  className="flex-1 rounded border border-[var(--color-border)] bg-white px-2 py-1.5 text-xs"
                >
                  <option value="" disabled>
                    Section…
                  </option>
                  {sections.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.type} ({s.id})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => moveNavItem(idx, -1)}
                  disabled={idx === 0}
                  className="rounded px-1.5 py-1 text-xs text-[var(--color-muted)] hover:text-[var(--color-primary)] disabled:opacity-30"
                  title="Move up"
                >
                  ↑
                </button>
                <button
                  type="button"
                  onClick={() => moveNavItem(idx, 1)}
                  disabled={idx === (header.navItems?.length ?? 0) - 1}
                  className="rounded px-1.5 py-1 text-xs text-[var(--color-muted)] hover:text-[var(--color-primary)] disabled:opacity-30"
                  title="Move down"
                >
                  ↓
                </button>
                <button
                  type="button"
                  onClick={() => removeNavItem(idx)}
                  className="rounded px-1.5 py-1 text-xs text-red-600 hover:bg-[var(--color-surface)]"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={addNavItem}
            disabled={sections.length === 0}
            className="mt-2 rounded border border-[var(--color-border)] px-2 py-1 text-xs font-medium text-[var(--color-primary)] hover:bg-[var(--color-surface)] disabled:opacity-50"
          >
            + Add nav item
          </button>
        </div>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={header.sticky !== false}
            onChange={(e) => setHeader({ ...header, sticky: e.target.checked })}
          />
          <span className="text-[var(--color-primary)]">Stay pinned while scrolling</span>
        </label>

        <label className="flex items-center gap-2 text-sm">
          <span className="text-[var(--color-primary)]">Nav layout</span>
          <select
            value={header.layout ?? 'split'}
            onChange={(e) => setHeader({ ...header, layout: e.target.value as 'split' | 'spread' })}
            className="rounded border border-[var(--color-border)] px-2 py-1 text-sm"
          >
            <option value="split">Logo left, links right</option>
            <option value="spread">Links spread across the header</option>
          </select>
        </label>
      </div>

      {pickerOpen && (
        <AssetPickerModal
          kind="IMAGE"
          onClose={() => setPickerOpen(false)}
          onSelect={(asset) => {
            const p = asset.payload as StorefrontImagePayload
            setHeader({ ...header, logoUrl: p.url, logoAssetId: asset.id })
          }}
        />
      )}
    </div>
  )
}
