# Menu Command Bar — Plan 2a: Change-Set Client + Overlay Logic

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the testable frontend foundation for the Menu Command Bar — a Vitest harness, the typed change-set API client, and the pure pending-overlay mapping — so Plan 2b (the bar + menu UI) assembles on a verified base.

**Architecture:** Three isolated, unit-tested units in courier-web. (1) Vitest+jsdom config (none exists yet). (2) `api.ts` additions calling the Plan-1 endpoints (`GET/POST /v1/menu/change-set{,/confirm,/discard}`). (3) A pure `applyChangeSetOverlay(categories, changeSet)` that merges staged ops onto the fetched menu into a render model (ghost create-rows per category, edit badges by item id, an uncategorized-pending bucket). No React components here — the visual shell is Plan 2b, browser-verified.

**Tech Stack:** React, TanStack Query, Clerk, Vitest 3 + @testing-library + jsdom (deps already installed, not yet configured), Tailwind. Path alias `#/` resolves via `vite-tsconfig-paths`. Package manager: **yarn** (never npm). Run tests: `yarn vitest run <file>`.

**Scope:** Foundation only. The `useMenuChangeSet` hook, `ConfirmStrip`, `CommandBar`, tucked thread, and menu.tsx integration are **Plan 2b**. Overlay covers `createItem`/`updateItem` ops (the only ops Plan 1 stages).

---

## File Structure

- **Modify** `vite.config.ts` — add a Vitest `test` block (jsdom, globals) by switching to `defineConfig` from `vitest/config`.
- **Create** `src/test/smoke.test.ts` — proves the harness + jsdom env work.
- **Modify** `src/lib/api.ts` — add `MenuChangeOp`/`MenuChangeSet`/`MenuChangeOpType` types and `getMenuChangeSet`/`confirmMenuChangeSet`/`discardMenuChangeSet`.
- **Create** `src/lib/menu-change-set.api.test.ts` — client tests (mocked `fetch`).
- **Create** `src/lib/menu-overlay.ts` — pure overlay mapping + types.
- **Create** `src/lib/menu-overlay.test.ts` — overlay tests.

All work on the existing `command-bar` branch of `courier-web`.

---

## Task 1: Vitest + jsdom harness

**Files:**
- Modify: `vite.config.ts`
- Test: `src/test/smoke.test.ts`

- [ ] **Step 1: Write the failing test**

Create `src/test/smoke.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';

describe('test harness', () => {
  it('runs assertions', () => {
    expect(1 + 1).toBe(2);
  });

  it('has a jsdom DOM environment', () => {
    expect(typeof document).not.toBe('undefined');
    const el = document.createElement('div');
    el.textContent = 'ok';
    expect(el.textContent).toBe('ok');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `yarn vitest run src/test/smoke.test.ts`
Expected: FAIL — `document is not defined` (no jsdom env configured yet), or Vitest can't find a `test` config.

- [ ] **Step 3: Configure Vitest**

In `vite.config.ts`, change the first import from `vite` to `vitest/config` (its `defineConfig` is a superset that types the `test` key), and add a `test` block to the config object. The full file becomes:

```typescript
import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";
import { TanStackRouterVite } from "@tanstack/router-plugin/vite";
import { sentryVitePlugin } from "@sentry/vite-plugin";

import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const release = process.env.SENTRY_RELEASE ?? process.env.RENDER_GIT_COMMIT;

const config = defineConfig({
  build: {
    sourcemap: true,
  },
  define: {
    "import.meta.env.VITE_SENTRY_RELEASE": JSON.stringify(release),
  },
  test: {
    environment: "jsdom",
    globals: true,
  },
  plugins: [
    tsconfigPaths({ projects: ["./tsconfig.json"] }),
    tailwindcss(),
    TanStackRouterVite(),
    viteReact(),
    sentryVitePlugin({
      org: process.env.SENTRY_ORG,
      project: process.env.SENTRY_PROJECT,
      authToken: process.env.SENTRY_AUTH_TOKEN,
      release: { name: release },
      disable: !process.env.SENTRY_AUTH_TOKEN,
    }),
  ],
});

export default config;
```

`globals: true` lets `@testing-library/react` auto-register its `afterEach` cleanup (used in Plan 2b). The `tsconfigPaths` plugin already present resolves the `#/` import alias inside tests.

- [ ] **Step 4: Run test to verify it passes**

