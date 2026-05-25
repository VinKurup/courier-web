import { useEffect, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@clerk/react'
import {
  updateStorefront,
  type StorefrontAsset,
  type StorefrontAssetKind,
  type StorefrontImagePayload,
  type StorefrontTextPayload,
  type StorefrontSection,
} from '#/lib/api'
import { AssetPickerModal } from './AssetPickerModal'

type SectionType = StorefrontSection['type']

const ADDABLE_TYPES: SectionType[] = [
  'hero',
  'full_bleed_banner',
  'about',
  'gallery',
  'columns',
  'cta',
  'menu',
  'hours',
  'footer',
]

const TYPE_LABELS: Record<SectionType, string> = {
  hero: 'Hero',
  full_bleed_banner: 'Banner',
  about: 'About',
  featured: 'Featured items',
  gallery: 'Gallery',
  columns: 'Columns',
  cta: 'Call to action',
  menu: 'Menu',
  hours: 'Hours',
  footer: 'Footer',
}

const BANNER_EDGE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'none', label: 'None (straight edges)' },
  { value: 'rounded', label: 'Rounded corners (uses theme)' },
  { value: 'curve-top', label: 'Curved top' },
  { value: 'curve-bottom', label: 'Curved bottom' },
  { value: 'curve-both', label: 'Curved top & bottom' },
]

function newId(type: string) {
  return `${type}-${Math.random().toString(36).slice(2, 10)}`
}

export function SectionComposer({ initialSections }: { initialSections: StorefrontSection[] }) {
  const { getToken } = useAuth()
  const queryClient = useQueryClient()
  const [sections, setSections] = useState<StorefrontSection[]>(initialSections)
  const [picker, setPicker] = useState<{
    kind: StorefrontAssetKind
    onSelect: (asset: StorefrontAsset) => void
  } | null>(null)

  const saveMutation = useMutation({
    mutationFn: async (next: StorefrontSection[]) => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return updateStorefront({ sections: next }, token)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['storefront'] }),
  })

  const initialJson = JSON.stringify(initialSections)
  const localJson = JSON.stringify(sections)
  const dirty = localJson !== initialJson

  // Track the version of initialSections that local state was last synced to.
  // When initialSections changes (agent edits), we either silently sync (if not
  // dirty) or surface a conflict (if dirty — the user has unsaved local edits).
  const syncedFromRef = useRef(initialJson)
  const [conflicted, setConflicted] = useState(false)

  useEffect(() => {
    if (initialJson === syncedFromRef.current) return // no server-side change since last sync
    if (!dirty) {
      // Composer is clean — just adopt the agent's update silently.
      setSections(initialSections)
      syncedFromRef.current = initialJson
      setConflicted(false)
    } else {
      // Composer has unsaved edits AND server state changed — conflict.
      setConflicted(true)
    }
  }, [initialJson, initialSections, dirty])

  const reloadFromServer = () => {
    setSections(initialSections)
    syncedFromRef.current = initialJson
    setConflicted(false)
  }

  const handleSave = (force = false) => {
    saveMutation.mutate(sections, {
      onSuccess: () => {
        syncedFromRef.current = JSON.stringify(sections)
        setConflicted(false)
      },
    })
    if (force) setConflicted(false)
  }

  const addSection = (type: SectionType) => {
    setSections((s) => [...s, { id: newId(type), type, props: {} }])
  }

  const updateProps = (id: string, patch: Record<string, unknown>) => {
    setSections((s) =>
      s.map((sec) => (sec.id === id ? { ...sec, props: { ...sec.props, ...patch } } : sec)),
    )
  }

  const removeSection = (id: string) => {
    setSections((s) => s.filter((sec) => sec.id !== id))
  }

  const moveSection = (id: string, dir: -1 | 1) => {
    setSections((s) => {
      const idx = s.findIndex((sec) => sec.id === id)
      if (idx < 0) return s
      const target = idx + dir
      if (target < 0 || target >= s.length) return s
      const next = [...s]
      ;[next[idx], next[target]] = [next[target], next[idx]]
      return next
    })
  }

  const openPicker = (kind: StorefrontAssetKind, onSelect: (asset: StorefrontAsset) => void) => {
    setPicker({ kind, onSelect })
  }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-semibold text-[var(--color-primary)]">Sections</h3>
        <div className="flex items-center gap-2">
          {dirty && !conflicted && (
            <span className="text-xs italic text-amber-600">Unsaved changes</span>
          )}
          {!conflicted && (
            <button
              type="button"
              onClick={() => handleSave()}
              disabled={!dirty || saveMutation.isPending}
              className="rounded bg-[var(--color-primary)] px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-gray-800 disabled:opacity-50"
            >
              {saveMutation.isPending ? 'Saving…' : 'Save'}
            </button>
          )}
        </div>
      </div>

      {conflicted && (
        <div className="mb-3 rounded border border-amber-300 bg-amber-50 p-3">
          <p className="text-sm font-medium text-amber-900">
            The agent updated the storefront while you were editing.
          </p>
          <p className="mt-1 text-xs text-amber-800">
            Saving now would overwrite the agent's changes. Reload to see them (your unsaved edits will be lost) — or save anyway to keep what you have.
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={reloadFromServer}
              className="rounded border border-amber-400 bg-white px-3 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100"
            >
              Reload (discard my edits)
            </button>
            <button
              type="button"
              onClick={() => handleSave(true)}
              disabled={saveMutation.isPending}
              className="rounded bg-amber-600 px-3 py-1 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              {saveMutation.isPending ? 'Saving…' : 'Save anyway'}
            </button>
          </div>
        </div>
      )}

      {sections.length === 0 && (
        <p className="mb-3 rounded border border-dashed border-[var(--color-border)] p-4 text-sm text-[var(--color-muted)]">
          No sections yet. Add one below.
        </p>
      )}

      <div className="space-y-3">
        {sections.map((sec, idx) => (
          <SectionEditor
            key={sec.id}
            section={sec}
            isFirst={idx === 0}
            isLast={idx === sections.length - 1}
            onUpdateProps={(p) => updateProps(sec.id, p)}
            onRemove={() => removeSection(sec.id)}
            onMoveUp={() => moveSection(sec.id, -1)}
            onMoveDown={() => moveSection(sec.id, 1)}
            onOpenPicker={openPicker}
          />
        ))}
      </div>

      <AddSection onAdd={addSection} />

      {picker && (
        <AssetPickerModal kind={picker.kind} onClose={() => setPicker(null)} onSelect={picker.onSelect} />
      )}
    </div>
  )
}

