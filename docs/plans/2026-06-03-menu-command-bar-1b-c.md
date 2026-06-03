# Menu Command Bar 1b-C: Overlay + Render for Categories/Modifiers

> **For agentic workers:** superpowers:subagent-driven-development. Task 1 is TDD (unit-tested); Task 2 is build + browser-verified. Branch `command-bar-1b` in courier-web.

**Goal:** Surface the new staged ops (categories, modifiers, assigns, with temp-IDs) in the menu UI: pending *categories* render as ghost groups (with their temp-ID-linked pending items), and every other staged op (modifier work, category update/delete, assignments) shows as a readable "pending change" line. Item creates/edits keep working as before.

**Architecture:** Extend the `MenuChangeOpType` union + `tempId` on the frontend types (mirror the backend), and extend the pure `applyChangeSetOverlay` to produce `pendingCategories` (createCategory ops, indexed by tempId so item-creates referencing a temp category land under it) and `otherPending` (summaries for all remaining op types). Render both in `MenuStatePanel`.

**Scope:** the menu page overlay + rendering. Backend (1b-A/1b-B) is done.

---

## File Structure
- **Modify** `src/lib/api.ts` — extend `MenuChangeOpType` + add `tempId?` to `MenuChangeOp`.
- **Modify** `src/lib/menu-overlay.ts` — `PendingCategory`/`OtherPending` types + extended `applyChangeSetOverlay`.
- **Modify** `src/lib/menu-overlay.test.ts` — new cases.
- **Modify** `src/routes/dashboard/menu.tsx` — render pending categories + other-pending list (browser-verified).

---

## Task 1: Types + overlay extension

**Files:** Modify `src/lib/api.ts`, `src/lib/menu-overlay.ts`, `src/lib/menu-overlay.test.ts`.

- [ ] **Step 1: Extend the API types.** In `src/lib/api.ts`, replace the `MenuChangeOpType` union with the full backend set and add `tempId`:
```typescript
export type MenuChangeOpType =
  | 'createItem'
  | 'updateItem'
  | 'createCategory'
  | 'updateCategory'
  | 'deleteCategory'
  | 'assignItemToCategories'
  | 'createModifierGroup'
  | 'updateModifierGroup'
  | 'deleteModifierGroup'
  | 'addModifier'
  | 'updateModifier'
  | 'removeModifier'
  | 'attachModifierGroupToItems'
  | 'detachModifierGroupFromItems'

export interface MenuChangeOp {
  opId: string
  type: MenuChangeOpType
  args: Record<string, unknown>
  summary: string
  /** For create ops: the temp id later ops reference (resolved on confirm). */
  tempId?: string
}
```

- [ ] **Step 2: Write the failing tests.** Add to `src/lib/menu-overlay.test.ts` (the existing `cat`/`setWith`/`categories` helpers are reused):
```typescript
  it('createCategory ops become pendingCategories indexed by tempId', () => {
    const o = applyChangeSetOverlay(categories, setWith(
      { opId: 'c1', type: 'createCategory', args: { name: 'Desserts' }, summary: 'Add category "Desserts"', tempId: 'tmp_cat' },
    ));
    expect(o.pendingCategories).toHaveLength(1);
    expect(o.pendingCategories[0]).toMatchObject({ opId: 'c1', tempId: 'tmp_cat', name: 'Desserts' });
    expect(o.pendingCategories[0].pendingCreates).toEqual([]);
  });

  it('a createItem referencing a temp category lands under that pending category', () => {
    const o = applyChangeSetOverlay(categories, setWith(
      { opId: 'c1', type: 'createCategory', args: { name: 'Desserts' }, summary: 's', tempId: 'tmp_cat' },
      { opId: 'i1', type: 'createItem', args: { name: 'Tiramisu', price_in_cents: 800, category_ids: ['tmp_cat'] }, summary: 's' },
    ));
    expect(o.pendingCategories[0].pendingCreates).toHaveLength(1);
    expect(o.pendingCategories[0].pendingCreates[0].name).toBe('Tiramisu');
    expect(o.uncategorizedPending).toEqual([]);
  });

  it('a createItem referencing a real category still lands under it', () => {
    const o = applyChangeSetOverlay(categories, setWith(
      { opId: 'i1', type: 'createItem', args: { name: 'Pie', price_in_cents: 600, category_ids: ['cat_pizza'] }, summary: 's' },
    ));
    expect(o.categories.find((c) => c.category.id === 'cat_pizza')!.pendingCreates).toHaveLength(1);
  });

  it('modifier / assign / category-update ops become otherPending summaries', () => {
    const o = applyChangeSetOverlay(categories, setWith(
      { opId: 'm1', type: 'createModifierGroup', args: { name: 'Size' }, summary: 'Add modifier group "Size"', tempId: 'tmp_grp' },
      { opId: 'a1', type: 'assignItemToCategories', args: { item_id: 'i', category_ids: [] }, summary: 'Assign "X" to 2 categories' },
      { opId: 'u1', type: 'updateCategory', args: { category_id: 'cat_pizza' }, summary: 'Update category "Pizzas"' },
    ));
    expect(o.otherPending.map((p) => p.summary)).toEqual([
      'Add modifier group "Size"',
      'Assign "X" to 2 categories',
      'Update category "Pizzas"',
    ]);
    expect(o.pendingCount).toBe(3);
  });
```

