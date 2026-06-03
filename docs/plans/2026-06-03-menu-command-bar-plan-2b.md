# Menu Command Bar — Plan 2b: Bar UI + Menu Integration

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax. Tasks 1–3 are TDD (unit-tested). Tasks 4–5 are browser-verified (run the app, screenshot, compare to acceptance) because they are visual/interaction work with no unit-test precedent.

**Goal:** Replace the menu page's right-hand chat sidebar with a bottom-docked Command Bar (propose → review → confirm), rendering staged changes in-place as pending rows + a confirm strip, with a tucked conversation thread.

**Architecture:** A reusable `CommandBar` (bottom-docked, floating) wraps the existing `useAgentChat` agentic engine. A `useMenuChangeSet` query hook (built on Plan 2a's client) feeds both the in-view overlay (via Plan 2a's `applyChangeSetOverlay`) and the `ConfirmStrip`. After each agent turn, the change-set query is invalidated so the overlay updates. `menu.tsx` drops the sidebar, goes full-width, renders the overlay, and mounts the bar.

**Tech Stack:** React, TanStack Query, Clerk, Tailwind + CSS vars, Vitest+jsdom (from 2a). Depends on Plan 2a (`getMenuChangeSet`/`confirmMenuChangeSet`/`discardMenuChangeSet`, `MenuChangeSet`, `applyChangeSetOverlay`) and Plan 1's live endpoints. yarn only.

**Scope:** Menu page only. The one-shot composer pages (promos/loyalty/newsletter) and storefront keep using `AgentChat` unchanged — `CommandBar` is introduced on menu first. Full visual reuse of `AgentChat`'s renderers is a later refactor; for the pilot the bar renders its own minimal thread (bubbles + status), visually consistent.

---

## File Structure

- **Modify** `src/hooks/use-agent-chat.ts` — add `StageCreateMenuItem`/`StageUpdateMenuItem` to `DATA_TOOL_NAMES` so staging fires `onDataChange`/`onStreamEnd`.
- **Create** `src/hooks/use-menu-change-set.ts` — query + confirm/discard mutations + invalidation.
- **Create** `src/hooks/use-menu-change-set.test.tsx` — hook tests (mocked api + Clerk, QueryClient wrapper).
- **Create** `src/components/dashboard/ConfirmStrip.tsx` — the "N changes ready · Discard / Confirm" strip.
- **Create** `src/components/dashboard/ConfirmStrip.test.tsx` — render tests.
- **Create** `src/components/dashboard/CommandBar.tsx` — the bottom bar (browser-verified).
- **Modify** `src/routes/dashboard/menu.tsx` — remove sidebar, full-width, overlay render, mount bar (browser-verified).

Work continues on the `command-bar` branch of `courier-web`.

---

## Task 1: Fire refresh callbacks for staged tools

**Files:** Modify `src/hooks/use-agent-chat.ts`

The `DATA_TOOL_NAMES` set drives `onDataChange`/`onStreamEnd`. The new staging tools aren't in it, so the menu overlay would never refresh after the agent stages a change.

- [ ] **Step 1: Make the change.** In `src/hooks/use-agent-chat.ts`, the `DATA_TOOL_NAMES` set currently lists the direct menu tools. Add the two staged tool names to it. The set becomes:

```typescript
const DATA_TOOL_NAMES = new Set([
  'CreateMenuCategory', 'UpdateMenuCategory', 'DeleteMenuCategory',
  'CreateMenuItem', 'UpdateMenuItem', 'AssignItemToCategories',
  'StageCreateMenuItem', 'StageUpdateMenuItem',
  'CreateModifierGroup', 'UpdateModifierGroup',
  'AddModifier', 'UpdateModifier', 'AttachModifierGroupToItems',
  'UpdateRestaurant', 'SetOperatingHours', 'UpdateStorefront',
])
```

- [ ] **Step 2: Verify it compiles.** Run `yarn vitest run src/lib` (the existing 2a tests still pass — this is a no-risk additive change) and `yarn build`. Expected: clean. (No unit test here — the SSE hook isn't unit-tested in this repo; correctness is exercised by Task 5's browser flow where staging refreshes the overlay.)

- [ ] **Step 3: Commit**
```bash
git -C /Users/vkurup/Desktop/courier/courier-web add src/hooks/use-agent-chat.ts
git -C /Users/vkurup/Desktop/courier/courier-web commit -m "feat(web): trigger refresh on staged menu tools"
```

---

## Task 2: useMenuChangeSet hook