interface SectionEditorProps {
  section: StorefrontSection
  isFirst: boolean
  isLast: boolean
  onUpdateProps: (patch: Record<string, unknown>) => void
  onRemove: () => void
  onMoveUp: () => void
  onMoveDown: () => void
  onOpenPicker: (kind: StorefrontAssetKind, onSelect: (asset: StorefrontAsset) => void) => void
}

function SectionEditor({
  section,
  isFirst,
  isLast,
  onUpdateProps,
  onRemove,
  onMoveUp,
  onMoveDown,
  onOpenPicker,
}: SectionEditorProps) {
  return (
    <div className="rounded border border-[var(--color-border)] bg-white">
      <div className="flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2">
        <span className="text-sm font-semibold text-[var(--color-primary)]">
          {TYPE_LABELS[section.type] ?? section.type}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onMoveUp}
            disabled={isFirst}
            className="rounded px-2 py-1 text-xs text-[var(--color-muted)] hover:bg-white hover:text-[var(--color-primary)] disabled:opacity-30"
            title="Move up"
          >
            ↑
          </button>
          <button
            type="button"
            onClick={onMoveDown}
            disabled={isLast}
            className="rounded px-2 py-1 text-xs text-[var(--color-muted)] hover:bg-white hover:text-[var(--color-primary)] disabled:opacity-30"
            title="Move down"
          >
            ↓
          </button>
          <button
            type="button"
            onClick={onRemove}
            className="rounded px-2 py-1 text-xs text-red-600 hover:bg-white"
            title="Remove"
          >
            Remove
          </button>
        </div>
      </div>
      <div className="p-3">
        <PropsForm section={section} onUpdateProps={onUpdateProps} onOpenPicker={onOpenPicker} />
      </div>
    </div>
  )
}

