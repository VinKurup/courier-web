# Storefront → Unified CommandBar (Phase 3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrate the storefront dashboard page off its AgentChat sidebar onto the shared bottom-docked `CommandBar`, with Confirm = Publish and a reliable postMessage-driven live preview.

**Architecture:** A new agentic `EngineAdapter` (`useStorefrontEngine`) wraps the existing `use-agent-chat` for the thread and maps the confirm strip onto the existing `publishStorefront`/`discardStorefrontDraft` endpoints (two-tier, no new backend). The preview iframe loads once via token, then the dashboard pushes draft content into it via `postMessage` on every change — no reload, no re-fetch. Pending changes appear by the preview re-rendering; the draft is the not-live state.

**Tech Stack:** React 19, TanStack Router + Query, Clerk, Vitest + @testing-library/react (courier-web). storefront-web is a separate Vite app (no monorepo); we add a minimal Vitest setup there for one pure function.

**Spec:** [2026-06-04-storefront-command-bar-design.md](./2026-06-04-storefront-command-bar-design.md)

**Two repos are touched:**
- `courier-web` — `/Users/vkurup/Desktop/courier/courier-web` (dashboard; has Vitest)
- `storefront-web` — `/Users/vkurup/Desktop/courier/storefront-web` (public renderer; no test runner yet)

Run all `git`/test commands from the relevant repo root. Commit per task.

---

## File Structure

**courier-web (new)**
- `src/hooks/use-storefront-engine.ts` — storefront agentic adapter + `storefrontPendingChanges` pure helper.
- `src/lib/preview-bridge.ts` — postMessage constants, `storefrontPreviewContent(sf)`, `isPreviewReadyMessage(e, origin)`.
- Tests: `src/components/dashboard/ConfirmStrip.test.tsx`, `src/lib/preview-bridge.test.ts`, `src/hooks/use-storefront-engine.test.tsx`.

**courier-web (modified)**
- `src/hooks/engine-adapter.ts` — add optional `commitSummary`.
- `src/components/dashboard/ConfirmStrip.tsx` — render `summary` instead of the count when provided.
- `src/components/dashboard/CommandBar.tsx` — forward `engine.commitSummary` to the strip.
- `src/hooks/use-agent-chat.ts` — add `UpdateStorefrontHeader`/`UpdateStorefrontFooter` to `DATA_TOOL_NAMES`; export `isDataTool` for testing.
- `src/routes/dashboard/storefront.tsx` — remove sidebar + DraftBanner + previewVersion; mount CommandBar; add iframe ref + ready-listener + push effect; bottom padding.

**storefront-web (new)**
- `src/lib/preview-bridge.ts` — postMessage constants, `parsePreviewUpdate(e, origin)`, `useLivePreview(initial)`.
- `vitest.config.ts` + `src/lib/preview-bridge.test.ts`.

**storefront-web (modified)**
- `src/routes/preview.tsx` — feed data through `useLivePreview`.
- `package.json` — add `vitest` devDep + `test` script.
- `.env.example` — add `VITE_DASHBOARD_ORIGIN`.

---

## Conventions (verified against the codebase)

- Path alias `#/*` → `src/*` in both repos.
- courier-web test command: `npx vitest run <path>` (script `test` = `vitest run`).
- Component tests use `@testing-library/react` `render`/`screen`; see `src/components/dashboard/PromoCard.test.tsx`.
- The agent stream hook `useAgentChat` already exposes `onDataChange` (per data-tool) and `onStreamEnd` (once per turn). We use `onDataChange` for storefront query invalidation.
- The dashboard `['storefront']` query (`fetchStorefront`) returns the effective merged storefront incl. `theme.resolvedFonts`, `hasDraft`, `draftUpdatedAt`, reading the DB directly (no token cache).
- Manual Settings-tab editors already call `updateStorefront(...)` then `invalidateQueries(['storefront'])`, so they flow through the same push effect for free.

---

## Task 1: ConfirmStrip no-count "Unpublished changes" label

**Files:**
- Modify: `src/hooks/engine-adapter.ts:40-45`
- Modify: `src/components/dashboard/ConfirmStrip.tsx:1-28`
- Modify: `src/components/dashboard/CommandBar.tsx:158-169`
- Test: `src/components/dashboard/ConfirmStrip.test.tsx` (create)

- [ ] **Step 1: Write the failing test**

Create `src/components/dashboard/ConfirmStrip.test.tsx`:

```tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ConfirmStrip } from './ConfirmStrip'

describe('ConfirmStrip', () => {
  it('shows the change count by default', () => {
    render(<ConfirmStrip count={2} onConfirm={vi.fn()} onDiscard={vi.fn()} />)
    expect(screen.getByText('2 changes ready')).toBeTruthy()
  })

  it('shows a custom summary instead of the count when provided', () => {
    render(
      <ConfirmStrip
        count={1}
        summary="Unpublished changes"
        label="Publish"
        onConfirm={vi.fn()}
        onDiscard={vi.fn()}
      />,
    )
    expect(screen.getByText('Unpublished changes')).toBeTruthy()
    expect(screen.queryByText(/change(s)? ready/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Publish' })).toBeTruthy()
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/components/dashboard/ConfirmStrip.test.tsx`
Expected: FAIL — second test fails because `summary` isn't a prop yet and "Unpublished changes" isn't rendered.