- [ ] **Step 3: Implement** in `src/lib/menu-overlay.ts`. Add types and rewrite `applyChangeSetOverlay` (two passes: categories first so item-creates can target them):
```typescript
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
```

- [ ] **Step 4: Run → PASS** (`yarn vitest run src/lib/menu-overlay.test.ts` — existing + 4 new; existing tests still pass since they assert specific fields). Then `yarn vitest run` (all web) + `yarn tsc --noEmit` clean.
- [ ] **Step 5: Commit** `feat(web): overlay for pending categories + other staged ops`

---

## Task 2: Render pending categories + other-pending (browser-verified)

**Files:** Modify `src/routes/dashboard/menu.tsx`.

`MenuStatePanel` already renders real categories (with their pending item ghost rows + edit badges) and the `uncategorizedPending` group. Add rendering for the two new overlay fields. Import `PendingCategory`/`OtherPending` types from `#/lib/menu-overlay` as needed.

- [ ] **Step 1: Render pending (staged-new) categories.** In `MenuStatePanel`, above the real categories (near the uncategorizedPending block), render each `overlay.pendingCategories` as a ghost category group — a dashed amber container with the category name + a "Pending" badge, listing its `pendingCreates` as ghost rows (reuse the same ghost-row markup used for category pendingCreates):
```tsx
      {overlay.pendingCategories.map((pc) => (
        <div key={pc.opId} className="rounded-lg border border-dashed border-amber-300 bg-amber-50/50">
          <div className="flex items-center gap-2 px-4 py-3">
            <span className="rounded bg-amber-200 px-1.5 py-0.5 text-[10px] font-medium text-amber-900">Pending</span>
            <h3 className="font-semibold text-[var(--color-primary)]">{pc.name}</h3>
          </div>
          {pc.pendingCreates.length > 0 && (
            <div className="border-t border-dashed border-amber-300">
              {pc.pendingCreates.map((p) => (
                <div key={p.opId} className="flex items-center justify-between px-4 py-3 text-sm">
                  <span className="text-[var(--color-primary)]">{p.name}</span>
                  <span className="font-medium text-[var(--color-primary)]">${(p.priceInCents / 100).toFixed(2)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
```

- [ ] **Step 2: Render the other-pending summary list.** Where the uncategorizedPending group renders, also render `overlay.otherPending` (modifier work, assigns, category update/delete) as a compact summary list so those changes are visible before confirming:
```tsx
      {overlay.otherPending.length > 0 && (
        <div className="rounded-lg border border-dashed border-amber-300 bg-amber-50/50 p-4">
          <p className="mb-2 text-xs font-medium text-amber-800">Other pending changes — confirm in the bar below</p>
          <ul className="space-y-1 text-sm text-[var(--color-primary)]">
            {overlay.otherPending.map((p) => (
              <li key={p.opId} className="flex items-center gap-2">
                <span className="text-amber-500">•</span>
                {p.summary}
              </li>
            ))}
          </ul>
        </div>
      )}
```

- [ ] **Step 3: Build + typecheck.** `yarn build` + `yarn tsc --noEmit` clean. `yarn vitest run` still green.

- [ ] **Step 4: Browser verification (acceptance).** With the stack running + signed in, drive via the browse skill (or hand to the operator):
  1. "Create a Desserts category and add a Tiramisu for $8 to it" → a **pending Desserts category** appears with Tiramisu as a ghost row under it; confirm strip shows 2.
  2. Confirm → Desserts + Tiramisu become real.
  3. "Add a Size modifier group (Small/Large) to the Margherita" → an **Other pending changes** line like `Add modifier group "Size"` (+ attach) appears; confirm → applied.
  4. "Rename the Drinks category to Beverages" → an Other-pending line `Update category "Drinks"`; confirm applies.
  5. Pending count always equals the number of staged ops; discard clears everything.

- [ ] **Step 5: Commit** `feat(web): render pending categories + other staged changes`

---

## Self-Review
- Pending categories render as ghost groups; temp-ID-linked item-creates land under them (Task 1 overlay + Task 2 render). ✓
- All other staged op types are visible as summaries (`otherPending`). ✓
- Item create/edit behavior preserved (existing overlay tests still pass). ✓
- pendingCount = all ops, matches the confirm strip. ✓
- Known limitation (stated): modifier/category edits show as summary lines, not fully rendered in-place (e.g. no per-item modifier ghost). Acceptable for the pilot; the summaries + confirm strip give full visibility. A richer in-place render is a future polish.