**Files:** Create `src/hooks/use-menu-change-set.ts`, `src/hooks/use-menu-change-set.test.tsx`

- [ ] **Step 1: Write the failing test.** Create `src/hooks/use-menu-change-set.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

vi.mock('@clerk/react', () => ({
  useAuth: () => ({ getToken: async () => 'tok' }),
}));

vi.mock('#/lib/api', () => ({
  getMenuChangeSet: vi.fn(async () => ({ changeSetId: 'cs_1', organizationId: 'org_1', ops: [], updatedAt: 'x' })),
  confirmMenuChangeSet: vi.fn(async () => ({ applied: 1 })),
  discardMenuChangeSet: vi.fn(async () => ({ discarded: true })),
}));

import { getMenuChangeSet, confirmMenuChangeSet, discardMenuChangeSet } from '#/lib/api';
import { useMenuChangeSet } from './use-menu-change-set';

function wrapper(client: QueryClient) {
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}

describe('useMenuChangeSet', () => {
  let client: QueryClient;
  beforeEach(() => {
    vi.clearAllMocks();
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  });

  it('loads the active change-set with a token', async () => {
    const { result } = renderHook(() => useMenuChangeSet('rest_1'), { wrapper: wrapper(client) });
    await waitFor(() => expect(result.current.changeSet).not.toBeNull());
    expect(getMenuChangeSet).toHaveBeenCalledWith('tok');
    expect(result.current.changeSet?.changeSetId).toBe('cs_1');
  });

  it('confirm applies and invalidates menu + change-set queries', async () => {
    const spy = vi.spyOn(client, 'invalidateQueries');
    const { result } = renderHook(() => useMenuChangeSet('rest_1'), { wrapper: wrapper(client) });
    await waitFor(() => expect(result.current.changeSet).not.toBeNull());
    await act(async () => { await result.current.confirm(); });
    expect(confirmMenuChangeSet).toHaveBeenCalledWith('tok');
    expect(spy).toHaveBeenCalledWith({ queryKey: ['menu-change-set'] });
    expect(spy).toHaveBeenCalledWith({ queryKey: ['menu', 'rest_1'] });
  });

  it('discard drops and invalidates the change-set query', async () => {
    const spy = vi.spyOn(client, 'invalidateQueries');
    const { result } = renderHook(() => useMenuChangeSet('rest_1'), { wrapper: wrapper(client) });
    await waitFor(() => expect(result.current.changeSet).not.toBeNull());
    await act(async () => { await result.current.discard(); });
    expect(discardMenuChangeSet).toHaveBeenCalledWith('tok');
    expect(spy).toHaveBeenCalledWith({ queryKey: ['menu-change-set'] });
  });
});
```

- [ ] **Step 2: Run → FAIL** (`yarn vitest run src/hooks/use-menu-change-set.test.tsx`): module not found.

- [ ] **Step 3: Implement.** Create `src/hooks/use-menu-change-set.ts`:

```typescript
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@clerk/react'
import {
  getMenuChangeSet,
  confirmMenuChangeSet,
  discardMenuChangeSet,
} from '#/lib/api'

/**
 * Reads the operator's pending menu change-set and exposes confirm/discard.
 * Shares the ['menu-change-set'] query key so the bar's confirm strip and the
 * menu overlay stay in sync. Pass the restaurantId so confirm can invalidate
 * the live menu query too.
 */
export function useMenuChangeSet(restaurantId: string | undefined) {
  const { getToken } = useAuth()
  const queryClient = useQueryClient()

  const query = useQuery({
    queryKey: ['menu-change-set'],
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return getMenuChangeSet(token)
    },
    staleTime: 5_000,
  })

  const confirm = useMutation({
    mutationFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return confirmMenuChangeSet(token)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['menu-change-set'] })
      if (restaurantId) queryClient.invalidateQueries({ queryKey: ['menu', restaurantId] })
    },
  })

  const discard = useMutation({
    mutationFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return discardMenuChangeSet(token)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['menu-change-set'] })
    },
  })

  return {
    changeSet: query.data ?? null,
    isLoading: query.isLoading,
    refetch: query.refetch,
    confirm: confirm.mutateAsync,
    discard: discard.mutateAsync,
    isMutating: confirm.isPending || discard.isPending,
  }
}
```

- [ ] **Step 4: Run → PASS** (3 tests).