- [ ] **Step 3: Add `summary` to the ConfirmStrip props and render**

In `src/components/dashboard/ConfirmStrip.tsx`, add `summary` to `Props` (after `label`):

```tsx
interface Props {
  count: number
  busy?: boolean
  /** Commit-button verb. Default 'Confirm'. */
  label?: string
  /** Replaces the "N changes ready" text when set (e.g. "Unpublished changes"). */
  summary?: string
  /** Optional subtitle shown next to the count (e.g. audience size). */
  detail?: string
  onConfirm: () => void
  onDiscard: () => void
}
```

Update the signature and the count `<span>`:

```tsx
export function ConfirmStrip({ count, busy, label = 'Confirm', summary, detail, onConfirm, onDiscard }: Props) {
  if (count <= 0) return null
  const busyLabel = `${label.replace(/e$/, '')}ing…`
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg bg-[var(--color-primary)] px-3 py-2 text-white shadow-lg">
      <span className="text-xs font-medium">
        {summary ?? `${count} change${count === 1 ? '' : 's'} ready`}
        {detail && <><span className="mx-1 font-normal text-white/80">·</span><span className="font-normal text-white/80">{detail}</span></>}
      </span>
```

(Leave the rest of the component unchanged.)

- [ ] **Step 4: Add `commitSummary` to the EngineAdapter interface**

In `src/hooks/engine-adapter.ts`, add after `commitLabel`:

```tsx
  /** Commit-button verb. Defaults to 'Confirm' in ConfirmStrip. */
  commitLabel?: string
  /** Replaces the strip's "N changes ready" text (e.g. "Unpublished changes"). */
  commitSummary?: string
  /** Optional subtitle next to the count, e.g. "to 1,240 subscribers". */
  commitDetail?: string
```

- [ ] **Step 5: Forward it from CommandBar**

In `src/components/dashboard/CommandBar.tsx`, the `<ConfirmStrip>` call (around line 160), add the `summary` prop:

```tsx
              <ConfirmStrip
                count={pendingCount}
                busy={engine.busy}
                label={engine.commitLabel}
                summary={engine.commitSummary}
                detail={engine.commitDetail}
                onConfirm={engine.confirm}
                onDiscard={engine.discard}
              />
```

- [ ] **Step 6: Run test to verify it passes**

Run: `npx vitest run src/components/dashboard/ConfirmStrip.test.tsx`
Expected: PASS (both tests).

- [ ] **Step 7: Commit**

```bash
git add src/components/dashboard/ConfirmStrip.tsx src/components/dashboard/ConfirmStrip.test.tsx src/hooks/engine-adapter.ts src/components/dashboard/CommandBar.tsx
git commit -m "feat(commandbar): ConfirmStrip supports a no-count summary label"
```

---

## Task 2: Preview bridge helpers (courier-web side)

**Files:**
- Create: `src/lib/preview-bridge.ts`
- Test: `src/lib/preview-bridge.test.ts`

- [ ] **Step 1: Write the failing test**

Create `src/lib/preview-bridge.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import {
  PREVIEW_READY,
  storefrontPreviewContent,
  isPreviewReadyMessage,
} from './preview-bridge'
import type { Storefront } from './api'

const sf: Storefront = {
  id: 's1',
  subdomain: 'acme',
  theme: { primaryColor: '#111' },
  sections: [{ id: 'hero', type: 'hero', props: {} }],
  header: { logoUrl: 'x' } as unknown as Storefront['header'],
  footer: { text: 'y' } as unknown as Storefront['footer'],
  seoTitle: 'T',
  seoDescription: 'D',
  faviconUrl: 'f',
  isLive: true,
  hasDraft: true,
}

describe('storefrontPreviewContent', () => {
  it('picks only the content fields', () => {
    expect(storefrontPreviewContent(sf)).toEqual({
      theme: sf.theme,
      sections: sf.sections,
      header: sf.header,
      footer: sf.footer,
      seoTitle: 'T',
      seoDescription: 'D',
      faviconUrl: 'f',
    })
  })
})

describe('isPreviewReadyMessage', () => {
  const ev = (origin: string, data: unknown) => ({ origin, data }) as MessageEvent
  it('accepts a ready message from the expected origin', () => {
    expect(isPreviewReadyMessage(ev('https://acme.example', { type: PREVIEW_READY }), 'https://acme.example')).toBe(true)
  })
  it('rejects a mismatched origin', () => {
    expect(isPreviewReadyMessage(ev('https://evil.example', { type: PREVIEW_READY }), 'https://acme.example')).toBe(false)
  })
  it('rejects when the expected origin is null', () => {
    expect(isPreviewReadyMessage(ev('https://acme.example', { type: PREVIEW_READY }), null)).toBe(false)
  })
  it('rejects the wrong message type', () => {
    expect(isPreviewReadyMessage(ev('https://acme.example', { type: 'other' }), 'https://acme.example')).toBe(false)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/preview-bridge.test.ts`