function PropsForm({
  section,
  onUpdateProps,
  onOpenPicker,
}: {
  section: StorefrontSection
  onUpdateProps: (patch: Record<string, unknown>) => void
  onOpenPicker: SectionEditorProps['onOpenPicker']
}) {
  const props = section.props as Record<string, unknown>

  switch (section.type) {
    case 'hero':
      return (
        <div className="space-y-2">
          <TextRow
            label="Headline"
            value={(props.headline as string) ?? ''}
            onChange={(v) => onUpdateProps({ headline: v })}
            onPick={() =>
              onOpenPicker('TEXT', (a) =>
                onUpdateProps({ headline: (a.payload as StorefrontTextPayload).content }),
              )
            }
          />
          <TextRow
            label="Subtitle"
            value={(props.subtitle as string) ?? ''}
            onChange={(v) => onUpdateProps({ subtitle: v })}
            onPick={() =>
              onOpenPicker('TEXT', (a) =>
                onUpdateProps({ subtitle: (a.payload as StorefrontTextPayload).content }),
              )
            }
          />
          <ImageRow
            label="Background image"
            value={(props.backgroundImage as string) ?? ''}
            onChange={(v) => onUpdateProps({ backgroundImage: v })}
            onPick={() =>
              onOpenPicker('IMAGE', (a) =>
                onUpdateProps({ backgroundImage: (a.payload as StorefrontImagePayload).url }),
              )
            }
          />
        </div>
      )
    case 'about':
      return (
        <div className="space-y-2">
          <TextRow
            label="Heading"
            value={(props.heading as string) ?? ''}
            onChange={(v) => onUpdateProps({ heading: v })}
            onPick={() =>
              onOpenPicker('TEXT', (a) =>
                onUpdateProps({ heading: (a.payload as StorefrontTextPayload).content }),
              )
            }
          />
          <TextAreaRow
            label="Body"
            value={(props.text as string) ?? ''}
            onChange={(v) => onUpdateProps({ text: v })}
            onPick={() =>
              onOpenPicker('TEXT', (a) =>
                onUpdateProps({ text: (a.payload as StorefrontTextPayload).content }),
              )
            }
          />
          <ImageRow
            label="Image (optional)"
            value={(props.image as string) ?? ''}
            onChange={(v) => onUpdateProps({ image: v })}
            onPick={() =>
              onOpenPicker('IMAGE', (a) =>
                onUpdateProps({ image: (a.payload as StorefrontImagePayload).url }),
              )
            }
          />
        </div>
      )
    case 'gallery':
      return (
        <GalleryEditor
          images={((props.images as Array<{ url: string; alt?: string }>) ?? [])}
          onChange={(imgs) => onUpdateProps({ images: imgs })}
          onOpenPicker={onOpenPicker}
        />
      )
    case 'cta':
      return (
        <div className="space-y-2">
          <TextRow
            label="Heading"
            value={(props.heading as string) ?? ''}
            onChange={(v) => onUpdateProps({ heading: v })}
            onPick={() =>
              onOpenPicker('TEXT', (a) =>
                onUpdateProps({ heading: (a.payload as StorefrontTextPayload).content }),
              )
            }
          />
          <TextRow
            label="Body"
            value={(props.text as string) ?? ''}
            onChange={(v) => onUpdateProps({ text: v })}
            onPick={() =>
              onOpenPicker('TEXT', (a) =>
                onUpdateProps({ text: (a.payload as StorefrontTextPayload).content }),
              )
            }
          />
          <TextRow
            label="Button text"
            value={(props.buttonText as string) ?? ''}
            onChange={(v) => onUpdateProps({ buttonText: v })}
          />
        </div>
      )
    case 'hours':
      return (
        <TextRow
          label="Heading"
          value={(props.heading as string) ?? 'Hours & Location'}
          onChange={(v) => onUpdateProps({ heading: v })}
        />
      )
    case 'footer':
      return (
        <TextRow
          label="Footer text"
          value={(props.text as string) ?? ''}
          onChange={(v) => onUpdateProps({ text: v })}
        />
      )
    case 'menu':
      return (
        <p className="text-sm text-[var(--color-muted)]">
          Renders the restaurant's menu. No props to edit.
        </p>
      )
    case 'featured':
      return (
        <p className="text-sm text-[var(--color-muted)]">
          Featured items use IDs from the menu. Use the agent chat to set this up — it has access to your menu items.
        </p>
      )
    case 'full_bleed_banner':
      return (
        <div className="space-y-2">
          <ImageRow
            label="Image"
            value={(props.image as string) ?? ''}
            onChange={(v) => onUpdateProps({ image: v })}
            onPick={() =>
              onOpenPicker('IMAGE', (a) =>
                onUpdateProps({ image: (a.payload as StorefrontImagePayload).url }),
              )
            }
          />
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--color-muted)]">Edge style</label>
            <select
              value={(props.edgeStyle as string) ?? 'none'}
              onChange={(e) => onUpdateProps({ edgeStyle: e.target.value })}
              className="w-full rounded border border-[var(--color-border)] bg-white px-2 py-1.5 text-sm"
            >
              {BANNER_EDGE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      )
    case 'columns':
      return (
        <ColumnsEditor
          heading={(props.heading as string) ?? ''}
          subtitle={(props.subtitle as string) ?? ''}
          align={((props.align as 'left' | 'center') ?? 'center')}
          items={((props.items as Array<{ heading?: string; body?: string }>) ?? [])}
          onUpdateProps={onUpdateProps}
        />
      )
    default:
      return null
  }
}