- [ ] **Step 5: Commit**
```bash
git -C /Users/vkurup/Desktop/courier/courier-web add src/hooks/use-menu-change-set.ts src/hooks/use-menu-change-set.test.tsx
git -C /Users/vkurup/Desktop/courier/courier-web commit -m "feat(web): useMenuChangeSet query + confirm/discard"
```

---

## Task 3: ConfirmStrip component

**Files:** Create `src/components/dashboard/ConfirmStrip.tsx`, `src/components/dashboard/ConfirmStrip.test.tsx`

- [ ] **Step 1: Write the failing test.** Create `src/components/dashboard/ConfirmStrip.test.tsx`:

```tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ConfirmStrip } from './ConfirmStrip';

describe('ConfirmStrip', () => {
  it('renders nothing when count is 0', () => {
    const { container } = render(<ConfirmStrip count={0} onConfirm={() => {}} onDiscard={() => {}} />);
    expect(container.firstChild).toBeNull();
  });

  it('shows a singular label for one change', () => {
    render(<ConfirmStrip count={1} onConfirm={() => {}} onDiscard={() => {}} />);
    expect(screen.getByText('1 change ready')).toBeTruthy();
  });

  it('shows a plural label and fires handlers', () => {
    const onConfirm = vi.fn();
    const onDiscard = vi.fn();
    render(<ConfirmStrip count={3} onConfirm={onConfirm} onDiscard={onDiscard} />);
    expect(screen.getByText('3 changes ready')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(onConfirm).toHaveBeenCalledOnce();
    expect(onDiscard).toHaveBeenCalledOnce();
  });

  it('disables buttons and shows progress while busy', () => {
    render(<ConfirmStrip count={2} busy onConfirm={() => {}} onDiscard={() => {}} />);
    expect(screen.getByRole('button', { name: 'Confirming…' })).toHaveProperty('disabled', true);
  });
});
```

- [ ] **Step 2: Run → FAIL**: module not found.

- [ ] **Step 3: Implement.** Create `src/components/dashboard/ConfirmStrip.tsx`:

```tsx
interface Props {
  count: number
  busy?: boolean
  onConfirm: () => void
  onDiscard: () => void
}

/**
 * The single, consistent commit surface: shows how many bar-driven changes are
 * staged and lets the operator apply or drop them all. Renders nothing when
 * there's nothing pending. Sits just above the CommandBar.
 */
export function ConfirmStrip({ count, busy, onConfirm, onDiscard }: Props) {
  if (count <= 0) return null
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg bg-[var(--color-primary)] px-3 py-2 text-white shadow-lg">
      <span className="text-xs font-medium">
        {count} change{count === 1 ? '' : 's'} ready
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onDiscard}
          disabled={busy}
          className="rounded-md border border-white/30 px-2.5 py-1 text-xs text-white/90 transition hover:bg-white/10 disabled:opacity-50"
        >
          Discard
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          className="rounded-md bg-white px-3 py-1 text-xs font-semibold text-[var(--color-primary)] transition hover:bg-gray-100 disabled:opacity-50"
        >
          {busy ? 'Confirming…' : 'Confirm'}
        </button>
      </div>
    </div>
  )
}
```

Note: the `busy` disabled test uses a plain DOM `.disabled` property check (no jest-dom matcher needed). `toHaveProperty('disabled', true)` works on the HTMLButtonElement.

- [ ] **Step 4: Run → PASS** (4 tests).

- [ ] **Step 5: Commit**
```bash
git -C /Users/vkurup/Desktop/courier/courier-web add src/components/dashboard/ConfirmStrip.tsx src/components/dashboard/ConfirmStrip.test.tsx
git -C /Users/vkurup/Desktop/courier/courier-web commit -m "feat(web): ConfirmStrip commit surface"
```

---

## Task 4: CommandBar component (browser-verified)

**Files:** Create `src/components/dashboard/CommandBar.tsx`

This is the bottom-docked floating bar. It wraps `useAgentChat({agentType:'menu'})` for the agentic engine and `useMenuChangeSet` for the confirm strip. Collapsed by default (input + status + latest reply bubble + expand chevron); expands upward into a tucked thread. No unit test — verified in the browser against the acceptance criteria below.

- [ ] **Step 1: Implement.** Create `src/components/dashboard/CommandBar.tsx`:

```tsx
import { useState, useRef, useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import ReactMarkdown from 'react-markdown'
import { useAgentChat } from '#/hooks/use-agent-chat'
import { useMenuChangeSet } from '#/hooks/use-menu-change-set'
import { ConfirmStrip } from './ConfirmStrip'

interface Props {
  restaurantId: string
  context: string
}

/**
 * Bottom-docked command bar for the menu page. Type an instruction → the menu
 * agent stages changes → they appear as pending rows above and in the confirm
 * strip. The conversation is tucked: collapsed by default, expands upward.
 */
export function CommandBar({ restaurantId, context }: Props) {
  const queryClient = useQueryClient()
  const { messages, streamingBlocks, isStreaming, error, sendMessage } = useAgentChat({
    agentType: 'menu',
    onStreamEnd: () => {
      queryClient.invalidateQueries({ queryKey: ['menu-change-set'] })
      queryClient.invalidateQueries({ queryKey: ['menu', restaurantId] })
    },
  })
  const { changeSet, confirm, discard, isMutating } = useMenuChangeSet(restaurantId)
  const pendingCount = changeSet?.ops.length ?? 0

  const [input, setInput] = useState('')
  const [expanded, setExpanded] = useState(false)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const threadRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (expanded && threadRef.current) threadRef.current.scrollTop = threadRef.current.scrollHeight
  }, [messages, streamingBlocks, expanded])

  const hasThread = messages.length > 0 || streamingBlocks.length > 0
  const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant' && m.content)
  const streamingText = streamingBlocks.filter((b) => b.type === 'text').map((b) => b.content).join('')

  const statusLabel = isStreaming ? 'Working…' : null
  const replyText = streamingText || (isStreaming ? '' : lastAssistant?.content) || ''

  const handleSend = () => {
    const text = input.trim()
    if (!text || isStreaming) return
    setInput('')
    sendMessage(text, context)
  }
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center px-4 pb-4">
      <div className="pointer-events-auto w-full max-w-3xl">
        {/* Tucked thread (expanded) */}
        {expanded && hasThread && (
          <div
            ref={threadRef}
            className="mb-2 max-h-[50vh] overflow-y-auto rounded-xl border border-[var(--color-border)] bg-white p-3 shadow-xl"
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-wide text-[var(--color-muted)]">Conversation</span>
              <button type="button" onClick={() => setExpanded(false)} className="text-xs text-[var(--color-muted)] hover:text-[var(--color-primary)]">
                Collapse ▾
              </button>
            </div>
            <div className="space-y-2">
              {messages.filter((m) => m.role === 'user' || (m.role === 'assistant' && m.content)).map((m, i) => (
                <Bubble key={i} role={m.role as 'user' | 'assistant'} content={m.content} />
              ))}
              {streamingText && <Bubble role="assistant" content={streamingText} />}
            </div>
          </div>
        )}

        {/* Collapsed reply bubble (single latest line) */}
        {!expanded && replyText && (
          <div className="mb-2 max-w-[85%] rounded-xl bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-primary)] shadow">
            <ReactMarkdown>{replyText}</ReactMarkdown>
          </div>
        )}

        {/* Confirm strip */}
        {pendingCount > 0 && (
          <div className="mb-2">
            <ConfirmStrip
              count={pendingCount}
              busy={isMutating}
              onConfirm={() => confirm()}
              onDiscard={() => discard()}
            />
          </div>
        )}

        {error && (
          <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-600 shadow">{error}</div>
        )}

        {/* The bar */}
        <div className="flex items-center gap-2 rounded-full border border-[var(--color-primary)] bg-white px-2 py-1.5 shadow-lg">
          <textarea
            ref={inputRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isStreaming}
            placeholder={statusLabel ?? 'Add a Margherita pizza, $14…'}
            className="flex-1 resize-none bg-transparent px-3 py-1.5 text-sm focus:outline-none disabled:opacity-60"
          />
          {hasThread && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-label={expanded ? 'Collapse conversation' : 'Expand conversation'}
              className="shrink-0 rounded-full px-2 py-1 text-xs text-[var(--color-muted)] hover:text-[var(--color-primary)]"
            >
              {expanded ? '▾' : '▴'}
            </button>
          )}
          <button
            type="button"
            onClick={handleSend}
            disabled={isStreaming || !input.trim()}
            className="shrink-0 rounded-full bg-[var(--color-primary)] px-4 py-1.5 text-sm font-medium text-white transition hover:bg-gray-800 disabled:opacity-50"
          >
            {isStreaming ? '…' : 'Send'}
          </button>
        </div>
      </div>
    </div>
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
      <div className="max-w-[85%] text-sm text-[var(--color-primary)]">
        <ReactMarkdown>{content}</ReactMarkdown>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Verify it builds.** Run `yarn build` → clean. (`react-markdown` is already a dependency — used by AgentChat.)

- [ ] **Step 3: Commit** (visual verification happens in Task 5 once it's mounted)
```bash
git -C /Users/vkurup/Desktop/courier/courier-web add src/components/dashboard/CommandBar.tsx
git -C /Users/vkurup/Desktop/courier/courier-web commit -m "feat(web): CommandBar bottom-docked bar with tucked thread + confirm strip"
```

---

## Task 5: Menu page integration (browser-verified)

**Files:** Modify `src/routes/dashboard/menu.tsx`

Remove the right sidebar, go full-width, render the pending overlay in the menu list, and mount the CommandBar.

- [ ] **Step 1: Rewire the layout.** In `src/routes/dashboard/menu.tsx`:

  (a) Add imports:
  ```typescript
  import { CommandBar } from '#/components/dashboard/CommandBar'
  import { useMenuChangeSet } from '#/hooks/use-menu-change-set'
  import { applyChangeSetOverlay } from '#/lib/menu-overlay'
  ```

  (b) Remove the `AgentChat` import and the entire right-rail block:
  ```tsx
  {/* Agent chat: narrow right panel */}
  <div className="w-96 shrink-0">
    <AgentChat agentType="menu" .../>
  </div>
  ```

  (c) In `MenuSection`, after the `categories` query, compute the overlay:
  ```typescript
  const { changeSet } = useMenuChangeSet(restaurant?.id)
  const overlay = applyChangeSetOverlay(categories ?? [], changeSet)
  ```

  (d) Change the outer layout from the `flex` split to a full-width column, give the scroll area bottom padding so the floating bar doesn't cover the last row, pass `overlay` to `MenuStatePanel`, and mount the bar. The returned JSX of `MenuSection` becomes:
  ```tsx
  return (
    <div className="relative flex flex-1 overflow-hidden">
      <div className="flex-1 overflow-y-auto bg-white p-6 pb-28">
        <div className="mb-6">
          <h1 className="font-serif text-2xl font-bold text-[var(--color-primary)]">Menu</h1>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            Categories, items, and what's in stock. Use the bar below to add or update items.
          </p>
        </div>
        <MenuStatePanel
          categories={categories ?? []}
          overlay={overlay}
          onToggleStock={handleToggleStock}
          onReorderCategories={handleReorderCategories}
          onReorderItems={handleReorderItems}
        />
      </div>
      <CommandBar restaurantId={restaurant.id} context={`Restaurant ID: ${restaurant.id}\n\n${MENU_CONTEXT}`} />
    </div>
  )
  ```

- [ ] **Step 2: Render the overlay in `MenuStatePanel`.** Add `overlay: MenuOverlay` to `MenuStatePanelProps` (import the type from `#/lib/menu-overlay`). Then:

  (a) Above the categories, if `overlay.uncategorizedPending.length > 0`, render a pending group:
  ```tsx
  {overlay.uncategorizedPending.length > 0 && (
    <div className="rounded-lg border border-dashed border-amber-300 bg-amber-50/50 p-4">
      <p className="mb-2 text-xs font-medium text-amber-800">Pending — confirm in the bar below</p>
      <ul className="space-y-1.5">
        {overlay.uncategorizedPending.map((p) => (
          <li key={p.opId} className="flex items-center justify-between rounded-md border border-dashed border-amber-300 bg-white px-3 py-2 text-sm">
            <span className="text-[var(--color-primary)]">{p.name}</span>
            <span className="font-medium text-[var(--color-primary)]">${(p.priceInCents / 100).toFixed(2)}</span>
          </li>
        ))}
      </ul>
    </div>
  )}
  ```

  (b) Thread the per-category overlay into each `SortableCategory`: find the matching `OverlayCategory` (`overlay.categories.find((c) => c.category.id === cat.id)`) and pass its `pendingCreates` plus `overlay.edits` down. In `SortableCategory`, after the real items list, render ghost rows for `pendingCreates`:
  ```tsx
  {pendingCreates.map((p) => (
    <div key={p.opId} className="flex items-center justify-between border-t border-dashed border-amber-300 bg-amber-50/50 px-4 py-3 text-sm">
      <span className="flex items-center gap-2 text-[var(--color-primary)]">
        <span className="rounded bg-amber-200 px-1.5 py-0.5 text-[10px] font-medium text-amber-900">Pending</span>
        {p.name}
      </span>
      <span className="font-medium text-[var(--color-primary)]">${(p.priceInCents / 100).toFixed(2)}</span>
    </div>
  ))}
  ```

  (c) In `SortableItem`, accept an optional `edit?: PendingEdit` and, when present, render a small badge next to the name:
  ```tsx
  {edit && (
    <span className="ml-2 rounded bg-amber-200 px-1.5 py-0.5 text-[10px] font-medium text-amber-900">Edited · pending</span>
  )}
  ```
  Pass `edit={overlay.edits[item.id]}` from `SortableCategory` when mapping items.