Expected: FAIL — module `./preview-bridge` does not exist.

- [ ] **Step 3: Create the module**

Create `src/lib/preview-bridge.ts`:

```ts
import type { Storefront } from './api'

/** iframe → dashboard: "I'm mounted and listening, push me the current draft." */
export const PREVIEW_READY = 'storefront:preview-ready'
/** dashboard → iframe: here is the latest draft content to render. */
export const PREVIEW_UPDATE = 'storefront:preview-update'

export interface StorefrontPreviewContent {
  theme?: Storefront['theme']
  sections?: Storefront['sections']
  header?: Storefront['header']
  footer?: Storefront['footer']
  seoTitle?: Storefront['seoTitle']
  seoDescription?: Storefront['seoDescription']
  faviconUrl?: Storefront['faviconUrl']
}

/** The subset of the storefront the preview iframe renders. */
export function storefrontPreviewContent(sf: Storefront): StorefrontPreviewContent {
  return {
    theme: sf.theme,
    sections: sf.sections,
    header: sf.header,
    footer: sf.footer,
    seoTitle: sf.seoTitle,
    seoDescription: sf.seoDescription,
    faviconUrl: sf.faviconUrl,
  }
}

/** True only for a well-formed ready handshake from the expected storefront origin. */
export function isPreviewReadyMessage(e: MessageEvent, expectedOrigin: string | null): boolean {
  if (!expectedOrigin || e.origin !== expectedOrigin) return false
  const data = e.data as { type?: unknown } | null
  return typeof data === 'object' && data !== null && data.type === PREVIEW_READY
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/preview-bridge.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/preview-bridge.ts src/lib/preview-bridge.test.ts
git commit -m "feat(storefront): add preview-bridge postMessage helpers (dashboard side)"
```

---

## Task 3: `useStorefrontEngine` adapter

**Files:**
- Create: `src/hooks/use-storefront-engine.ts`
- Test: `src/hooks/use-storefront-engine.test.tsx`

- [ ] **Step 1: Write the failing test**

Create `src/hooks/use-storefront-engine.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

const publishStorefront = vi.fn()
const discardStorefrontDraft = vi.fn()

vi.mock('#/lib/api', () => ({
  publishStorefront: (...a: unknown[]) => publishStorefront(...a),
  discardStorefrontDraft: (...a: unknown[]) => discardStorefrontDraft(...a),
}))
vi.mock('@clerk/react', () => ({
  useAuth: () => ({ getToken: async () => 'test-token' }),
}))
vi.mock('./use-agent-chat', () => ({
  useAgentChat: () => ({
    messages: [],
    streamingBlocks: [],
    isStreaming: false,
    error: null,
    sendMessage: vi.fn(),
  }),
}))

import { useStorefrontEngine, storefrontPendingChanges } from './use-storefront-engine'

function wrapper({ children }: { children: ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>
}

describe('storefrontPendingChanges', () => {
  it('is empty with no draft', () => {
    expect(storefrontPendingChanges(false)).toEqual([])
  })
  it('has one entry when a draft exists', () => {
    expect(storefrontPendingChanges(true)).toEqual([
      { id: 'storefront-draft', label: 'Unpublished changes' },
    ])
  })
})

describe('useStorefrontEngine', () => {
  beforeEach(() => {
    publishStorefront.mockReset().mockResolvedValue({})
    discardStorefrontDraft.mockReset().mockResolvedValue({})
  })

  it('exposes the publish commit surface and draft pending change', () => {
    const { result } = renderHook(() => useStorefrontEngine({ hasDraft: true, context: 'ctx' }), { wrapper })
    expect(result.current.commitLabel).toBe('Publish')
    expect(result.current.commitSummary).toBe('Unpublished changes')
    expect(result.current.expandable).toBe(true)
    expect(result.current.capabilities.attachments).toBe(true)
    expect(result.current.pendingChanges).toHaveLength(1)
  })

  it('confirm() publishes the draft', async () => {
    const { result } = renderHook(() => useStorefrontEngine({ hasDraft: true, context: 'ctx' }), { wrapper })
    act(() => result.current.confirm())
    await waitFor(() => expect(publishStorefront).toHaveBeenCalledWith('test-token'))
  })

  it('discard() drops the draft', async () => {
    const { result } = renderHook(() => useStorefrontEngine({ hasDraft: true, context: 'ctx' }), { wrapper })
    act(() => result.current.discard())
    await waitFor(() => expect(discardStorefrontDraft).toHaveBeenCalledWith('test-token'))
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/hooks/use-storefront-engine.test.tsx`
Expected: FAIL — module `./use-storefront-engine` does not exist.

- [ ] **Step 3: Create the adapter**

Create `src/hooks/use-storefront-engine.ts`:

```tsx
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@clerk/react'
import { useAgentChat } from './use-agent-chat'
import { blocksToReplyText, messagesToThread } from './engine-adapter'
import { publishStorefront, discardStorefrontDraft } from '#/lib/api'
import type { Attachment, EngineAdapter, PendingChange } from './engine-adapter'

interface Options {
  /** From the ['storefront'] query — drives confirm-strip visibility. */
  hasDraft: boolean
  /** Prepended agent context (system framing). */
  context: string
}

/** One synthetic pending entry when an unpublished draft exists; none otherwise. */
export function storefrontPendingChanges(hasDraft: boolean): PendingChange[] {
  return hasDraft ? [{ id: 'storefront-draft', label: 'Unpublished changes' }] : []
}

/**
 * Agentic engine for the storefront page. Reuses use-agent-chat for the thread,
 * but maps the commit ritual onto the existing draft/publish endpoints instead
 * of a change-set: Confirm = Publish, Discard = drop the draft. The draft is the
 * not-live state, so nothing new is staged server-side (see the phase-3 design).
 */
export function useStorefrontEngine({ hasDraft, context }: Options): EngineAdapter {
  const { getToken } = useAuth()
  const queryClient = useQueryClient()

  const { messages, streamingBlocks, isStreaming, error, sendMessage } = useAgentChat({
    agentType: 'storefront',
    // Per-tool: refresh the storefront + assets queries. The page's push effect
    // watches ['storefront'] and forwards the new draft into the preview iframe.
    onDataChange: () => {
      queryClient.invalidateQueries({ queryKey: ['storefront'] })
      queryClient.invalidateQueries({ queryKey: ['storefront-assets'] })
    },
  })

  const publish = useMutation({
    mutationFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return publishStorefront(token)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['storefront'] }),
  })

  const discardDraft = useMutation({
    mutationFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return discardStorefrontDraft(token)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['storefront'] }),
  })

  const submit = (text: string, attachments?: Attachment[]) => {
    const lines = (attachments ?? []).map((a) => `[Attached ${a.kind}: ${a.filename} — ${a.url}]`)
    const final = lines.length === 0 ? text : text ? `${text}\n\n${lines.join('\n')}` : lines.join('\n')
    sendMessage(final, context)
  }

  return {
    submit,
    status: isStreaming ? 'working' : 'idle',
    replyText: blocksToReplyText(streamingBlocks),
    threadMessages: messagesToThread(messages),
    pendingChanges: storefrontPendingChanges(hasDraft),
    error,
    confirm: () => void publish.mutate(),
    discard: () => void discardDraft.mutate(),
    busy: publish.isPending || discardDraft.isPending,
    expandable: true,
    capabilities: { attachments: true },
    commitLabel: 'Publish',
    commitSummary: 'Unpublished changes',
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/hooks/use-storefront-engine.test.tsx`
Expected: PASS (all five tests).

- [ ] **Step 5: Commit**

```bash
git add src/hooks/use-storefront-engine.ts src/hooks/use-storefront-engine.test.tsx
git commit -m "feat(storefront): add useStorefrontEngine (confirm = publish)"
```

---

## Task 4: Make header/footer agent edits refresh the preview

The agent's `UpdateStorefrontHeader`/`UpdateStorefrontFooter` tools currently aren't in `DATA_TOOL_NAMES`, so they don't fire `onDataChange` → the preview wouldn't update after a header/footer change. Add them.

**Files:**
- Modify: `src/hooks/use-agent-chat.ts:11-22`
- Test: `src/hooks/use-agent-chat.test.ts` (create)

- [ ] **Step 1: Export `isDataTool` for testing**

In `src/hooks/use-agent-chat.ts`, change the `isDataTool` declaration to be exported:

```tsx
/** A tool is data-modifying if it's a direct-write tool or any staged (Stage*) tool. */
export function isDataTool(name: string): boolean {
  return DATA_TOOL_NAMES.has(name) || name.startsWith('Stage')
}
```

- [ ] **Step 2: Write the failing test**

Create `src/hooks/use-agent-chat.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { isDataTool } from './use-agent-chat'

describe('isDataTool', () => {
  it('treats storefront header/footer tools as data-modifying', () => {
    expect(isDataTool('UpdateStorefrontHeader')).toBe(true)
    expect(isDataTool('UpdateStorefrontFooter')).toBe(true)
  })
  it('still treats UpdateStorefront and Stage* as data-modifying', () => {
    expect(isDataTool('UpdateStorefront')).toBe(true)
    expect(isDataTool('StageCreateMenuItem')).toBe(true)
  })
  it('ignores read tools', () => {
    expect(isDataTool('GetStorefront')).toBe(false)
  })
})
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run src/hooks/use-agent-chat.test.ts`
Expected: FAIL — `UpdateStorefrontHeader`/`UpdateStorefrontFooter` are not in the set.

- [ ] **Step 4: Add the two tool names**

In `src/hooks/use-agent-chat.ts`, extend `DATA_TOOL_NAMES`:

```tsx
const DATA_TOOL_NAMES = new Set([
  'CreateMenuCategory', 'UpdateMenuCategory', 'DeleteMenuCategory',
  'CreateMenuItem', 'UpdateMenuItem', 'AssignItemToCategories',
  'CreateModifierGroup', 'UpdateModifierGroup',
  'AddModifier', 'UpdateModifier', 'AttachModifierGroupToItems',
  'UpdateRestaurant', 'SetOperatingHours',
  'UpdateStorefront', 'UpdateStorefrontHeader', 'UpdateStorefrontFooter',
])
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run src/hooks/use-agent-chat.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/hooks/use-agent-chat.ts src/hooks/use-agent-chat.test.ts
git commit -m "fix(agent): treat storefront header/footer tools as data-modifying"
```

---

## Task 5: storefront-web preview bridge + minimal Vitest setup

**Files:**
- Modify: `package.json` (add `vitest` devDep + `test` script)
- Create: `vitest.config.ts`
- Create: `src/lib/preview-bridge.ts`
- Create: `src/lib/preview-bridge.test.ts`
- Modify: `.env.example`

- [ ] **Step 1: Add Vitest to storefront-web**

Run (from `storefront-web`):

```bash
yarn add -D vitest
```

(Use yarn — this repo uses yarn; do not run npm.)

Add a `test` script to `package.json` `scripts`:

```json
    "test": "vitest run"
```

- [ ] **Step 2: Create `vitest.config.ts`**

Create `storefront-web/vitest.config.ts`:

```ts
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: { '#': new URL('./src', import.meta.url).pathname },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
```

- [ ] **Step 3: Write the failing test**

Create `storefront-web/src/lib/preview-bridge.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { PREVIEW_UPDATE, parsePreviewUpdate } from './preview-bridge'

const ev = (origin: string, data: unknown) => ({ origin, data }) as MessageEvent
const ORIGIN = 'https://dash.example'

describe('parsePreviewUpdate', () => {
  it('returns the storefront content from a valid message', () => {
    const content = { theme: { primaryColor: '#111' }, sections: [] }
    expect(parsePreviewUpdate(ev(ORIGIN, { type: PREVIEW_UPDATE, storefront: content }), ORIGIN)).toEqual(content)
  })
  it('rejects a mismatched origin', () => {
    expect(parsePreviewUpdate(ev('https://evil.example', { type: PREVIEW_UPDATE, storefront: {} }), ORIGIN)).toBeNull()
  })
  it('rejects an empty expected origin', () => {
    expect(parsePreviewUpdate(ev(ORIGIN, { type: PREVIEW_UPDATE, storefront: {} }), '')).toBeNull()
  })
  it('rejects the wrong message type', () => {
    expect(parsePreviewUpdate(ev(ORIGIN, { type: 'other', storefront: {} }), ORIGIN)).toBeNull()
  })
  it('rejects a missing storefront payload', () => {
    expect(parsePreviewUpdate(ev(ORIGIN, { type: PREVIEW_UPDATE }), ORIGIN)).toBeNull()
  })
})
```

- [ ] **Step 4: Run test to verify it fails**

Run: `npx vitest run src/lib/preview-bridge.test.ts`
Expected: FAIL — module `./preview-bridge` does not exist.

- [ ] **Step 5: Create the module**

Create `storefront-web/src/lib/preview-bridge.ts`:

```ts
import { useEffect, useState } from 'react'
import type { Storefront, StorefrontResponse } from './api'

/** iframe → dashboard handshake. */
export const PREVIEW_READY = 'storefront:preview-ready'
/** dashboard → iframe content push. */
export const PREVIEW_UPDATE = 'storefront:preview-update'

export type StorefrontPreviewContent = Partial<
  Pick<Storefront, 'theme' | 'sections' | 'header' | 'footer' | 'seoTitle' | 'seoDescription' | 'faviconUrl'>
>

/** Validate origin + shape; return the pushed content or null. */
export function parsePreviewUpdate(e: MessageEvent, expectedOrigin: string): StorefrontPreviewContent | null {
  if (!expectedOrigin || e.origin !== expectedOrigin) return null
  const data = e.data as { type?: unknown; storefront?: unknown } | null
  if (typeof data !== 'object' || data === null || data.type !== PREVIEW_UPDATE) return null
  if (typeof data.storefront !== 'object' || data.storefront === null) return null
  return data.storefront as StorefrontPreviewContent
}

/**
 * Render data that starts from the token-fetched payload, then live-updates from
 * dashboard postMessage pushes. Posts a ready handshake on mount so the dashboard
 * forwards current state without racing the listener. The iframe never reloads.
 */
export function useLivePreview(initial: StorefrontResponse): StorefrontResponse {
  const [data, setData] = useState(initial)

  // Re-sync if the token-fetched payload changes (e.g. new token / remount).
  useEffect(() => setData(initial), [initial])

  useEffect(() => {
    const expected = import.meta.env.VITE_DASHBOARD_ORIGIN ?? ''
    const onMessage = (e: MessageEvent) => {
      const content = parsePreviewUpdate(e, expected)
      if (!content) return
      setData((prev) => ({ ...prev, storefront: { ...prev.storefront, ...content } }))
    }
    window.addEventListener('message', onMessage)
    window.parent?.postMessage({ type: PREVIEW_READY }, expected || '*')
    return () => window.removeEventListener('message', onMessage)
  }, [])

  return data
}
```

