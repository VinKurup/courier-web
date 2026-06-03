import type { MenuCategory, MenuChangeSet } from './api'

/** A staged new item, ready to render as a ghost row. */
export interface PendingCreate {
  kind: 'create'
  opId: string
  name: string
  priceInCents: number
  summary: string
}

/** A staged edit to an existing item, rendered as a badge on that row. */
export interface PendingEdit {
  kind: 'update'
  opId: string
  summary: string
}

export interface OverlayCategory {
  category: MenuCategory
  pendingCreates: PendingCreate[]
}

export interface MenuOverlay {
  categories: OverlayCategory[]
  /** create-ops with no category, or a category not in the live menu. */
  uncategorizedPending: PendingCreate[]
  /** itemId → pending edit, for badging existing rows. */
  edits: Record<string, PendingEdit>
  /** total staged ops (the number the confirm strip shows). */
  pendingCount: number
}

function toPendingCreate(opId: string, args: Record<string, unknown>, summary: string): PendingCreate {
  return {
    kind: 'create',
    opId,
    name: typeof args.name === 'string' ? args.name : '(unnamed)',
    priceInCents: Number(args.price_in_cents) || 0,
    summary,
  }
}

/**
 * Merge a staged change-set onto the live menu into a render model.
 * Pure: no fetching, no mutation of inputs.
 */
export function applyChangeSetOverlay(
  categories: MenuCategory[],
  changeSet: MenuChangeSet | null,
): MenuOverlay {
  const overlayCategories: OverlayCategory[] = categories.map((category) => ({
    category,
    pendingCreates: [],
  }))
  const byId = new Map(overlayCategories.map((oc) => [oc.category.id, oc]))
  const uncategorizedPending: PendingCreate[] = []
  const edits: Record<string, PendingEdit> = {}

  const ops = changeSet?.ops ?? []
  for (const op of ops) {
    if (op.type === 'createItem') {
      const pending = toPendingCreate(op.opId, op.args, op.summary)
      const rawIds = op.args.category_ids
      const categoryIds = Array.isArray(rawIds) ? rawIds.filter((id): id is string => typeof id === 'string') : []
      const targets = categoryIds.map((id) => byId.get(id)).filter((oc): oc is OverlayCategory => oc != null)
      if (targets.length === 0) {
        uncategorizedPending.push(pending)
      } else {
        // Same PendingCreate reference may appear in multiple categories — treat as read-only downstream.
        for (const oc of targets) oc.pendingCreates.push(pending)
      }
    } else if (op.type === 'updateItem') {
      const itemId = typeof op.args.item_id === 'string' ? op.args.item_id : null
      if (itemId) {
        edits[itemId] = { kind: 'update', opId: op.opId, summary: op.summary }
      }
    }
  }

  return {
    categories: overlayCategories,
    uncategorizedPending,
    edits,
    pendingCount: ops.length,
  }
}
