import type { StorefrontAsset, StorefrontAssetKind } from '#/lib/api'
import { AssetLibrary } from './AssetLibrary'

export function AssetPickerModal({
  kind,
  onClose,
  onSelect,
}: {
  kind: StorefrontAssetKind
  onClose: () => void
  onSelect: (asset: StorefrontAsset) => void
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="flex h-[80vh] w-[min(800px,90vw)] flex-col rounded-lg bg-white shadow-xl">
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