- [ ] **Step 6: Run test to verify it passes**

Run: `npx vitest run src/lib/preview-bridge.test.ts`
Expected: PASS.

- [ ] **Step 7: Document the new env var**

In `storefront-web/.env.example`, append:

```
# Origin of the operator dashboard (courier-web). The /preview route only accepts
# live-preview postMessage pushes from this origin. Defaults to nothing (pushes
# ignored) if unset. Local dev: http://localhost:3000
VITE_DASHBOARD_ORIGIN=http://localhost:3000
```

- [ ] **Step 8: Commit**

```bash
git add package.json vitest.config.ts src/lib/preview-bridge.ts src/lib/preview-bridge.test.ts .env.example
git commit -m "feat(storefront-web): live-preview postMessage bridge + vitest"
```

---

## Task 6: Wire `/preview` through `useLivePreview` (storefront-web)

**Files:**
- Modify: `src/routes/preview.tsx:38-42`

- [ ] **Step 1: Use the live hook in PreviewPage**

In `storefront-web/src/routes/preview.tsx`, add the import and route the data through `useLivePreview`:

```tsx
import { createFileRoute } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { queryOptions } from '@tanstack/react-query';
import { fetchStorefrontPreview } from '#/lib/api';
import { StorefrontView } from '#/components/storefront/StorefrontView';
import { useLivePreview } from '#/lib/preview-bridge';
```

Replace `PreviewPage`:

```tsx
function PreviewPage() {
  const { token } = Route.useSearch();
  const { data } = useSuspenseQuery(previewQuery(token));
  const live = useLivePreview(data);
  return <StorefrontView data={live} previewMode />;
}
```

Leave the `previewQuery`, route definition, and the `v?` search param as-is (the dashboard no longer bumps `v`, but keeping the optional param avoids a validateSearch change and stays backward-compatible).

- [ ] **Step 2: Verify the app type-checks and builds**

Run (from `storefront-web`): `yarn build`
Expected: build succeeds (TypeScript passes). If `VITE_DASHBOARD_ORIGIN` typing errors on `import.meta.env`, it is untyped-but-allowed (`import.meta.env` is `Record<string, string>`-ish via Vite); no change needed.

- [ ] **Step 3: Commit**

```bash
git commit -am "feat(storefront-web): render /preview through live postMessage updates"
```

---

## Task 7: Migrate the storefront dashboard page onto CommandBar (courier-web)