function TextRow({
  label,
  value,
  onChange,
  onPick,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  onPick?: () => void
}) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-[var(--color-muted)]">{label}</label>
      <div className="flex gap-2">
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="flex-1 rounded border border-[var(--color-border)] bg-white px-2 py-1.5 text-sm"
        />
        {onPick && (
          <button
            type="button"
            onClick={onPick}
            className="rounded border border-[var(--color-border)] px-2 py-1.5 text-xs font-medium text-[var(--color-primary)] hover:bg-[var(--color-surface)]"
          >
            Pick from library
          </button>
        )}
      </div>
    </div>
  )
}

function TextAreaRow({
  label,
  value,
  onChange,
  onPick,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  onPick?: () => void
}) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-[var(--color-muted)]">{label}</label>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={3}
        className="w-full rounded border border-[var(--color-border)] bg-white px-2 py-1.5 text-sm"
      />
      {onPick && (
        <button
          type="button"
          onClick={onPick}
          className="mt-1 rounded border border-[var(--color-border)] px-2 py-1 text-xs font-medium text-[var(--color-primary)] hover:bg-[var(--color-surface)]"
        >
          Pick from library
        </button>
      )}
    </div>
  )
}

function ImageRow({
  label,
  value,
  onChange,
  onPick,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  onPick: () => void
}) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-[var(--color-muted)]">{label}</label>
      <div className="flex items-center gap-2">
        {value ? (
          <img src={value} alt="" className="h-12 w-12 rounded border border-[var(--color-border)] object-cover" />
        ) : (
          <div className="h-12 w-12 rounded border border-dashed border-[var(--color-border)]" />
        )}
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Paste URL or pick from library"
          className="flex-1 rounded border border-[var(--color-border)] bg-white px-2 py-1.5 text-xs"
        />
        <button
          type="button"
          onClick={onPick}
          className="rounded border border-[var(--color-border)] px-2 py-1.5 text-xs font-medium text-[var(--color-primary)] hover:bg-[var(--color-surface)]"
        >
          Pick
        </button>
        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            className="rounded px-2 py-1.5 text-xs text-red-600 hover:bg-[var(--color-surface)]"
          >
            Clear
          </button>
        )}
      </div>
    </div>
  )
}

