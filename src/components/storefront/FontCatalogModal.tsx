import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { fetchFontCatalog } from '#/lib/api'
import type { FontCatalogItem, FontCategory } from '#/lib/api'

const CATEGORY_LABEL: Record<FontCategory, string> = {
  sans: 'Sans-serif',
  serif: 'Serif',
  display: 'Display',
  script: 'Script',
  mono: 'Monospace',
}

const CATEGORY_ORDER: FontCategory[] = ['sans', 'serif', 'display', 'script', 'mono']

/**
 * Pick a font from the platform palette — the families the storefront can
 * actually render. This is the honest source for the operator: anything chosen
 * here is guaranteed to show up for visitors (unlike a free-text font name from
 * an imported site, which may not be available).
 */
export function FontCatalogModal({
  current,
  onClose,
  onSelect,
}: {
  current?: string
  onClose: () => void
  onSelect: (family: string) => void
}) {
  const { data: fonts, isLoading } = useQuery({ queryKey: ['font-catalog'], queryFn: fetchFontCatalog })
  const [search, setSearch] = useState('')

  const grouped = useMemo(() => {
    const q = search.trim().toLowerCase()
    const filtered = (fonts ?? []).filter((f) => !q || f.family.toLowerCase().includes(q))
    const byCat = new Map<FontCategory, FontCatalogItem[]>()
    for (const f of filtered) {
      const list = byCat.get(f.category) ?? []
      list.push(f)
      byCat.set(f.category, list)
    }
    return CATEGORY_ORDER.filter((c) => byCat.has(c)).map((c) => ({ category: c, items: byCat.get(c)! }))
  }, [fonts, search])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="flex h-[80vh] w-[min(680px,90vw)] flex-col rounded-lg bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[var(--color-border)] px-4 py-3">
          <h3 className="font-semibold text-[var(--color-primary)]">Choose a font</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded px-2 py-1 text-sm text-[var(--color-muted)] hover:bg-[var(--color-surface)]"
          >
            Close
          </button>
        </div>
        <div className="border-b border-[var(--color-border)] px-4 py-3">
          <input
            type="text"
            autoFocus
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search fonts…"
            className="w-full rounded-md border border-[var(--color-border)] px-3 py-2 text-sm outline-none focus:border-[var(--color-primary)]"
          />
          <p className="mt-2 text-xs text-[var(--color-muted)]">
            Every font here is supported and will render for your visitors.
          </p>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-3">
          {isLoading && <p className="text-sm text-[var(--color-muted)]">Loading…</p>}
          {grouped.map(({ category, items }) => (
            <div key={category} className="mb-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)]">
                {CATEGORY_LABEL[category]}
              </p>
              <div className="grid grid-cols-2 gap-2">
                {items.map((f) => {
                  const selected = current?.toLowerCase() === f.family.toLowerCase()
                  return (
                    <button
                      key={f.family}
                      type="button"
                      onClick={() => {
                        onSelect(f.family)
                        onClose()
                      }}
                      className={`flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-left text-sm transition hover:border-[var(--color-primary)] ${
                        selected
                          ? 'border-[var(--color-primary)] bg-[var(--color-surface)]'
                          : 'border-[var(--color-border)]'
                      }`}
                    >
                      <span className="truncate text-[var(--color-primary)]">{f.family}</span>
                      {f.source === 'fontshare' && (
                        <span className="shrink-0 rounded bg-[var(--color-surface)] px-1.5 py-0.5 text-[10px] font-medium uppercase text-[var(--color-muted)]">
                          Fontshare
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
          {!isLoading && grouped.length === 0 && (
            <p className="text-sm text-[var(--color-muted)]">No fonts match “{search}”.</p>
          )}
        </div>
      </div>
    </div>
  )
}