- [ ] **Step 3: Build + typecheck.** `yarn build` → clean. Fix any type errors from the new props.

- [ ] **Step 4: Browser verification (the acceptance gate).** Run the stack and dogfood via the browse skill. Capture screenshots at each checkpoint and compare to the acceptance criteria:

  Acceptance criteria:
  1. **Layout:** menu page is full-width; no right sidebar; the floating bar sits centered at the bottom; the last menu row is not hidden behind the bar.
  2. **Empty bar idle state:** placeholder cycles/reads "Add a Margherita pizza, $14…"; no thread, no confirm strip.
  3. **Stage a create:** typing "Add a Margherita pizza for $14" → bar shows "Working…", agent replies it staged the item; a **pending ghost row** appears in the menu (under its category or the Pending group); the **confirm strip** shows "1 change ready".
  4. **Stack a second change:** stage another item → strip reads "2 changes ready"; both ghost rows visible.
  5. **Confirm:** click Confirm → strip disappears, ghost rows become real menu rows (menu query refetched), nothing pending.
  6. **Discard path:** stage, then Discard → strip + ghost rows vanish; nothing was written.
  7. **Tucked thread:** the ▴ chevron expands the conversation upward; Collapse returns to the clean view.
  8. **Update badge:** "mark the Margherita out of stock" (or rename) → the target item shows an "Edited · pending" badge; confirm applies it.

  Use the browse skill: `goto` the dashboard menu URL, authenticate (import cookies / handoff for Clerk if needed), `snapshot -i`, drive the bar, `screenshot` before/after each action, and `Read` the PNGs. File any visual issues and fix in `CommandBar.tsx` / `menu.tsx` until all 8 criteria pass.