Run: `yarn vitest run src/test/smoke.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git -C /Users/vkurup/Desktop/courier/courier-web add vite.config.ts src/test/smoke.test.ts
git -C /Users/vkurup/Desktop/courier/courier-web commit -m "test(web): configure vitest with jsdom environment"
```

---

## Task 2: Change-set API client

**Files:**
- Modify: `src/lib/api.ts`
- Test: `src/lib/menu-change-set.api.test.ts`

- [ ] **Step 1: Write the failing test**

Create `src/lib/menu-change-set.api.test.ts`:

```typescript
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { getMenuChangeSet, confirmMenuChangeSet, discardMenuChangeSet, type MenuChangeSet } from './api';

const SET: MenuChangeSet = {
  changeSetId: 'cs_1',
  organizationId: 'org_1',
  ops: [{ opId: 'op_1', type: 'createItem', args: { name: 'Pizza' }, summary: 'Add "Pizza"' }],
  updatedAt: '2026-06-03T00:00:00.000Z',
};

function mockFetch(body: unknown, ok = true, status = 200) {
  return vi.fn(async () => ({
    ok,
    status,
    json: async () => body,
    text: async () => (body === null ? '' : JSON.stringify(body)),
  })) as unknown as typeof fetch;
}

describe('menu change-set api client', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', mockFetch(SET));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('getMenuChangeSet GETs with bearer auth and returns the set', async () => {
    const f = mockFetch(SET);
    vi.stubGlobal('fetch', f);
    const out = await getMenuChangeSet('tok');
    expect(f).toHaveBeenCalledWith(
      'http://localhost:4000/v1/menu/change-set',
      { headers: { Authorization: 'Bearer tok' } },
    );
    expect(out).toEqual(SET);
  });

  it('getMenuChangeSet returns null on an empty body', async () => {
    vi.stubGlobal('fetch', mockFetch(null));
    expect(await getMenuChangeSet('tok')).toBeNull();
  });

  it('getMenuChangeSet throws on a non-ok response', async () => {
    vi.stubGlobal('fetch', mockFetch(SET, false, 500));
    await expect(getMenuChangeSet('tok')).rejects.toThrow('Failed to load menu changes');
  });

  it('confirmMenuChangeSet POSTs and returns the applied count', async () => {
    const f = mockFetch({ applied: 2 });
    vi.stubGlobal('fetch', f);
    const out = await confirmMenuChangeSet('tok');
    expect(f).toHaveBeenCalledWith(
      'http://localhost:4000/v1/menu/change-set/confirm',
      { method: 'POST', headers: { Authorization: 'Bearer tok' } },
    );
    expect(out).toEqual({ applied: 2 });
  });

  it('discardMenuChangeSet POSTs and returns the discarded flag', async () => {
    const f = mockFetch({ discarded: true });
    vi.stubGlobal('fetch', f);
    expect(await discardMenuChangeSet('tok')).toEqual({ discarded: true });
    expect(f).toHaveBeenCalledWith(
      'http://localhost:4000/v1/menu/change-set/discard',
      { method: 'POST', headers: { Authorization: 'Bearer tok' } },
    );
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `yarn vitest run src/lib/menu-change-set.api.test.ts`
Expected: FAIL — `getMenuChangeSet` etc. are not exported from `./api`.

- [ ] **Step 3: Implement**

In `src/lib/api.ts`, add these types near the other menu types (after the `MenuCategory` interface, ~line 181):

```typescript
// ─── Menu change-set (agent staging) ─────────────────────────────────────────

export type MenuChangeOpType = 'createItem' | 'updateItem'

export interface MenuChangeOp {
  opId: string
  type: MenuChangeOpType
  /** Raw staged tool args (snake_case keys: name, price_in_cents, category_ids, item_id, …). */
  args: Record<string, unknown>
  summary: string
}

export interface MenuChangeSet {
  changeSetId: string
  organizationId: string
  ops: MenuChangeOp[]
  updatedAt: string
}
```

And add these three functions (place them near the other authed menu/coupon calls, e.g. after `fetchMenu`):

```typescript
/** The operator's pending, unconfirmed menu changes (null when nothing is staged). */
export async function getMenuChangeSet(token: string): Promise<MenuChangeSet | null> {
  const res = await fetch(`${API_URL}/v1/menu/change-set`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) throw new Error('Failed to load menu changes')
  // The endpoint returns the set or null; null serializes to an empty body.
  const text = await res.text()
  return text ? (JSON.parse(text) as MenuChangeSet) : null
}

