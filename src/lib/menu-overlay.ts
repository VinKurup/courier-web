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

export interface PendingCategory {
  opId: string
  tempId?: string
  name: string
  summary: string
  pendingCreates: PendingCreate[]
}

export interface OtherPending {
  opId: string
  summary: string
}

export interface MenuOverlay {
  categories: OverlayCategory[]
  /** Staged-new categories (createCategory ops), with item-creates that target them. */
  pendingCategories: PendingCategory[]
  /** item-creates with no category, or a category not in the live menu / pending set. */
  uncategorizedPending: PendingCreate[]
  /** itemId → pending edit, for badging existing rows. */
  edits: Record<string, PendingEdit>
  /** All other staged ops (modifiers, category update/delete, assignments) as summaries. */
  otherPending: OtherPending[]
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
  const overlayCategories: OverlayCategory[] = categories.map((category) => ({ category, pendingCreates: [] }))
  const byId = new Map(overlayCategories.map((oc) => [oc.category.id, oc]))
  const pendingCategories: PendingCategory[] = []
  const byTempId = new Map<string, PendingCategory>()
  const uncategorizedPending: PendingCreate[] = []
  const edits: Record<string, PendingEdit> = {}
  const otherPending: OtherPending[] = []

  const ops = changeSet?.ops ?? []

  // Pass 1: pending categories, so item-creates can target them by tempId.
  for (const op of ops) {
    if (op.type === 'createCategory') {
      const pc: PendingCategory = {
        opId: op.opId,
        tempId: op.tempId,
        name: typeof op.args.name === 'string' ? op.args.name : '(unnamed)',
        summary: op.summary,
        pendingCreates: [],
      }
      pendingCategories.push(pc)
      if (op.tempId) byTempId.set(op.tempId, pc)
    }
  }

  // Pass 2: everything else.
  for (const op of ops) {
    if (op.type === 'createCategory') continue
    if (op.type === 'createItem') {
      const pending = toPendingCreate(op.opId, op.args, op.summary)
      const rawIds = op.args.category_ids
      const categoryIds = Array.isArray(rawIds) ? rawIds.filter((id): id is string => typeof id === 'string') : []
      let placed = false
      for (const id of categoryIds) {
        const real = byId.get(id)
        if (real) {
          real.pendingCreates.push(pending)
          placed = true
          continue
        }
        const pc = byTempId.get(id)
        if (pc) {
          pc.pendingCreates.push(pending)
          placed = true
        }
      }
      if (!placed) uncategorizedPending.push(pending)
    } else if (op.type === 'updateItem') {
      const itemId = typeof op.args.item_id === 'string' ? op.args.item_id : null
      if (itemId) edits[itemId] = { kind: 'update', opId: op.opId, summary: op.summary }
    } else {
      otherPending.push({ opId: op.opId, summary: op.summary })
    }
  }

  return { categories: overlayCategories, pendingCategories, uncategorizedPending, edits, otherPending, pendingCount: ops.length }
}