- [ ] **Step 5: Commit**
```bash
git -C /Users/vkurup/Desktop/courier/courier-web add src/routes/dashboard/menu.tsx
git -C /Users/vkurup/Desktop/courier/courier-web commit -m "feat(web): menu page on CommandBar with pending overlay (sidebar removed)"
```

---

## Self-Review

**Spec coverage** (design spec "Menu pilot", "propose→review→confirm", "tucked thread", "view stays hero"):
- One bottom-docked bar, view stays hero → Task 4 `CommandBar` (fixed bottom, `pointer-events-none` wrapper so the view behind stays interactive) + Task 5 full-width layout. ✓
- Propose → review → confirm; single confirm strip → `ConfirmStrip` (Task 3) driven by `useMenuChangeSet` (Task 2); pending overlay in-place (Task 5). ✓
- Tucked thread, expands upward, collapses to clean view → Task 4 expanded/collapsed states + single reply bubble. ✓
- Direct controls stay immediate → reorder/stock untouched in `MenuStatePanel`. ✓
- Overlay refreshes after staging → Task 1 (`DATA_TOOL_NAMES`) + `onStreamEnd` invalidation in Task 4. ✓
- Sidebar removed → Task 5. ✓

**Placeholder scan:** Tasks 1–3 have complete code + tests. Tasks 4–5 have complete starting code; their acceptance is the browser checklist (visual refinement expected, by design of the "build with screenshots" choice).

**Type/name consistency:** `useMenuChangeSet(restaurantId)` returns `{changeSet, confirm, discard, isMutating, …}` used by `CommandBar`. `applyChangeSetOverlay`/`MenuOverlay`/`OverlayCategory`/`PendingCreate`/`PendingEdit` (Plan 2a) consumed by `menu.tsx`/`MenuStatePanel`. `ConfirmStrip` props `{count, busy, onConfirm, onDiscard}` match its call site. Query keys `['menu-change-set']` and `['menu', restaurantId]` consistent across hook + bar.

**Known follow-ups (stated):** full reuse of `AgentChat`'s richer renderers (TurnSummary/ActivityLine/tool receipts) in the tucked thread instead of the bar's minimal bubbles; applying the same bar to promos/loyalty/newsletter/storefront; category/modifier staging overlay (needs Plan 1b).