/** Apply every staged op in one transaction. Returns how many were applied. */
export async function confirmMenuChangeSet(token: string): Promise<{ applied: number }> {
  const res = await fetch(`${API_URL}/v1/menu/change-set/confirm`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) {
    const body = await res.text().catch(() => 'Failed to confirm changes')
    throw new Error(body || 'Failed to confirm changes')
  }
  return res.json()
}

/** Drop the staged change-set without applying it. */
export async function discardMenuChangeSet(token: string): Promise<{ discarded: true }> {
  const res = await fetch(`${API_URL}/v1/menu/change-set/discard`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) throw new Error('Failed to discard changes')
  return res.json()
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `yarn vitest run src/lib/menu-change-set.api.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git -C /Users/vkurup/Desktop/courier/courier-web add src/lib/api.ts src/lib/menu-change-set.api.test.ts
git -C /Users/vkurup/Desktop/courier/courier-web commit -m "feat(web): menu change-set api client + types"
```

---

## Task 3: Pending-overlay mapping

**Files:**
- Create: `src/lib/menu-overlay.ts`
- Test: `src/lib/menu-overlay.test.ts`

The overlay turns the live menu + staged change-set into a render model Plan 2b draws: each category keeps its real items plus any pending create-rows assigned to it; create-ops with no/unknown category go to an uncategorized bucket; update-ops become edit badges keyed by item id.

- [ ] **Step 1: Write the failing test**

Create `src/lib/menu-overlay.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { applyChangeSetOverlay } from './menu-overlay';
import type { MenuCategory, MenuChangeSet } from './api';

const cat = (id: string, name: string): MenuCategory => ({
  id,
  name,
  isActive: true,
  isOrderable: true,
  availableFrom: null,
  availableTo: null,
  items: [],
});

const setWith = (...ops: MenuChangeSet['ops']): MenuChangeSet => ({
  changeSetId: 'cs_1',
  organizationId: 'org_1',
  ops,
  updatedAt: 'x',
});

describe('applyChangeSetOverlay', () => {
  const categories = [cat('cat_pizza', 'Pizzas'), cat('cat_drinks', 'Drinks')];

  it('null change-set yields no pending and an empty edit map', () => {
    const o = applyChangeSetOverlay(categories, null);
    expect(o.pendingCount).toBe(0);
    expect(o.uncategorizedPending).toEqual([]);
    expect(o.edits).toEqual({});
    expect(o.categories.map((c) => c.category.id)).toEqual(['cat_pizza', 'cat_drinks']);
    expect(o.categories.every((c) => c.pendingCreates.length === 0)).toBe(true);
  });

  it('places a createItem ghost row in each referenced existing category', () => {
    const o = applyChangeSetOverlay(
      categories,
      setWith({
        opId: 'op_1',
        type: 'createItem',
        args: { name: 'Margherita', price_in_cents: 1400, category_ids: ['cat_pizza'] },
        summary: 'Add "Margherita" ($14.00)',
      }),
    );
    const pizzas = o.categories.find((c) => c.category.id === 'cat_pizza')!;
    expect(pizzas.pendingCreates).toEqual([
      { kind: 'create', opId: 'op_1', name: 'Margherita', priceInCents: 1400, summary: 'Add "Margherita" ($14.00)' },
    ]);
    expect(o.uncategorizedPending).toEqual([]);
    expect(o.pendingCount).toBe(1);
  });

  it('buckets a createItem with no category_ids as uncategorized', () => {
    const o = applyChangeSetOverlay(
      categories,
      setWith({ opId: 'op_2', type: 'createItem', args: { name: 'Mystery', price_in_cents: 500 }, summary: 'Add "Mystery" ($5.00)' }),
    );
    expect(o.uncategorizedPending).toHaveLength(1);
    expect(o.uncategorizedPending[0]).toMatchObject({ name: 'Mystery', priceInCents: 500 });
    expect(o.categories.every((c) => c.pendingCreates.length === 0)).toBe(true);
  });

  it('buckets a createItem referencing an unknown category as uncategorized', () => {
    const o = applyChangeSetOverlay(
      categories,
      setWith({ opId: 'op_3', type: 'createItem', args: { name: 'Ghost', price_in_cents: 100, category_ids: ['cat_gone'] }, summary: 'Add "Ghost" ($1.00)' }),
    );
    expect(o.uncategorizedPending).toHaveLength(1);
  });

  it('shows a createItem assigned to two categories in both', () => {
    const o = applyChangeSetOverlay(
      categories,
      setWith({ opId: 'op_4', type: 'createItem', args: { name: 'Combo', price_in_cents: 900, category_ids: ['cat_pizza', 'cat_drinks'] }, summary: 'Add "Combo" ($9.00)' }),
    );
    expect(o.categories.find((c) => c.category.id === 'cat_pizza')!.pendingCreates).toHaveLength(1);
    expect(o.categories.find((c) => c.category.id === 'cat_drinks')!.pendingCreates).toHaveLength(1);
    expect(o.pendingCount).toBe(1);
  });

  it('maps updateItem ops to edit badges keyed by item id', () => {
    const o = applyChangeSetOverlay(
      categories,
      setWith({ opId: 'op_5', type: 'updateItem', args: { item_id: 'item_9', name: 'New' }, summary: 'Update "Old"' }),
    );
    expect(o.edits).toEqual({ item_9: { kind: 'update', opId: 'op_5', summary: 'Update "Old"' } });
    expect(o.pendingCount).toBe(1);
  });

  it('pendingCount counts all ops together', () => {
    const o = applyChangeSetOverlay(
      categories,
      setWith(
        { opId: 'a', type: 'createItem', args: { name: 'A', price_in_cents: 100, category_ids: ['cat_pizza'] }, summary: 's' },
        { opId: 'b', type: 'updateItem', args: { item_id: 'item_1' }, summary: 's' },
      ),
    );
    expect(o.pendingCount).toBe(2);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `yarn vitest run src/lib/menu-overlay.test.ts`
Expected: FAIL — cannot find module `./menu-overlay`.

- [ ] **Step 3: Implement**

Create `src/lib/menu-overlay.ts`:

```typescript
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
      const categoryIds = Array.isArray(op.args.category_ids) ? (op.args.category_ids as string[]) : []
      const targets = categoryIds.map((id) => byId.get(id)).filter((oc): oc is OverlayCategory => oc != null)
      if (targets.length === 0) {
        uncategorizedPending.push(pending)
      } else {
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `yarn vitest run src/lib/menu-overlay.test.ts`
Expected: PASS (7 tests).

- [ ] **Step 5: Commit**

```bash
git -C /Users/vkurup/Desktop/courier/courier-web add src/lib/menu-overlay.ts src/lib/menu-overlay.test.ts
git -C /Users/vkurup/Desktop/courier/courier-web commit -m "feat(web): pending-overlay mapping for staged menu changes"
```

---

## Manual / whole-plan verification

Run the full file set and a typecheck:
- `yarn vitest run src/lib/menu-change-set.api.test.ts src/lib/menu-overlay.test.ts src/test/smoke.test.ts` → all pass (14 tests).
- `yarn tsc --noEmit` (or the project's typecheck script if different) → no new type errors in the touched files.

---

## Self-Review

**Spec coverage** (against the design spec's "Menu pilot" + "propose → review → confirm"):
- Client can read pending state to overlay → `getMenuChangeSet` + `applyChangeSetOverlay`. ✓
- Confirm applies; discard drops → `confirmMenuChangeSet` / `discardMenuChangeSet`. ✓
- Pending shown in place (ghost rows per category) + edits badge existing rows → overlay model (`pendingCreates`, `edits`, `uncategorizedPending`). ✓
- Multi-edit count for the confirm strip → `pendingCount`. ✓
- createItem/updateItem only (Plan 1's staged ops) → overlay handles exactly these; unknown types are ignored safely. ✓

**Placeholder scan:** none — every step has complete code and exact commands.

**Type/name consistency:** `MenuChangeSet`/`MenuChangeOp`/`MenuChangeOpType` match the backend shape and are imported by the overlay. `applyChangeSetOverlay`, `MenuOverlay`, `OverlayCategory`, `PendingCreate`, `PendingEdit`, `pendingCreates`, `uncategorizedPending`, `edits`, `pendingCount` are used identically across `menu-overlay.ts` and its test. Client fn names (`getMenuChangeSet`/`confirmMenuChangeSet`/`discardMenuChangeSet`) match between `api.ts` and the api test and will match Plan 2b's hook.

**Deferred to Plan 2b (stated, not silent):** `useMenuChangeSet` hook (query + confirm/discard mutations + menu-query invalidation), `ConfirmStrip`, `CommandBar` + tucked thread (reusing AgentChat renderers + `use-agent-chat`), removing the menu sidebar, and rendering the overlay. Those are UI and browser-verified, building on this tested foundation.