function GalleryEditor({
  images,
  onChange,
  onOpenPicker,
}: {
  images: Array<{ url: string; alt?: string }>
  onChange: (imgs: Array<{ url: string; alt?: string }>) => void
  onOpenPicker: SectionEditorProps['onOpenPicker']
}) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-[var(--color-muted)]">Images</label>
      <div className="mb-2 grid grid-cols-4 gap-2">
        {images.map((img, idx) => (
          <div key={idx} className="group relative">
            <img src={img.url} alt={img.alt ?? ''} className="aspect-square w-full rounded border border-[var(--color-border)] object-cover" />
            <button
              type="button"
              onClick={() => onChange(images.filter((_, i) => i !== idx))}
              className="absolute right-1 top-1 rounded bg-white/90 px-1.5 text-xs text-red-600 opacity-0 transition group-hover:opacity-100"
              title="Remove"
            >
              ×
            </button>
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={() =>
          onOpenPicker('IMAGE', (a) => {
            const p = a.payload as StorefrontImagePayload
            onChange([...images, { url: p.url, alt: p.alt }])
          })
        }
        className="rounded border border-[var(--color-border)] px-2 py-1 text-xs font-medium text-[var(--color-primary)] hover:bg-[var(--color-surface)]"
      >
        Add image from library
      </button>
    </div>
  )
}

function ColumnsEditor({
  heading,
  subtitle,
  align,
  items,
  onUpdateProps,
}: {
  heading: string
  subtitle: string
  align: 'left' | 'center'
  items: Array<{ heading?: string; body?: string }>
  onUpdateProps: (patch: Record<string, unknown>) => void
}) {
  const updateItem = (idx: number, patch: { heading?: string; body?: string }) => {
    const next = items.map((it, i) => (i === idx ? { ...it, ...patch } : it))
    onUpdateProps({ items: next })
  }
  const addItem = () => onUpdateProps({ items: [...items, { heading: '', body: '' }] })
  const removeItem = (idx: number) => onUpdateProps({ items: items.filter((_, i) => i !== idx) })
  // columnCount is derived from items.length on the renderer when not set explicitly;
  // leaving it implicit here keeps the form simple. 2-4 items renders 2-4 columns.

  return (
    <div className="space-y-3">
      <TextRow
        label="Section heading (optional)"
        value={heading}
        onChange={(v) => onUpdateProps({ heading: v })}
      />
      <TextRow
        label="Subtitle (optional)"
        value={subtitle}
        onChange={(v) => onUpdateProps({ subtitle: v })}
      />
      <div>
        <label className="mb-1 block text-xs font-medium text-[var(--color-muted)]">Text alignment</label>
        <select
          value={align}
          onChange={(e) => onUpdateProps({ align: e.target.value })}
          className="w-full rounded border border-[var(--color-border)] bg-white px-2 py-1.5 text-sm"
        >
          <option value="center">Centered</option>
          <option value="left">Left-aligned</option>
        </select>
      </div>

      <div>
        <label className="mb-1 block text-xs font-medium text-[var(--color-muted)]">
          Columns ({items.length} of 4 max — collapses to a single column on mobile)
        </label>
        <div className="space-y-2">
          {items.map((item, idx) => (
            <div key={idx} className="rounded border border-[var(--color-border)] bg-[var(--color-surface)] p-2">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--color-muted)]">Column {idx + 1}</span>
                <button
                  type="button"
                  onClick={() => removeItem(idx)}
                  className="rounded px-2 py-0.5 text-xs text-red-600 hover:bg-white"
                >
                  Remove
                </button>
              </div>
              <div className="space-y-2">
                <input
                  type="text"
                  placeholder="Column heading (e.g. Location)"
                  value={item.heading ?? ''}
                  onChange={(e) => updateItem(idx, { heading: e.target.value })}
                  className="w-full rounded border border-[var(--color-border)] bg-white px-2 py-1.5 text-sm"
                />
                <textarea
                  placeholder="Column body — use blank lines for paragraph breaks"
                  value={item.body ?? ''}
                  onChange={(e) => updateItem(idx, { body: e.target.value })}
                  rows={3}
                  className="w-full rounded border border-[var(--color-border)] bg-white px-2 py-1.5 text-sm"
                />
              </div>
            </div>
          ))}
        </div>
        {items.length < 4 && (
          <button
            type="button"
            onClick={addItem}
            className="mt-2 rounded border border-[var(--color-border)] px-2 py-1 text-xs font-medium text-[var(--color-primary)] hover:bg-[var(--color-surface)]"
          >
            + Add column
          </button>
        )}
      </div>
    </div>
  )
}

function AddSection({ onAdd }: { onAdd: (type: SectionType) => void }) {
  return (
    <div className="mt-4 rounded border border-dashed border-[var(--color-border)] p-3">
      <p className="mb-2 text-sm font-medium text-[var(--color-muted)]">Add section</p>
      <div className="flex flex-wrap gap-2">
        {ADDABLE_TYPES.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => onAdd(t)}
            className="rounded border border-[var(--color-border)] bg-white px-3 py-1.5 text-xs font-medium text-[var(--color-primary)] hover:bg-[var(--color-surface)]"
          >
            + {TYPE_LABELS[t]}
          </button>
        ))}
      </div>
    </div>
  )
}