This is the integration task: remove the sidebar + DraftBanner + iframe-reload machinery, mount `CommandBar`, and push draft content into the iframe. Verified by browser dogfood (no unit test — it's wiring of already-tested units).

**Files:**
- Modify: `src/routes/dashboard/storefront.tsx`

- [ ] **Step 1: Update imports**

In `src/routes/dashboard/storefront.tsx`, replace the top imports block. Remove `publishStorefront`, `discardStorefrontDraft`, and the `AgentChat` import; add `useEffect`/`useRef`, `CommandBar`, `useStorefrontEngine`, and the preview-bridge helpers:

```tsx
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '@clerk/react'
import {
  fetchStorefront,
  fetchMyRestaurants,
  updateStorefront,
  mintStorefrontPreviewToken,
} from '#/lib/api'
import type {
  Storefront,
  StorefrontSection,
  StorefrontTheme,
  StorefrontAsset,
  StorefrontAssetKind,
  StorefrontColorPayload,
  ResolvedFont,
} from '#/lib/api'
import { useIsOperator } from '#/lib/auth'
import { CommandBar } from '#/components/dashboard/CommandBar'
import { useStorefrontEngine } from '#/hooks/use-storefront-engine'
import { PREVIEW_UPDATE, storefrontPreviewContent, isPreviewReadyMessage } from '#/lib/preview-bridge'
import { ImagePicker } from '#/components/ImagePicker'
import { AssetLibrary } from '#/components/storefront/AssetLibrary'
import { IngestRunner } from '#/components/storefront/IngestRunner'
import { SectionComposer } from '#/components/storefront/SectionComposer'
import { HeaderEditor } from '#/components/storefront/HeaderEditor'
import { FooterEditor } from '#/components/storefront/FooterEditor'
import { AssetPickerModal } from '#/components/storefront/AssetPickerModal'
import { FontCatalogModal } from '#/components/storefront/FontCatalogModal'
import { RequiresAdmin } from '#/components/RequiresAdmin'
```

- [ ] **Step 2: Replace the `STOREFRONT_PROMPTS` constant**

`CommandBar` has no idle-suggestions surface, so drop the prompts. Keep `STOREFRONT_CONTEXT`. Delete these lines:

```tsx
const STOREFRONT_PROMPTS = [
  'Add a summer drinks section',
  'Rewrite the hero copy',
  'Update the footer with our Instagram',
]
```

- [ ] **Step 3: Replace state + handlers in `StorefrontSection`**

Replace the state declarations and the publish/discard/stream handlers (the block from `const [tab...]` through `handleDiscard`) with the version below. This removes `previewVersion`, `publishing`, `discarding`, `handleStreamEnd`, `handlePublish`, `handleDiscard`, and adds the engine, the iframe ref, the ready flag, and the push effect:

```tsx
  const { getToken } = useAuth()
  const queryClient = useQueryClient()
  const isOperator = useIsOperator()
  const [tab, setTab] = useState<'preview' | 'settings'>('preview')

  const iframeRef = useRef<HTMLIFrameElement>(null)
  const previewReadyRef = useRef(false)

  const { data: restaurants } = useQuery({
    queryKey: ['my-restaurants'],
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return fetchMyRestaurants(token)
    },
    staleTime: 5 * 60 * 1000,
  })

  const restaurant = restaurants?.[0]

  const { data: storefront, isLoading } = useQuery({
    queryKey: ['storefront'],
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return fetchStorefront(token)
    },
    staleTime: 30_000,
  })

  const { data: previewTokenData } = useQuery({
    queryKey: ['storefront-preview-token'],
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return mintStorefrontPreviewToken(token)
    },
    staleTime: 50 * 60 * 1000,
    refetchInterval: 50 * 60 * 1000,
  })

  const storefrontEngine = useStorefrontEngine({
    hasDraft: storefront?.hasDraft ?? false,
    context: STOREFRONT_CONTEXT,
  })

  const handleDataChange = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['storefront'] })
    queryClient.invalidateQueries({ queryKey: ['storefront-assets'] })
  }, [queryClient])

  const handleToggleLive = useCallback(async () => {
    const token = await getToken()
    if (!token) return
    await updateStorefront({ isLive: !storefront?.isLive }, token)
    handleDataChange()
  }, [getToken, storefront?.isLive, handleDataChange])

  const baseDomain = import.meta.env.VITE_STOREFRONT_BASE_DOMAIN || 'localhost:5174'
  const protocol = baseDomain.startsWith('localhost') ? 'http' : 'https'
  const publicHost = storefront?.customDomain
    ? storefront.customDomain
    : storefront?.subdomain
      ? `${storefront.subdomain}.${baseDomain}`
      : null
  const scheme = storefront?.customDomain ? 'https' : protocol
  const publicUrl = publicHost ? `${scheme}://${publicHost}` : null
  const storefrontOrigin = publicHost ? `${scheme}://${publicHost}` : null

  const previewUrl = useMemo(() => {
    if (!publicHost || !previewTokenData?.token) return null
    const params = new URLSearchParams({ token: previewTokenData.token })
    return `${scheme}://${publicHost}/preview?${params.toString()}`
  }, [publicHost, previewTokenData?.token, scheme])

  // Push the current draft content into the preview iframe. No reload — the
  // iframe loaded once via token and merges pushed content in place.
  const pushPreview = useCallback(() => {
    const win = iframeRef.current?.contentWindow
    if (!win || !storefront || !storefrontOrigin) return
    win.postMessage({ type: PREVIEW_UPDATE, storefront: storefrontPreviewContent(storefront) }, storefrontOrigin)
  }, [storefront, storefrontOrigin])

  // Re-push whenever the storefront content changes (agent turn, manual edit,
  // publish, or discard all invalidate ['storefront']).
  useEffect(() => {
    if (previewReadyRef.current) pushPreview()
  }, [pushPreview])

  // Handshake: when the iframe says it's listening, push current state.
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (!isPreviewReadyMessage(e, storefrontOrigin)) return
      previewReadyRef.current = true
      pushPreview()
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [storefrontOrigin, pushPreview])
```

Note: `publicUrl` is now derived without the old `protocol`-vs-`https` double-ternary; the `scheme` variable already accounts for custom domains. The `handleDataChange` is still passed to the Settings-tab pieces that expect data refresh (unchanged below).

- [ ] **Step 4: Replace the JSX return**

Replace the `return (...)` of `StorefrontSection` (the outer `<div className="flex flex-1 overflow-hidden">` block) with this — sidebar removed, DraftBanner removed, iframe given a `ref` and no `key`/`v`, bottom padding added, and `CommandBar` mounted:

```tsx
  return (
    <div className="flex flex-1 flex-col overflow-hidden bg-white">
      <div className="flex items-start justify-between border-b border-[var(--color-border)] px-6 py-5">
        <div>
          <h1 className="font-serif text-2xl font-bold text-[var(--color-primary)]">Your page</h1>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            {restaurant?.name ? `What customers see when they visit ${restaurant.name} online.` : 'What customers see when they visit you online.'}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {publicUrl && (
            <a
              href={publicUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border)] px-3 py-1.5 text-sm text-[var(--color-muted)] transition hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]"
            >
              View live page
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M14 3h7m0 0v7m0-7L10 14" />
              </svg>
            </a>
          )}
        </div>
      </div>

      <div className="flex items-center gap-4 border-b border-[var(--color-border)] px-6">
        <TabButton active={tab === 'preview'} onClick={() => setTab('preview')}>
          Preview
        </TabButton>
        <TabButton active={tab === 'settings'} onClick={() => setTab('settings')}>
          Settings
        </TabButton>
      </div>

      {tab === 'preview' ? (
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 overflow-hidden bg-[var(--color-surface)] p-4 pb-28">
            {previewUrl ? (
              <iframe
                ref={iframeRef}
                src={previewUrl}
                title="Storefront preview"
                className="h-full w-full rounded-lg border border-[var(--color-border)] bg-white shadow-sm"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-[var(--color-muted)]">
                Set up your subdomain in Settings to enable the preview.
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-6 pb-44">
          <StorefrontPanel
            storefront={storefront ?? null}
            publicUrl={publicUrl}
            onToggleLive={handleToggleLive}
            isOperator={isOperator}
          />
        </div>
      )}

      <CommandBar engine={storefrontEngine} placeholder="Describe a change to your page…" />
    </div>
  )
```

- [ ] **Step 5: Delete the now-unused `DraftBanner` and `formatRelative`**

Remove the entire `function DraftBanner({...}) { ... }` definition and the `function formatRelative(iso: string) { ... }` definition (both are no longer referenced — the confirm strip replaces the banner). Leave `TabButton`, `StorefrontPanel`, `ThemePanel`, `FontField`, and `ThemeField` intact.

- [ ] **Step 6: Type-check + run the courier-web test suite**

Run (from `courier-web`):

```bash
yarn build
npx vitest run
```

Expected: build passes (no unused-import/type errors — if `Storefront` import is now unused in the page it is still used by `StorefrontPanel`'s prop type, so keep it; remove any genuinely unused import the compiler flags). All tests pass.

- [ ] **Step 7: Commit**

```bash
git add src/routes/dashboard/storefront.tsx
git commit -m "feat(storefront): mount CommandBar, push live preview, drop sidebar"
```

---

## Task 8: End-to-end dogfood verification

No code — confirm the real flow across both apps. Use the `browse` skill (or a manual browser) per the repo's dogfooding practice.

**Setup:** run `courier-api`, `courier-web` (port 3000), and `storefront-web` (port 5174) locally. Ensure `storefront-web/.env` has `VITE_DASHBOARD_ORIGIN=http://localhost:3000`. Sign in as an operator with a storefront that has a subdomain.

- [ ] **Step 1: Preview updates on an agent turn**

Open `/dashboard/storefront`. In the CommandBar, type "Rewrite the hero headline to 'Fresh, fast, local'." Submit.
Expected: the agent runs; when the turn ends the iframe preview updates **without a reload**; the confirm strip appears above the bar reading **"Unpublished changes · Discard / Publish."**

- [ ] **Step 2: Second edit after a publish (the original flaky case)**

Click **Publish**. The strip disappears (`hasDraft` false). Now type a second change ("Make the hero background dark navy") and submit.
Expected: the preview updates again with no page reload — the previously-flaky second-draft case now works.

- [ ] **Step 3: Discard reverts the preview**

Make a change, then click **Discard**.
Expected: the preview reverts to the published content; the strip disappears.

- [ ] **Step 4: Manual Settings edit also live-updates + stages**

Switch to **Settings**, change a Theme color via the picker.
Expected: switching back to Preview shows the change, and the confirm strip is present (`hasDraft`), publishable through the bar — confirming manual edits flow through the same gesture.

- [ ] **Step 5: Thread + occlusion**

Expand the thread (▴), confirm history shows and collapses to a pristine full-width view. Confirm the bar/strip never hide the bottom of the preview or the last Settings row.

- [ ] **Step 6: Origin rejection (security check)**

Temporarily set `VITE_DASHBOARD_ORIGIN` to a wrong origin in `storefront-web/.env`, restart, and confirm pushes are ignored (preview no longer live-updates). Restore the correct value afterward.

- [ ] **Step 7: Final commit (if any env/docs tweaks were made)**

```bash
git commit -am "chore(storefront): phase-3 dogfood fixes" || echo "nothing to commit"
```

---

## Self-Review notes (for the implementer)

- **Spec coverage:** D1 commit model → Task 3; D2 adapter → Task 3; D3 no-count label → Task 1; D4 postMessage preview → Tasks 2, 5, 6, 7; D5 layout (sidebar removed, full-width, Settings intact, prompts dropped) → Task 7; header/footer refresh gap → Task 4.
- **Two-tier deviation** from the parent spec is intentional and documented in the design doc; no "apply to draft" step is built.
- **No backend changes** — confirm `confirmMenuChangeSet`-style endpoints are NOT touched; storefront reuses `publishStorefront`/`discardStorefrontDraft`.
- **Naming consistency:** `PREVIEW_READY`/`PREVIEW_UPDATE` and `storefrontPreviewContent` are defined per repo (no shared package); the wire `type` strings must match exactly across both `preview-bridge.ts` files — they do (`'storefront:preview-ready'`, `'storefront:preview-update'`).
- **Known limitation:** restaurant/menu changes mid-session aren't pushed (only storefront content). A manual reload re-fetches. Documented in the design doc.
