# Command Bar Stage 2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Generalize `CommandBar` into an engine-agnostic shell, migrate the menu to an agentic adapter, reskin promos/loyalty/newsletters onto the bar with in-view pending proposals, and harden the two server reliability gaps (authoritative model per agentType + structured-output validation on the money composers).

**Architecture:** `CommandBar` becomes a pure shell driven by an injected `EngineAdapter`. Two adapters implement it: `useAgenticEngine` (wraps `use-agent-chat` + `use-menu-change-set`) and `useOneShotEngine` (wraps the existing composer hooks). Pure mapping helpers are unit-tested; the shell and adapters are tested with stub engines / `renderHook`; page reskins are verified manually (this codebase has no page-level test harness — the menu pilot was live-verified). Backend fixes live in `courier-api` and are unit-tested against the existing `*.spec.ts` patterns.

**Tech Stack:** React 19 + TanStack Router/Query, Tailwind (CSS vars), Vitest + @testing-library/react + jsdom (frontend). NestJS + Jest, OpenRouter (backend). Path alias `#/` → `courier-web/src/`.

**Spec:** [2026-06-03-command-bar-stage2-one-shot-pages-design.md](./2026-06-03-command-bar-stage2-one-shot-pages-design.md)

**Conventions:**
- All frontend paths are under `courier-web/`. All backend paths under `courier-api/`.
- Run a single frontend test file: `cd courier-web && yarn test <path>` (script is `vitest run`).
- Run a single backend test file: `cd courier-api && yarn test <path>`.
- Commit after each task. Branch off `main` first (see Task 0).
- **Never run `npm install`** — this repo uses yarn.

---

## File structure

**New files (frontend):**
- `src/hooks/engine-adapter.ts` — the `EngineAdapter` interface, shared types, and pure mapping helpers.
- `src/hooks/engine-adapter.test.ts` — tests for the pure helpers.
- `src/hooks/use-agentic-engine.ts` — agentic adapter (menu).
- `src/hooks/use-one-shot-engine.ts` — one-shot adapter (composers).
- `src/hooks/use-one-shot-engine.test.tsx` — tests for the one-shot adapter.
- `src/components/dashboard/CommandBar.test.tsx` — shell tests with a stub engine.
- `src/components/dashboard/LoyaltyDraftCard.tsx` — extracted from `LoyaltyComposer.tsx`, gains `pending`.
- `src/components/dashboard/NewsletterPreviewCard.tsx` — extracted from `NewsletterComposer.tsx`, gains `pending`.

**Modified files (frontend):**
- `src/components/dashboard/ConfirmStrip.tsx` (+ `.test.tsx`) — add `label`/`detail`.
- `src/components/dashboard/CommandBar.tsx` — consume `engine` prop.
- `src/components/dashboard/PromoCard.tsx` — add `pending` prop.
- `src/routes/dashboard/menu.tsx` — wire `useAgenticEngine`.
- `src/routes/dashboard/promos.tsx` — reskin onto bar.
- `src/routes/dashboard/loyalty.tsx` — reskin onto bar.
- `src/routes/dashboard/newsletters.tsx` — reskin onto bar.

**Retired (frontend):** `PromoComposer.tsx`, `LoyaltyComposer.tsx`, `NewsletterComposer.tsx` (panels replaced by bar + in-view card). The `AdvancedAgentDrawer` in `promos.tsx` is deleted.

**Modified files (backend):**
- `src/agent/composer-model.ts` — add `AGENT_MODEL` + `modelForAgentType`.
- `src/agent/agent.service.ts` (+ `agent.service.spec.ts`) — derive model server-side.
- `src/coupons/coupon-composer.service.ts` (+ spec) — `validateDraft`.
- `src/loyalty/loyalty-composer.service.ts` (+ spec) — `validateDraft`.

---

## Task 0: Branch

- [ ] **Step 1: Create the working branch in both repos**

```bash
cd /Users/vkurup/Desktop/courier/courier-web && git checkout main && git pull && git checkout -b command-bar-stage2
cd /Users/vkurup/Desktop/courier/courier-api && git checkout main && git pull && git checkout -b command-bar-stage2
```

Expected: both repos on `command-bar-stage2`.

---

## Phase 1 — Engine-adapter foundation + menu migration

### Task 1: `EngineAdapter` interface + pure mapping helpers

**Files:**
- Create: `src/hooks/engine-adapter.ts`
- Test: `src/hooks/engine-adapter.test.ts`

The agentic adapter must turn `use-agent-chat` state (`AgentMessage[]`, `StreamingBlock[]`) and `MenuChangeOp[]` into the adapter shape. Extract those transforms as pure functions so they're testable without React.

- [ ] **Step 1: Write the failing test**

```ts
// src/hooks/engine-adapter.test.ts
import { describe, it, expect } from 'vitest'
import { opsToPendingChanges, blocksToReplyText, messagesToThread } from './engine-adapter'
import type { MenuChangeOp } from '#/lib/api'
import type { AgentMessage, StreamingBlock } from './use-agent-chat'

describe('opsToPendingChanges', () => {
  it('maps each op to id+label using opId and summary', () => {
    const ops: MenuChangeOp[] = [
      { opId: 'a', type: 'addModifier', args: {}, summary: 'Add category Drinks' },
      { opId: 'b', type: 'updateModifier', args: {}, summary: 'Add Cola $3' },
    ]
    expect(opsToPendingChanges(ops)).toEqual([
      { id: 'a', label: 'Add category Drinks' },
      { id: 'b', label: 'Add Cola $3' },
    ])
  })
  it('returns [] for null/empty', () => {
    expect(opsToPendingChanges(null)).toEqual([])
    expect(opsToPendingChanges([])).toEqual([])
  })
})

describe('blocksToReplyText', () => {
  it('concatenates text blocks and ignores tool calls', () => {
    const blocks: StreamingBlock[] = [
      { type: 'text', content: 'Adding ' },
      { type: 'tool_call', toolCall: { id: '1', name: 'StageItem', args: {}, status: 'running' } },
      { type: 'text', content: 'Margherita' },
    ]
    expect(blocksToReplyText(blocks)).toBe('Adding Margherita')
  })
  it('returns null when there is no text', () => {
    expect(blocksToReplyText([])).toBeNull()
    expect(blocksToReplyText([{ type: 'tool_call', toolCall: { id: '1', name: 'X', args: {}, status: 'done' } }])).toBeNull()
  })
})

describe('messagesToThread', () => {
  it('keeps user messages and assistant messages with content, drops tool/empty', () => {
    const msgs: AgentMessage[] = [
      { role: 'user', content: 'add cola' },
      { role: 'assistant', content: 'Done.' },
      { role: 'assistant', content: '' },
      { role: 'tool', content: '{"ok":true}', toolName: 'StageItem' },
    ]
    expect(messagesToThread(msgs)).toEqual([
      { role: 'user', content: 'add cola' },
      { role: 'assistant', content: 'Done.' },
    ])
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd courier-web && yarn test src/hooks/engine-adapter.test.ts`
Expected: FAIL — `engine-adapter` has no such exports.

- [ ] **Step 3: Write the implementation**

```ts
// src/hooks/engine-adapter.ts
import type { MenuChangeOp } from '#/lib/api'
import type { AgentMessage, StreamingBlock } from './use-agent-chat'

export interface Attachment {
  url: string
  kind: 'pdf' | 'image'
  filename: string
}

export interface ThreadMessage {
  role: 'user' | 'assistant'
  content: string
}

export interface PendingChange {
  id: string
  label: string
  summary?: string
}

/**
 * The single interface CommandBar renders against. Both engine families
 * (agentic, one-shot) implement it; the bar never knows which is behind it.
 */
export interface EngineAdapter {
  submit: (text: string, attachments?: Attachment[]) => void
  status: 'idle' | 'working'
  /** Streaming assistant text — agentic only; null for one-shot. */
  replyText: string | null
  /** Conversation history — [] for one-shot. */
  threadMessages: ThreadMessage[]
  /** Staged proposals; drives the confirm strip count and (per page) in-view cards. */
  pendingChanges: PendingChange[]
  error: string | null
  confirm: () => void
  discard: () => void
  /** True mid confirm/discard (or mid-compose) — disables the strip. */
  busy: boolean
  /** Whether the thread expand affordance is offered. */
  expandable: boolean
  capabilities: { attachments: boolean }
  /** Commit-button verb. Defaults to 'Confirm' in ConfirmStrip. */
  commitLabel?: string
  /** Optional subtitle next to the count, e.g. "to 1,240 subscribers". */
  commitDetail?: string
}

export function opsToPendingChanges(ops: MenuChangeOp[] | null | undefined): PendingChange[] {
  return (ops ?? []).map((op) => ({ id: op.opId, label: op.summary }))
}

export function blocksToReplyText(blocks: StreamingBlock[]): string | null {
  const text = blocks
    .filter((b): b is Extract<StreamingBlock, { type: 'text' }> => b.type === 'text')
    .map((b) => b.content)
    .join('')
  return text.length > 0 ? text : null
}

export function messagesToThread(messages: AgentMessage[]): ThreadMessage[] {
  return messages
    .filter((m) => m.role === 'user' || (m.role === 'assistant' && m.content))
    .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content }))
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `cd courier-web && yarn test src/hooks/engine-adapter.test.ts`
Expected: PASS (all 6 assertions).

- [ ] **Step 5: Commit**

```bash
cd courier-web && git add src/hooks/engine-adapter.ts src/hooks/engine-adapter.test.ts
git commit -m "feat(web): EngineAdapter interface + pure mapping helpers"
```

---

### Task 2: ConfirmStrip — `label` + `detail` props

**Files:**
- Modify: `src/components/dashboard/ConfirmStrip.tsx`
- Test: `src/components/dashboard/ConfirmStrip.test.tsx`

- [ ] **Step 1: Add failing tests** (append inside the existing `describe`)

```tsx
  it('uses a custom label and busy verb', () => {
    render(<ConfirmStrip count={1} label="Send" busy onConfirm={() => {}} onDiscard={() => {}} />);
    expect(screen.getByRole('button', { name: 'Sending…' })).toHaveProperty('disabled', true);
  });

  it('renders a detail subtitle when provided', () => {
    render(<ConfirmStrip count={1} detail="to 1,240 subscribers" onConfirm={() => {}} onDiscard={() => {}} />);
    expect(screen.getByText('to 1,240 subscribers')).toBeTruthy();
  });
```

- [ ] **Step 2: Run to verify failure**

Run: `cd courier-web && yarn test src/components/dashboard/ConfirmStrip.test.tsx`
Expected: FAIL — `label`/`detail` not supported; no "Sending…" button.

- [ ] **Step 3: Implement**

Replace the whole file with:

```tsx
// src/components/dashboard/ConfirmStrip.tsx
interface Props {
  count: number
  busy?: boolean
  /** Commit-button verb. Default 'Confirm'. */
  label?: string
  /** Optional subtitle shown next to the count (e.g. audience size). */
  detail?: string
  onConfirm: () => void
  onDiscard: () => void
}

/**
 * The single, consistent commit surface: shows how many bar-driven changes are
 * staged and lets the operator apply or drop them all. Renders nothing when
 * there's nothing pending. Sits just above the CommandBar.
 */
export function ConfirmStrip({ count, busy, label = 'Confirm', detail, onConfirm, onDiscard }: Props) {
  if (count <= 0) return null
  const busyLabel = `${label.replace(/e$/, '')}ing…`
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg bg-[var(--color-primary)] px-3 py-2 text-white shadow-lg">
      <span className="text-xs font-medium">
        {count} change{count === 1 ? '' : 's'} ready
        {detail && <span className="ml-1 font-normal text-white/80">· {detail}</span>}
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
          {busy ? busyLabel : label}
        </button>
      </div>
    </div>
  )
}
```

Note: default `label='Confirm'` → `busyLabel='Confirming…'`, so the existing "disables buttons and shows progress while busy" test still passes.

- [ ] **Step 4: Run to verify pass**

Run: `cd courier-web && yarn test src/components/dashboard/ConfirmStrip.test.tsx`
Expected: PASS (all 6 tests, including the 4 originals).

- [ ] **Step 5: Commit**

```bash
cd courier-web && git add src/components/dashboard/ConfirmStrip.tsx src/components/dashboard/ConfirmStrip.test.tsx
git commit -m "feat(web): ConfirmStrip label + detail props"
```

---

### Task 3: `useAgenticEngine` adapter

**Files:**
- Create: `src/hooks/use-agentic-engine.ts`

This composes the already-tested `use-agent-chat` + `use-menu-change-set` hooks and the Task 1 pure helpers. Its wiring is verified by the menu regression (Task 5) and the bar tests (Task 4); no isolated hook test (it depends on Clerk auth + the SSE fetch, which the menu pilot already exercises live).

- [ ] **Step 1: Implement**

```ts
// src/hooks/use-agentic-engine.ts
import { useQueryClient } from '@tanstack/react-query'
import { useAgentChat } from './use-agent-chat'
import { useMenuChangeSet } from './use-menu-change-set'
import { blocksToReplyText, messagesToThread, opsToPendingChanges } from './engine-adapter'
import type { Attachment, EngineAdapter } from './engine-adapter'

interface Options {
  agentType: 'menu' | 'storefront'
  restaurantId: string
  context: string
}

/**
 * Agentic engine: text → multi-turn tool loop → staged change-set. Wraps the
 * existing agent-chat + menu-change-set hooks behind the EngineAdapter shape so
 * CommandBar stays engine-agnostic. Attachment-marker building lives here (it's
 * agentic-specific); the bar just hands raw text + attachments to submit().
 */
export function useAgenticEngine({ agentType, restaurantId, context }: Options): EngineAdapter {
  const queryClient = useQueryClient()
  const { messages, streamingBlocks, isStreaming, error, sendMessage } = useAgentChat({
    agentType,
    onStreamEnd: () => {
      queryClient.invalidateQueries({ queryKey: ['menu-change-set'] })
      queryClient.invalidateQueries({ queryKey: ['menu', restaurantId] })
    },
  })
  const { changeSet, confirm, discard, isMutating } = useMenuChangeSet(restaurantId)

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
    pendingChanges: opsToPendingChanges(changeSet?.ops),
    error,
    confirm: () => void confirm(),
    discard: () => void discard(),
    busy: isMutating,
    expandable: true,
    capabilities: { attachments: true },
  }
}
```

- [ ] **Step 2: Typecheck**

Run: `cd courier-web && yarn build`
Expected: build succeeds (no type errors). The hook isn't referenced yet; this only proves it compiles.

- [ ] **Step 3: Commit**

```bash
cd courier-web && git add src/hooks/use-agentic-engine.ts
git commit -m "feat(web): useAgenticEngine adapter (menu)"
```

---

### Task 4: Refactor `CommandBar` to consume an `EngineAdapter`

**Files:**
- Modify: `src/components/dashboard/CommandBar.tsx`
- Test: `src/components/dashboard/CommandBar.test.tsx`

- [ ] **Step 1: Write the failing shell test**

```tsx
// src/components/dashboard/CommandBar.test.tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { CommandBar } from './CommandBar'
import type { EngineAdapter } from '#/hooks/engine-adapter'

function makeEngine(overrides: Partial<EngineAdapter> = {}): EngineAdapter {
  return {
    submit: vi.fn(),
    status: 'idle',
    replyText: null,
    threadMessages: [],
    pendingChanges: [],
    error: null,
    confirm: vi.fn(),
    discard: vi.fn(),
    busy: false,
    expandable: false,
    capabilities: { attachments: false },
    ...overrides,
  }
}

describe('CommandBar', () => {
  it('forwards typed text to engine.submit on Send', () => {
    const engine = makeEngine()
    render(<CommandBar engine={engine} placeholder="type…" />)
    fireEvent.change(screen.getByPlaceholderText('type…'), { target: { value: 'add cola' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(engine.submit).toHaveBeenCalledWith('add cola', [])
  })

  it('shows the confirm strip when there are pending changes', () => {
    const engine = makeEngine({ pendingChanges: [{ id: '1', label: 'Add cola' }] })
    render(<CommandBar engine={engine} placeholder="type…" />)
    expect(screen.getByText('1 change ready')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    expect(engine.confirm).toHaveBeenCalledOnce()
  })

  it('passes commitLabel/commitDetail to the strip', () => {
    const engine = makeEngine({
      pendingChanges: [{ id: '1', label: 'newsletter' }],
      commitLabel: 'Send',
      commitDetail: 'to 12 subscribers',
    })
    render(<CommandBar engine={engine} placeholder="type…" />)
    expect(screen.getByRole('button', { name: 'Send' })).toBeTruthy()
    expect(screen.getByText('to 12 subscribers')).toBeTruthy()
  })

  it('hides the attach button when attachments are not supported', () => {
    render(<CommandBar engine={makeEngine()} placeholder="type…" />)
    expect(screen.queryByLabelText('Attach file')).toBeNull()
  })

  it('shows the attach button when attachments are supported', () => {
    render(<CommandBar engine={makeEngine({ capabilities: { attachments: true } })} placeholder="type…" />)
    expect(screen.getByLabelText('Attach file')).toBeTruthy()
  })

  it('does not offer the expand toggle when not expandable, even with thread messages', () => {
    const engine = makeEngine({ threadMessages: [{ role: 'assistant', content: 'hi' }], expandable: false })
    render(<CommandBar engine={engine} placeholder="type…" />)
    expect(screen.queryByLabelText('Expand conversation')).toBeNull()
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `cd courier-web && yarn test src/components/dashboard/CommandBar.test.tsx`
Expected: FAIL — `CommandBar` still takes `{restaurantId, context}` and references `useAuth`/hooks that aren't provided.

- [ ] **Step 3: Rewrite `CommandBar.tsx`**

Replace the entire file with the engine-driven shell. The attachment upload logic is preserved verbatim but gated on `engine.capabilities.attachments`; the thread renders from `engine.threadMessages`/`engine.replyText` gated on `engine.expandable`.

```tsx
import { useState, useRef, useEffect } from 'react'
import { useAuth } from '@clerk/react'
import ReactMarkdown from 'react-markdown'
import { ConfirmStrip } from './ConfirmStrip'
import { AssetPickerModal } from '#/components/storefront/AssetPickerModal'
import type { StorefrontAsset, StorefrontImagePayload } from '#/lib/api'
import type { Attachment, EngineAdapter } from '#/hooks/engine-adapter'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000'

interface Props {
  engine: EngineAdapter
  placeholder?: string
}

/**
 * Bottom-docked, engine-agnostic command bar. It renders an injected
 * EngineAdapter's state (status line, reply bubble, tucked thread, confirm
 * strip) and forwards user intent. The agentic engine (menu/storefront) and the
 * one-shot engine (promos/loyalty/newsletters) both implement EngineAdapter.
 *
 * Attach/gallery/paste are offered only when engine.capabilities.attachments is
 * true. The thread expand affordance is offered only when engine.expandable.
 */
export function CommandBar({ engine, placeholder }: Props) {
  const { getToken } = useAuth()
  const attachmentsEnabled = engine.capabilities.attachments
  const working = engine.status === 'working'
  const pendingCount = engine.pendingChanges.length

  const [input, setInput] = useState('')
  const [expanded, setExpanded] = useState(false)
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [attachError, setAttachError] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const threadRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const hasThread = engine.expandable && (engine.threadMessages.length > 0 || engine.replyText != null)

  useEffect(() => {
    if (expanded && threadRef.current) threadRef.current.scrollTop = threadRef.current.scrollHeight
  }, [engine.threadMessages, engine.replyText, expanded])

  const handleSend = () => {
    const text = input.trim()
    if ((!text && attachments.length === 0) || working) return
    setInput('')
    setAttachments([])
    setAttachError(null)
    if (engine.expandable) setExpanded(true)
    engine.submit(text, attachments)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  const handleAttachFile = async (file: File) => {
    setAttachError(null)
    const token = await getToken()
    if (!token) {
      setAttachError('Not signed in')
      return
    }
    const form = new FormData()
    form.append('file', file)
    setUploading(true)
    try {
      const res = await fetch(`${API_URL}/v1/uploads/menu-source`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      })
      if (!res.ok) {
        const t = await res.text()
        throw new Error(t || `Upload failed (${res.status})`)
      }
      const json = (await res.json()) as { url: string; kind: 'pdf' | 'image' }
      setAttachments((prev) => [...prev, { url: json.url, kind: json.kind, filename: file.name }])
    } catch (err) {
      setAttachError((err as Error).message)
    } finally {
      setUploading(false)
    }
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) void handleAttachFile(file)
    e.target.value = ''
  }

  const removeAttachment = (idx: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== idx))
  }

  const handlePickFromLibrary = (asset: StorefrontAsset) => {
    if (asset.kind !== 'IMAGE') return
    const payload = asset.payload as StorefrontImagePayload
    setAttachments((prev) => [
      ...prev,
      { url: payload.url, kind: 'image', filename: asset.contextHint ?? 'library image' },
    ])
    setAttachError(null)
  }

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (!attachmentsEnabled) return
    const items = e.clipboardData.items
    let foundImage = false
    for (let i = 0; i < items.length; i++) {
      const item = items[i]
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const file = item.getAsFile()
        if (file) {
          foundImage = true
          void handleAttachFile(file)
        }
      }
    }
    if (foundImage) e.preventDefault()
  }

  return (
    <>
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center px-4 pb-4">
        <div className="pointer-events-auto w-full max-w-3xl">
          {/* Tucked thread (expanded) */}
          {expanded && hasThread && (
            <div
              ref={threadRef}
              className="mb-2 max-h-[50vh] overflow-y-auto rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3 shadow-2xl ring-1 ring-black/5"
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[10px] uppercase tracking-wide text-[var(--color-muted)]">Conversation</span>
                <button type="button" onClick={() => setExpanded(false)} className="text-xs text-[var(--color-muted)] hover:text-[var(--color-primary)]">
                  Collapse ▾
                </button>
              </div>
              <div className="space-y-2">
                {engine.threadMessages.map((m, i) => (
                  <Bubble key={i} role={m.role} content={m.content} />
                ))}
                {engine.replyText && <Bubble role="assistant" content={engine.replyText} />}
              </div>
            </div>
          )}

          {/* Confirm strip */}
          {pendingCount > 0 && (
            <div className="mb-2">
              <ConfirmStrip
                count={pendingCount}
                busy={engine.busy}
                label={engine.commitLabel}
                detail={engine.commitDetail}
                onConfirm={engine.confirm}
                onDiscard={engine.discard}
              />
            </div>
          )}

          {engine.error && (
            <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-600 shadow">{engine.error}</div>
          )}

          {attachError && (
            <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-600 shadow">{attachError}</div>
          )}

          {/* Attachment chips */}
          {attachments.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5 px-1">
              {attachments.map((a, i) => (
                <span
                  key={i}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--color-border)] bg-white px-2 py-0.5 text-xs text-[var(--color-primary)] shadow-sm"
                >
                  <span className="font-mono text-[10px] uppercase text-[var(--color-muted)]">{a.kind}</span>
                  <span className="max-w-[160px] truncate">{a.filename}</span>
                  <button
                    type="button"
                    onClick={() => removeAttachment(i)}
                    className="text-[var(--color-muted)] hover:text-red-600"
                    aria-label={`Remove ${a.filename}`}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}

          {/* The bar */}
          <div className="flex items-center gap-2 rounded-full border border-[var(--color-primary)] bg-white px-2 py-1.5 shadow-lg">
            {attachmentsEnabled && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  className="hidden"
                  onChange={handleFileChange}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={working || uploading}
                  title="Attach a PDF or photo of your menu"
                  aria-label="Attach file"
                  className="shrink-0 rounded-full p-1.5 text-[var(--color-muted)] transition hover:bg-[var(--color-surface)] hover:text-[var(--color-primary)] disabled:opacity-50"
                >
                  {uploading ? (
                    <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-[var(--color-muted)] border-t-transparent" />
                  ) : (
                    <PaperclipIcon />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  disabled={working || uploading}
                  title="Pick an image from your library"
                  aria-label="Pick from library"
                  className="shrink-0 rounded-full p-1.5 text-[var(--color-muted)] transition hover:bg-[var(--color-surface)] hover:text-[var(--color-primary)] disabled:opacity-50"
                >
                  <GalleryIcon />
                </button>
              </>
            )}
            <textarea
              ref={inputRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              disabled={working}
              placeholder={working ? 'Working…' : (placeholder ?? 'Type a command…')}
              className="flex-1 resize-none bg-transparent px-3 py-1.5 text-sm focus:outline-none disabled:opacity-60"
            />
            {hasThread && (
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                aria-label={expanded ? 'Collapse conversation' : 'Expand conversation'}
                className="shrink-0 rounded-full bg-[var(--color-surface)] px-2.5 py-1 text-sm font-semibold leading-none text-[var(--color-primary)] transition hover:bg-[var(--color-border)]"
              >
                {expanded ? '▾' : '▴'}
              </button>
            )}
            <button
              type="button"
              onClick={handleSend}
              disabled={working || (!input.trim() && attachments.length === 0)}
              className="shrink-0 rounded-full bg-[var(--color-primary)] px-4 py-1.5 text-sm font-medium text-white transition hover:bg-gray-800 disabled:opacity-50"
            >
              {working ? '…' : 'Send'}
            </button>
          </div>
        </div>
      </div>

      {pickerOpen && (
        <AssetPickerModal
          kind="IMAGE"
          onClose={() => setPickerOpen(false)}
          onSelect={handlePickFromLibrary}
        />
      )}
    </>
  )
}

function PaperclipIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21.44 11.05l-9.19 9.19a6 6 0 01-8.49-8.49l9.19-9.19a4 4 0 015.66 5.66l-9.2 9.19a2 2 0 01-2.83-2.83l8.49-8.48" />
    </svg>
  )
}

function GalleryIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <circle cx="9" cy="9" r="1.5" />
      <path d="M21 15l-5-5L5 21" />
    </svg>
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
      <div className="max-w-[85%] rounded-lg bg-white px-3 py-2 text-sm text-[var(--color-primary)] shadow-sm">
        <ReactMarkdown>{content}</ReactMarkdown>
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Run to verify pass**

Run: `cd courier-web && yarn test src/components/dashboard/CommandBar.test.tsx`
Expected: PASS (6 tests). The menu page won't compile yet (Task 5 fixes it) — that's expected; run only this test file.

- [ ] **Step 5: Commit**

```bash
cd courier-web && git add src/components/dashboard/CommandBar.tsx src/components/dashboard/CommandBar.test.tsx
git commit -m "feat(web): CommandBar consumes an injected EngineAdapter"
```

---

### Task 5: Migrate `menu.tsx` to the agentic adapter

**Files:**
- Modify: `src/routes/dashboard/menu.tsx`

- [ ] **Step 1: Update imports**

In `src/routes/dashboard/menu.tsx`, add near the `CommandBar` import (line 7):

```tsx
import { useAgenticEngine } from '#/hooks/use-agentic-engine'
```

- [ ] **Step 2: Build the engine and pass it to the bar**

Find the render of `CommandBar` (line 144):

```tsx
      <CommandBar restaurantId={restaurant.id} context={`Restaurant ID: ${restaurant.id}\n\n${MENU_CONTEXT}`} />
```

Replace with — first declare the engine alongside the existing `useMenuChangeSet` call (the page keeps its own `useMenuChangeSet(restaurant?.id)` at line 69 for the overlay; the adapter holds a second instance that React Query dedupes on the shared `['menu-change-set']` key):

```tsx
  const menuEngine = useAgenticEngine({
    agentType: 'menu',
    restaurantId: restaurant.id,
    context: `Restaurant ID: ${restaurant.id}\n\n${MENU_CONTEXT}`,
  })
```

Place this next to the other hooks at the top of the component that renders `CommandBar` (the same component that holds line 69's `useMenuChangeSet`). Then render:

```tsx
      <CommandBar engine={menuEngine} placeholder="Add a Margherita pizza, $14…" />
```

> Note: `useAgenticEngine` requires a defined `restaurantId`. If the component can render before `restaurant` resolves, guard the bar the same way the existing code guards (the bar is already rendered only when `restaurant` exists at line 144 — keep that conditional). Hooks must run unconditionally, so if `restaurant` may be undefined at hook-call time, call `useAgenticEngine({ ..., restaurantId: restaurant?.id ?? '' })` and keep rendering `<CommandBar>` only when `restaurant` is truthy.

- [ ] **Step 3: Typecheck + full test run**

Run: `cd courier-web && yarn build && yarn test`
Expected: build succeeds; all tests pass.

- [ ] **Step 4: Manual regression (the menu pilot must look/behave identical)**

Start the app (`cd courier-web && yarn dev`, with `courier-api` running) and on the menu page verify:
- Type "add a Margherita pizza, $14" → a pending dashed row appears in the list + the confirm strip shows "1 change ready".
- Add a second change in another turn → strip shows "2 changes ready" (stacked).
- Click Confirm → rows persist; strip clears.
- Paperclip upload, gallery pick, and image paste still attach.
- The thread expands on ▴ and collapses to a pristine, full-width view.

Capture a before/after screenshot pair if using the `/browse` skill.

- [ ] **Step 5: Commit**

```bash
cd courier-web && git add src/routes/dashboard/menu.tsx
git commit -m "refactor(web): menu uses useAgenticEngine + new CommandBar props"
```

---

## Phase 2 — One-shot adapter

### Task 6: `useOneShotEngine` adapter

**Files:**
- Create: `src/hooks/use-one-shot-engine.ts`
- Test: `src/hooks/use-one-shot-engine.test.tsx`

This adapter is a pure mapping over values passed in by the page (no network), so it's directly testable with `renderHook`.

- [ ] **Step 1: Write the failing test**

```tsx
// src/hooks/use-one-shot-engine.test.tsx
import { describe, it, expect, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useOneShotEngine } from './use-one-shot-engine'

describe('useOneShotEngine', () => {
  it('exposes one pending change when a draft exists, none otherwise', () => {
    const base = {
      draft: null as { draftId: string } | null,
      isComposing: false,
      busy: false,
      error: null,
      submit: vi.fn(),
      tweak: vi.fn(),
      commit: vi.fn(),
      discard: vi.fn(),
      toPendingChange: (d: { draftId: string }) => ({ id: d.draftId, label: 'Offer' }),
    }
    const empty = renderHook(() => useOneShotEngine(base))
    expect(empty.result.current.pendingChanges).toEqual([])

    const withDraft = renderHook(() => useOneShotEngine({ ...base, draft: { draftId: 'd1' } }))
    expect(withDraft.result.current.pendingChanges).toEqual([{ id: 'd1', label: 'Offer' }])
  })

  it('routes submit to tweak when a draft already exists', () => {
    const submit = vi.fn()
    const tweak = vi.fn()
    const { result } = renderHook(() =>
      useOneShotEngine({
        draft: { draftId: 'd1' },
        isComposing: false, busy: false, error: null,
        submit, tweak, commit: vi.fn(), discard: vi.fn(),
        toPendingChange: (d: { draftId: string }) => ({ id: d.draftId, label: 'x' }),
      }),
    )
    result.current.submit('make it 30% off')
    expect(tweak).toHaveBeenCalledWith('make it 30% off')
    expect(submit).not.toHaveBeenCalled()
  })

  it('routes submit to submit when no draft exists', () => {
    const submit = vi.fn()
    const tweak = vi.fn()
    const { result } = renderHook(() =>
      useOneShotEngine({
        draft: null, isComposing: false, busy: false, error: null,
        submit, tweak, commit: vi.fn(), discard: vi.fn(),
        toPendingChange: () => ({ id: 'x', label: 'x' }),
      }),
    )
    result.current.submit('20% off this weekend')
    expect(submit).toHaveBeenCalledWith('20% off this weekend')
    expect(tweak).not.toHaveBeenCalled()
  })

  it('reports working status while composing and is non-expandable with no attachments', () => {
    const { result } = renderHook(() =>
      useOneShotEngine({
        draft: null, isComposing: true, busy: false, error: null,
        submit: vi.fn(), tweak: vi.fn(), commit: vi.fn(), discard: vi.fn(),
        toPendingChange: () => ({ id: 'x', label: 'x' }),
      }),
    )
    expect(result.current.status).toBe('working')
    expect(result.current.expandable).toBe(false)
    expect(result.current.capabilities.attachments).toBe(false)
    expect(result.current.threadMessages).toEqual([])
    expect(result.current.replyText).toBeNull()
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `cd courier-web && yarn test src/hooks/use-one-shot-engine.test.tsx`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement**

```ts
// src/hooks/use-one-shot-engine.ts
import type { EngineAdapter, PendingChange } from './engine-adapter'

interface OneShotConfig<TDraft> {
  draft: TDraft | null
  isComposing: boolean
  /** True mid commit/send. */
  busy: boolean
  error: string | null
  submit: (text: string) => void
  tweak: (text: string) => void
  commit: () => void
  discard: () => void
  toPendingChange: (draft: TDraft) => PendingChange
  commitLabel?: string
  commitDetail?: string
}

/**
 * One-shot engine: text → one structured-output compose call → a single draft
 * proposal. No thread, no attachments. submit() re-composes as a tweak when a
 * draft is already pending, so iteration works without a chat thread (this is
 * what replaces the retired "Advanced" drawer). Wraps the existing composer
 * hooks (promo / loyalty / newsletter) behind the EngineAdapter shape.
 */
export function useOneShotEngine<TDraft>(config: OneShotConfig<TDraft>): EngineAdapter {
  const { draft } = config
  return {
    submit: (text: string) => (draft ? config.tweak(text) : config.submit(text)),
    status: config.isComposing ? 'working' : 'idle',
    replyText: null,
    threadMessages: [],
    pendingChanges: draft ? [config.toPendingChange(draft)] : [],
    error: config.error,
    confirm: config.commit,
    discard: config.discard,
    busy: config.busy,
    expandable: false,
    capabilities: { attachments: false },
    commitLabel: config.commitLabel,
    commitDetail: config.commitDetail,
  }
}
```

- [ ] **Step 4: Run to verify pass**

Run: `cd courier-web && yarn test src/hooks/use-one-shot-engine.test.tsx`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
cd courier-web && git add src/hooks/use-one-shot-engine.ts src/hooks/use-one-shot-engine.test.tsx
git commit -m "feat(web): useOneShotEngine adapter"
```

---

## Phase 3 — Promos reskin

### Task 7: `PromoCard` gains a `pending` mode

**Files:**
- Modify: `src/components/dashboard/PromoCard.tsx`

In pending (bar-staged) mode the card is read-only — commit happens through the `ConfirmStrip`, so the inline action buttons must not render, and the card gets a dashed border to read as "proposed".

- [ ] **Step 1: Add the prop and dashed styling**

In `Props` (after `standalone?: boolean`, line 14) add:

```tsx
  /** Bar-staged proposal: dashed border, no inline action buttons (commit via ConfirmStrip). */
  pending?: boolean
```

Update the destructure (line 34-42) to include `pending = false`.

- [ ] **Step 2: Dashed container + suppress buttons**

Change the `containerClass`/`innerClass` (lines 47-52) so a pending standalone card uses a dashed border:

```tsx
  const containerClass = standalone
    ? `rounded-xl border bg-white p-5 shadow-sm ${pending ? 'border-dashed border-[var(--color-primary)]/50' : 'border-[var(--color-border)]'}`
    : 'flex justify-start'
```

Then guard the action-button block (line 124) so it never renders when `pending`:

```tsx
      {!pending && (state === 'pending' || state === 'confirming') && (
```

- [ ] **Step 3: Typecheck**

Run: `cd courier-web && yarn build`
Expected: build succeeds. (`PromoComposer` still passes the old props; that's fine — `pending` defaults to false. `PromoComposer` is retired in Task 8.)

- [ ] **Step 4: Commit**

```bash
cd courier-web && git add src/components/dashboard/PromoCard.tsx
git commit -m "feat(web): PromoCard pending (read-only, dashed) mode"
```

---

### Task 8: Reskin `promos.tsx` onto the bar

**Files:**
- Modify: `src/routes/dashboard/promos.tsx`
- Delete (after): `src/components/dashboard/PromoComposer.tsx`

Goal layout: header (no "Advanced ›"), then the pending dashed `PromoCard` (when a draft exists) at the top of the offers area, then the existing `ExistingPromos` list, then the bottom-docked `CommandBar` driven by `useOneShotEngine` over `usePromoComposer`. The "Edit" affordance on a live coupon still seeds a draft (via `seedCouponDraft` → `loadDraft`), which now surfaces as the pending card.

- [ ] **Step 1: Rewrite `PromosSection` and remove the drawer**

Replace imports at the top — drop `AgentChat` and `PromoComposer`, add the composer hook, the bar, the engine, and the card:

```tsx
import { usePromoComposer } from "#/hooks/use-promo-composer";
import { useOneShotEngine } from "#/hooks/use-one-shot-engine";
import { CommandBar } from "#/components/dashboard/CommandBar";
import { PromoCard } from "#/components/dashboard/PromoCard";
```

Delete the `PROMO_CONTEXT` and `PROMO_PROMPTS` consts (lines 25-31) and the entire `AdvancedAgentDrawer` function (lines 213-261).

Replace `PromosSection` (lines 33-80) with:

```tsx
function PromosSection() {
  const queryClient = useQueryClient();
  const [seedDraft, setSeedDraft] = useState<CouponDraft | null>(null);

  const handleDataChange = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ["coupons"] });
  }, [queryClient]);

  const composer = usePromoComposer({ onActivated: handleDataChange });
  const { loadDraft } = composer;

  // "Edit" on a live coupon snapshots it into a draft; surface it as the pending card.
  useEffect(() => {
    if (!seedDraft) return;
    loadDraft(seedDraft);
    setSeedDraft(null);
  }, [seedDraft, loadDraft]);

  const engine = useOneShotEngine({
    draft: composer.draft,
    isComposing: composer.isComposing,
    busy: composer.state === "confirming",
    error: composer.error?.message ?? composer.confirmError ?? null,
    submit: composer.submit,
    tweak: composer.tweak,
    commit: composer.confirm,
    discard: composer.reset,
    toPendingChange: (d) => ({ id: d.draftId, label: d.summary || d.code }),
  });

  return (
    <div className="flex-1 overflow-y-auto bg-white">
      <div className="mx-auto max-w-4xl space-y-6 p-6 pb-32">
        <div>
          <h1 className="font-serif text-2xl font-bold text-[var(--color-primary)]">
            Offers
          </h1>
          <p className="text-sm text-[var(--color-muted)]">
            Run a discount, a free item, or a buy-one-get-one. Describe it in the bar below.
          </p>
        </div>

        {composer.draft && (
          <PromoCard
            draft={composer.draft}
            state={composer.state}
            errorMessage={composer.confirmError ?? undefined}
            onConfirm={composer.confirm}
            onCancel={composer.reset}
            standalone
            pending
          />
        )}

        <ExistingPromos onEdit={setSeedDraft} />
      </div>

      <CommandBar engine={engine} placeholder="20% off orders over $30 this weekend…" />
    </div>
  );
}
```

Add `useEffect` to the React import on line 3: `import { useCallback, useEffect, useState } from "react";`.

> Notes: the `pb-32` bottom padding keeps the last list row clear of the floating bar (spec "floating-bar occlusion"). The pending card uses `onCancel={composer.reset}` and renders read-only (`pending`) so Discard/Confirm flow through the strip; the inline buttons are suppressed by Task 7.

- [ ] **Step 2: Typecheck + test**

Run: `cd courier-web && yarn build && yarn test`
Expected: build succeeds, tests pass.

- [ ] **Step 3: Delete the retired composer panel**

```bash
cd courier-web && git rm src/components/dashboard/PromoComposer.tsx
```

Run `yarn build` again to confirm nothing else imported it.
Expected: build succeeds.

- [ ] **Step 4: Manual verification**

On the promos page:
- Type "20% off orders over $30 this weekend" in the bar → a pending dashed offer card appears above the list + the confirm strip shows "1 change ready".
- Nothing is written until Confirm; clicking Confirm publishes and the card moves into the live list.
- Re-submit a refinement while a draft is pending (e.g. "make it 25%") → the card updates (tweak path).
- "Edit" on a live coupon → seeds a pending card.
- No "Advanced ›" button remains.

- [ ] **Step 5: Commit**

```bash
cd courier-web && git add src/routes/dashboard/promos.tsx src/components/dashboard/PromoComposer.tsx
git commit -m "feat(web): promos reskinned onto CommandBar; retire Advanced drawer"
```

---

## Phase 4 — Loyalty reskin

### Task 9: Extract `LoyaltyDraftCard` with a `pending` mode

**Files:**
- Create: `src/components/dashboard/LoyaltyDraftCard.tsx`
- Modify: `src/components/dashboard/LoyaltyComposer.tsx` (will be deleted in Task 10, but extract cleanly first)

- [ ] **Step 1: Create the standalone card** (lifted verbatim from `LoyaltyComposer.tsx` lines 165-283, plus `pending`)

```tsx
// src/components/dashboard/LoyaltyDraftCard.tsx
import type { LoyaltyDraft } from '#/lib/api'

interface Props {
  draft: LoyaltyDraft
  state: 'pending' | 'confirming' | 'confirmed' | 'cancelled' | 'error'
  errorMessage?: string
  onConfirm: () => void
  onCancel: () => void
  onTweak?: () => void
  /** Bar-staged proposal: dashed border, no inline action buttons (commit via ConfirmStrip). */
  pending?: boolean
}

export function LoyaltyDraftCard({ draft, state, errorMessage, onConfirm, onCancel, onTweak, pending = false }: Props) {
  const verb = state === 'confirming' ? 'Activating…' : 'Activate'
  const earnLabel =
    draft.earnMode === 'PER_ORDER'
      ? `${draft.earnPointsPerOrder} pt/order`
      : `${draft.earnRatePointsPerDollar} pt/$1`

  return (
    <div className={`rounded-xl border bg-white p-5 shadow-sm ${pending ? 'border-dashed border-[var(--color-primary)]/50' : 'border-[var(--color-border)]'}`}>
      <div className="mb-2 flex items-center justify-between">
        <p className="text-xs font-medium text-[var(--color-muted)]">
          Rewards program — review and activate
        </p>
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-medium ${
            draft.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-[var(--color-muted)]'
          }`}
        >
          {draft.isActive ? 'On' : 'Off'}
        </span>
      </div>

      <p className="text-2xl font-bold text-[var(--color-primary)]">{draft.name}</p>

      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
        <Row label="Earn">{earnLabel}</Row>
        <Row label="Rewards">{draft.rewards.length}</Row>
      </dl>

      {draft.rewards.length > 0 && (
        <div className="mt-4">
          <p className="mb-2 text-xs font-medium text-[var(--color-muted)]">
            Reward catalog
          </p>
          <ul className="divide-y divide-[var(--color-border)] rounded-lg border border-[var(--color-border)]">
            {draft.rewards.map((r) => (
              <li key={`${r.menuItemId}-${r.name}`} className="flex items-center justify-between px-3 py-2 text-sm">
                <span className="text-[var(--color-primary)]">{r.name}</span>
                <span className="font-medium text-[var(--color-primary)]">{r.pointCost} pts</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {draft.riskFlags.length > 0 && (
        <div className="mt-3 flex flex-col gap-1.5">
          {draft.riskFlags.map((flag) => (
            <span
              key={flag}
              className="inline-flex items-start rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-800"
            >
              ⚠ {flag}
            </span>
          ))}
        </div>
      )}

      {state === 'confirmed' && <p className="mt-3 text-xs font-medium text-emerald-700">✓ Applied</p>}
      {state === 'cancelled' && (
        <p className="mt-3 text-xs text-[var(--color-muted)]">Cancelled — re-prompt to try again.</p>
      )}
      {state === 'error' && (
        <p className="mt-3 text-xs text-red-600">
          {errorMessage ?? 'Failed to apply. Drafts expire after 10 minutes — re-prompt to get a fresh one.'}
        </p>
      )}

      {!pending && (state === 'pending' || state === 'confirming') && (
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onConfirm}
            disabled={state === 'confirming'}
            className="rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-white transition hover:bg-gray-800 disabled:opacity-50"
          >
            {verb}
          </button>
          {onTweak && (
            <button
              type="button"
              onClick={onTweak}
              disabled={state === 'confirming'}
              className="rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm text-[var(--color-primary)] transition hover:border-[var(--color-primary)] disabled:opacity-50"
            >
              Tweak
            </button>
          )}
          <button
            type="button"
            onClick={onCancel}
            disabled={state === 'confirming'}
            className="rounded-lg px-4 py-2 text-sm text-[var(--color-muted)] transition hover:text-[var(--color-primary)] disabled:opacity-50"
          >
            Discard
          </button>
        </div>
      )}
    </div>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-[var(--color-muted)]">{label}</dt>
      <dd className="text-[var(--color-primary)]">{children}</dd>
    </>
  )
}
```

- [ ] **Step 2: Typecheck**

Run: `cd courier-web && yarn build`
Expected: build succeeds (new file is unused so far).

- [ ] **Step 3: Commit**

```bash
cd courier-web && git add src/components/dashboard/LoyaltyDraftCard.tsx
git commit -m "feat(web): extract LoyaltyDraftCard with pending mode"
```

---

### Task 10: Reskin `loyalty.tsx` onto the bar

**Files:**
- Modify: `src/routes/dashboard/loyalty.tsx`
- Delete (after): `src/components/dashboard/LoyaltyComposer.tsx`

`ProgramForm` and `RewardCatalog` (direct manipulation) stay immediate and unchanged. The composer becomes the bar; its draft surfaces as a pending `LoyaltyDraftCard`.

- [ ] **Step 1: Rewrite `LoyaltySection`**

Update imports — drop `LoyaltyComposer`, add:

```tsx
import { useLoyaltyComposer } from "#/hooks/use-loyalty-composer";
import { useOneShotEngine } from "#/hooks/use-one-shot-engine";
import { CommandBar } from "#/components/dashboard/CommandBar";
import { LoyaltyDraftCard } from "#/components/dashboard/LoyaltyDraftCard";
```

Replace `LoyaltySection` (lines 24-49) with:

```tsx
function LoyaltySection() {
  const queryClient = useQueryClient();

  const handleComposerActivated = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ["loyalty-program"] });
    queryClient.invalidateQueries({ queryKey: ["loyalty-rewards"] });
  }, [queryClient]);

  const composer = useLoyaltyComposer({ onActivated: handleComposerActivated });

  const engine = useOneShotEngine({
    draft: composer.draft,
    isComposing: composer.isComposing,
    busy: composer.state === "confirming",
    error: composer.error?.message ?? composer.confirmError ?? null,
    submit: composer.submit,
    tweak: composer.tweak,
    commit: composer.confirm,
    discard: composer.reset,
    toPendingChange: (d) => ({ id: d.draftId, label: d.name }),
  });

  return (
    <div className="flex-1 overflow-y-auto bg-white">
      <div className="mx-auto max-w-3xl space-y-6 p-6 pb-32">
        <div>
          <h1 className="font-serif text-2xl font-bold text-[var(--color-primary)]">
            Rewards
          </h1>
          <p className="text-sm text-[var(--color-muted)]">
            Keep your regulars coming back. Describe your rewards program in the bar below, or set it up directly.
          </p>
        </div>

        {composer.draft && (
          <LoyaltyDraftCard
            draft={composer.draft}
            state={composer.state}
            errorMessage={composer.confirmError ?? undefined}
            onConfirm={composer.confirm}
            onCancel={composer.reset}
            pending
          />
        )}

        <ProgramForm />
        <RewardCatalog />
      </div>

      <CommandBar engine={engine} placeholder="1 point per dollar, 100 points for $5 off…" />
    </div>
  );
}
```

- [ ] **Step 2: Typecheck + test, then delete the retired composer**

```bash
cd courier-web && yarn build && yarn test
git rm src/components/dashboard/LoyaltyComposer.tsx
yarn build
```

Expected: build + tests pass before and after removal.

- [ ] **Step 3: Manual verification**

On the loyalty page:
- Type "1 point per dollar, 100 points for $5 off" → pending dashed program card + confirm strip; nothing applied until Confirm.
- `ProgramForm` Save still writes immediately (no strip involvement).
- `RewardCatalog` unaffected.

- [ ] **Step 4: Commit**

```bash
cd courier-web && git add src/routes/dashboard/loyalty.tsx src/components/dashboard/LoyaltyComposer.tsx
git commit -m "feat(web): loyalty reskinned onto CommandBar"
```

---

## Phase 5 — Newsletters reskin

### Task 11: Extract `NewsletterPreviewCard` with a `pending` mode

**Files:**
- Create: `src/components/dashboard/NewsletterPreviewCard.tsx`

Lift the preview card (subject header + sandboxed iframe) out of `NewsletterComposer.tsx` (lines 174-227) and the `previewHtml` helper (lines 248-260). In `pending` mode the inline Tweak/Send footer is omitted (Send moves to the confirm strip as the commit verb).

- [ ] **Step 1: Create the card**

```tsx
// src/components/dashboard/NewsletterPreviewCard.tsx
import type { NewsletterDraft } from '#/lib/api'

interface Props {
  draft: NewsletterDraft
  sendError?: string | null
}

/**
 * Read-only newsletter preview: subject + sandboxed HTML body. Bar-staged, so
 * the commit ("Send") lives in the ConfirmStrip — this card has no buttons.
 */
export function NewsletterPreviewCard({ draft, sendError }: Props) {
  return (
    <div className="overflow-hidden rounded-lg border border-dashed border-[var(--color-primary)]/50 bg-white">
      <div className="border-b border-[var(--color-border)] px-4 py-3">
        <p className="text-[10px] uppercase tracking-wide text-[var(--color-muted)]">Subject</p>
        <p className="mt-0.5 text-sm font-semibold text-[var(--color-primary)]">{draft.subject}</p>
      </div>
      {/* Sandbox the agent HTML so template tweaks can't reach the dashboard origin. */}
      <iframe
        title="Newsletter preview"
        sandbox=""
        srcDoc={previewHtml(draft.bodyHtml)}
        className="block h-80 w-full border-0"
      />
      {sendError && (
        <div className="border-t border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900">{sendError}</div>
      )}
    </div>
  )
}

function previewHtml(body: string): string {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f5f5f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#222;">
<div style="max-width:560px;margin:0 auto;padding:24px;background:#fff;">
${body}
<hr style="border:none;border-top:1px solid #eee;margin:32px 0 16px;">
<p style="font-size:12px;color:#888;line-height:1.5;margin:0;">You're receiving this because you opted in to updates.<br>
<span style="color:#888;text-decoration:underline;">Unsubscribe</span> (added by the platform on send)</p>
</div></body></html>`
}
```

- [ ] **Step 2: Typecheck + commit**

```bash
cd courier-web && yarn build
git add src/components/dashboard/NewsletterPreviewCard.tsx
git commit -m "feat(web): extract NewsletterPreviewCard (pending preview)"
```

---

### Task 12: Reskin `newsletters.tsx` onto the bar

**Files:**
- Modify: `src/routes/dashboard/newsletters.tsx`
- Delete (after): `src/components/dashboard/NewsletterComposer.tsx`

The confirm strip's commit verb is **Send**, with the live audience count as the detail. The audience-count query (currently inside `NewsletterComposer`) moves up to `NewslettersSection`.

- [ ] **Step 1: Rewrite `NewslettersSection`**

Update imports — drop `NewsletterComposer`, add:

```tsx
import { useNewsletterComposer } from "#/hooks/use-newsletter-composer";
import { useOneShotEngine } from "#/hooks/use-one-shot-engine";
import { CommandBar } from "#/components/dashboard/CommandBar";
import { NewsletterPreviewCard } from "#/components/dashboard/NewsletterPreviewCard";
import { getNewsletterAudienceCount } from "#/lib/api";
```

Replace `NewslettersSection` (lines 18-45) with:

```tsx
function NewslettersSection() {
  const queryClient = useQueryClient();
  const { getToken } = useAuth();

  const handleSent = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ["newsletters"] });
    queryClient.invalidateQueries({ queryKey: ["newsletter-audience-count"] });
  }, [queryClient]);

  const composer = useNewsletterComposer({ onSent: handleSent });

  const { data: audience } = useQuery({
    queryKey: ["newsletter-audience-count"],
    queryFn: async () => {
      const token = await getToken();
      if (!token) throw new Error("Not authenticated");
      return getNewsletterAudienceCount(token);
    },
    staleTime: 30_000,
  });
  const audienceCount = audience?.count ?? 0;

  const engine = useOneShotEngine({
    draft: audienceCount > 0 ? composer.draft : null,
    isComposing: composer.isComposing,
    busy: composer.state === "sending",
    error: composer.error?.message ?? composer.sendError ?? null,
    submit: composer.submit,
    tweak: composer.tweak,
    commit: composer.send,
    discard: composer.reset,
    toPendingChange: (d) => ({ id: d.draftId, label: d.subject }),
    commitLabel: "Send",
    commitDetail: `to ${audienceCount.toLocaleString()} subscriber${audienceCount === 1 ? "" : "s"}`,
  });

  return (
    <div className="flex-1 overflow-y-auto bg-white">
      <div className="mx-auto max-w-4xl space-y-6 p-6 pb-32">
        <div>
          <h1 className="font-serif text-2xl font-bold text-[var(--color-primary)]">
            Newsletters
          </h1>
          <p className="text-sm text-[var(--color-muted)]">
            Stay in touch with your regulars. Describe the message in the bar and we'll draft it.
          </p>
        </div>

        {composer.draft && composer.state !== "sent" && (
          <NewsletterPreviewCard draft={composer.draft} sendError={composer.sendError} />
        )}
        {composer.draft && audienceCount === 0 && (
          <p className="rounded-lg bg-[var(--color-surface)] p-4 text-xs text-[var(--color-muted)]">
            Customers opt in at checkout or after signing in. Once you have subscribers, you'll be able to send.
          </p>
        )}
        {composer.state === "sent" && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            Sent. Check the list below in a moment for delivery details.
          </div>
        )}

        <PastNewsletters />
      </div>

      <CommandBar engine={engine} placeholder="Tell our regulars about the fall menu…" />
    </div>
  );
}
```

Add `useAuth` and `useQuery` to imports if not already present (the file already imports `useQuery` and `useAuth`; keep them).

> Note: when `audienceCount === 0` the engine's `draft` is forced to `null` so no confirm strip appears (you can't send to nobody) — the preview still renders with the opt-in hint, matching the old "No subscribers yet" guard.

- [ ] **Step 2: Typecheck + test, then delete the retired composer**

```bash
cd courier-web && yarn build && yarn test
git rm src/components/dashboard/NewsletterComposer.tsx
yarn build
```

Expected: build + tests pass.

- [ ] **Step 3: Manual verification**

On the newsletters page (with ≥1 subscriber):
- Type "tell our regulars about the fall menu" → preview card renders + confirm strip reads "1 change ready · to N subscribers" with a **Send** button.
- Clicking Send fans out; the "Recent sends" list flips to Sending…→Sent (existing poll).
- With 0 subscribers: preview renders, no strip, opt-in hint shown.

- [ ] **Step 4: Commit**

```bash
cd courier-web && git add src/routes/dashboard/newsletters.tsx src/components/dashboard/NewsletterComposer.tsx
git commit -m "feat(web): newsletters reskinned onto CommandBar (Send verb + audience count)"
```

---

## Phase 6 — Server: authoritative model per agentType (correction d)

### Task 13: Derive the agentic model server-side

**Files:**
- Modify: `src/agent/composer-model.ts`
- Modify: `src/agent/agent.service.ts`
- Test: `src/agent/agent.service.spec.ts`

Today [agent.service.ts:121](../../../courier-api/src/agent/agent.service.ts#L121) does `const effectiveModel = isPromo ? COMPOSER_MODEL : model`, where `model` is the client-supplied `dto.model` ([agent.controller.ts:66](../../../courier-api/src/agent/agent.controller.ts#L66)). We replace this with a server-owned map keyed on `agentType` and ignore the client value.

- [ ] **Step 1: Add the model map** to `composer-model.ts`

Append:

```ts
/**
 * Multi-turn tool-calling model for the agentic engines (menu, storefront).
 * Sonnet, not for "intensity" but for tool-calling reliability — small models
 * drop tool calls / hallucinate args, and staged change-sets make the menu
 * agent's job harder. Matches the client's former DEFAULT_MODEL.
 */
export const AGENT_MODEL = 'anthropic/claude-sonnet-4';

/**
 * Server-authoritative model selection. The model is a property of the agent
 * type, never the client request — same posture as server-owned tax rates and
 * refund logic. Closes the cost/abuse vector of trusting dto.model.
 */
export function modelForAgentType(agentType: 'storefront' | 'promo' | 'menu'): string {
  switch (agentType) {
    case 'menu':
    case 'storefront':
      return AGENT_MODEL;
    case 'promo':
      return COMPOSER_MODEL;
  }
}
```

- [ ] **Step 2: Write the failing test** in `agent.service.spec.ts`

Add a unit test for the pure helper (no service bootstrapping needed):

```ts
import { modelForAgentType, AGENT_MODEL, COMPOSER_MODEL } from './composer-model';

describe('modelForAgentType', () => {
  it('uses the agent model for menu and storefront', () => {
    expect(modelForAgentType('menu')).toBe(AGENT_MODEL);
    expect(modelForAgentType('storefront')).toBe(AGENT_MODEL);
  });
  it('uses the composer model for promo', () => {
    expect(modelForAgentType('promo')).toBe(COMPOSER_MODEL);
  });
});
```

- [ ] **Step 3: Run to verify failure**

Run: `cd courier-api && yarn test src/agent/agent.service.spec.ts`
Expected: FAIL — `modelForAgentType` not exported.

- [ ] **Step 4: Use the map in `agent.service.ts`**

Update the import (line 10):

```ts
import { COMPOSER_MODEL, modelForAgentType } from './composer-model';
```

Replace line 121:

```ts
      const effectiveModel = isPromo ? COMPOSER_MODEL : model;
```

with:

```ts
      // Model is server-owned, keyed on agentType. The client-supplied `model`
      // arg is ignored (kept in the signature for now to avoid a wider refactor).
      const effectiveModel = modelForAgentType(opts.agentType);
```

(`isPromo`/`isStorefront` are still used elsewhere for tool filtering — leave them. `COMPOSER_MODEL` is still imported for the composer services.)

- [ ] **Step 5: Run tests + build**

Run: `cd courier-api && yarn test src/agent/agent.service.spec.ts && yarn build`
Expected: PASS + build succeeds.

- [ ] **Step 6: Commit**

```bash
cd courier-api && git add src/agent/composer-model.ts src/agent/agent.service.ts src/agent/agent.service.spec.ts
git commit -m "feat(agent): server-authoritative model per agentType"
```

> Follow-up (not required for this task): the client still sends `model` in the request body ([use-agent-chat.ts:286](../../courier-web/src/hooks/use-agent-chat.ts#L286)). It's now ignored server-side; the DTO field can be removed in a later cleanup.

---

## Phase 7 — Server: structured-output hardening on money composers (correction c)

### Task 14: Validate the coupon draft

**Files:**
- Modify: `src/coupons/coupon-composer.service.ts`
- Test: `src/coupons/coupon-composer.service.spec.ts` (create if absent)

Today `parseLLMResponse` ([coupon-composer.service.ts:262](../../../courier-api/src/coupons/coupon-composer.service.ts#L262)) validates only `discount_type`/`discount_value`, then casts the rest `as unknown as LLMSuccess`. Add a `validateParsedDraft(obj, menu)` pass that runs after parse and before the draft is built, rejecting (clarifying-error) or repairing the remaining fields.

- [ ] **Step 1: Inspect the exact parsed field names**

Read `coupon-composer.service.ts` around `parseLLMResponse` (lines 201-263) and the draft-assembly code that consumes `LLMSuccess` (search for where `minOrderInCents`, `freeItem`, `itemRestrictions`, `customerEligibility` are read). Note the snake_case keys the LLM emits (`discount_type`, `discount_value`, `min_order_in_cents`, `free_item`, `item_restrictions`, `customer_eligibility`, `starts_at`, `expires_at`, `max_usages`, `per_customer_limit`) and the `LLMSuccess` type definition. Use the real field names from the file in Step 3 (adjust the keys below if they differ).

- [ ] **Step 2: Write the failing test**

```ts
// src/coupons/coupon-composer.service.spec.ts
import { validateParsedDraft } from './coupon-composer.service';

const MENU = { itemIds: new Set(['item_1', 'item_2']), categoryIds: new Set(['cat_1']) };

describe('validateParsedDraft', () => {
  it('rejects a BOGO with no free item', () => {
    const res = validateParsedDraft({ discount_type: 'BOGO', discount_value: 100 }, MENU);
    expect('error' in res).toBe(true);
  });

  it('rejects item restrictions that reference an unknown menu item', () => {
    const res = validateParsedDraft(
      { discount_type: 'PERCENTAGE', discount_value: 20, item_restrictions: { menu_item_ids: ['nope'] } },
      MENU,
    );
    expect('error' in res).toBe(true);
  });

  it('clamps an out-of-range percentage and flags it', () => {
    const res = validateParsedDraft({ discount_type: 'PERCENTAGE', discount_value: 150 }, MENU) as any;
    expect(res.discount_value).toBe(100);
  });

  it('rejects a negative fixed amount', () => {
    const res = validateParsedDraft({ discount_type: 'FIXED_AMOUNT', discount_value: -500 }, MENU);
    expect('error' in res).toBe(true);
  });

  it('passes a clean percentage draft through unchanged', () => {
    const res = validateParsedDraft(
      { discount_type: 'PERCENTAGE', discount_value: 20, min_order_in_cents: 3000 },
      MENU,
    ) as any;
    expect(res.discount_value).toBe(20);
    expect(res.min_order_in_cents).toBe(3000);
  });
});
```

- [ ] **Step 3: Run to verify failure**

Run: `cd courier-api && yarn test src/coupons/coupon-composer.service.spec.ts`
Expected: FAIL — `validateParsedDraft` not exported.

- [ ] **Step 4: Implement and wire `validateParsedDraft`**

Add this exported function to `coupon-composer.service.ts` (adjust field names to match the file per Step 1). The `LLMError` shape `{ error, suggestions }` already exists in the file — reuse it.

```ts
interface MenuRefs {
  itemIds: Set<string>;
  categoryIds: Set<string>;
}

/**
 * Hard validation + repair for the parsed coupon draft. kimi-k2 can't emit
 * json_object, so the parsed object is untrusted: every field is checked,
 * out-of-range numbers are clamped, and references must resolve. Unrecoverable
 * problems return the clarifying-error shape instead of a malformed draft.
 */
export function validateParsedDraft(
  obj: Record<string, unknown>,
  menu: MenuRefs,
): Record<string, unknown> | { error: string; suggestions: string[] } {
  const reject = (error: string, suggestions: string[] = []) => ({ error, suggestions });

  const type = obj.discount_type;
  let value = obj.discount_value;
  if (typeof value !== 'number' || Number.isNaN(value)) {
    return reject('I need a clearer discount. Try naming the % off or $ off.', ['20% off orders over $30', '$5 off any order']);
  }
  if (value < 0) {
    return reject("A discount can't be negative. Try again with a positive amount.", ['20% off', '$5 off any order']);
  }

  if (type === 'PERCENTAGE' || type === 'BOGO') {
    if (value > 100) value = 100; // clamp; server riskFlags surface FULL_DISCOUNT separately
  }
  obj.discount_value = value;

  if (type === 'BOGO' && !obj.free_item) {
    return reject('A buy-one-get-one needs a free item. Which item should be free?', ['Buy any pizza, get garlic bread free']);
  }

  const restrictions = obj.item_restrictions as { menu_item_ids?: unknown; category_ids?: unknown } | null | undefined;
  if (restrictions) {
    const itemIds = Array.isArray(restrictions.menu_item_ids) ? restrictions.menu_item_ids : [];
    const catIds = Array.isArray(restrictions.category_ids) ? restrictions.category_ids : [];
    for (const id of itemIds) {
      if (typeof id !== 'string' || !menu.itemIds.has(id)) {
        return reject("One of the items I picked isn't on your menu. Can you name it differently?", []);
      }
    }
    for (const id of catIds) {
      if (typeof id !== 'string' || !menu.categoryIds.has(id)) {
        return reject("One of the categories I picked isn't on your menu. Can you name it differently?", []);
      }
    }
  }

  const free = obj.free_item as { menu_item_id?: unknown } | null | undefined;
  if (free && (typeof free.menu_item_id !== 'string' || !menu.itemIds.has(free.menu_item_id))) {
    return reject("The free item isn't on your menu. Which item should be free?", []);
  }

  for (const key of ['min_order_in_cents', 'max_usages', 'per_customer_limit'] as const) {
    const n = obj[key];
    if (n != null && (typeof n !== 'number' || n < 0)) {
      return reject('One of the numbers looks off. Try restating the offer.', []);
    }
  }

  for (const key of ['starts_at', 'expires_at'] as const) {
    const d = obj[key];
    if (d != null && (typeof d !== 'string' || Number.isNaN(Date.parse(d)))) {
      return reject("I couldn't read one of the dates. Try a plain date like 'end of month'.", []);
    }
  }

  return obj;
}
```

Then call it inside `compose`, immediately after the existing `parseLLMResponse` succeeds and before the success draft is assembled. Build the `MenuRefs` from the menu data the service already loads for LLM context (the `compose` method loads menu items + categories — reuse those lists to build the two `Set`s). If `validateParsedDraft` returns an object with an `error` key, return the existing `{ ok: false, error, suggestions }` result shape; otherwise continue with the validated object.

- [ ] **Step 5: Run to verify pass + build**

Run: `cd courier-api && yarn test src/coupons/coupon-composer.service.spec.ts && yarn build`
Expected: PASS (5 tests) + build succeeds.

- [ ] **Step 6: Commit**

```bash
cd courier-api && git add src/coupons/coupon-composer.service.ts src/coupons/coupon-composer.service.spec.ts
git commit -m "feat(coupons): hard-validate parsed coupon draft (structured-output gap)"
```

---

### Task 15: Validate the loyalty draft

**Files:**
- Modify: `src/loyalty/loyalty-composer.service.ts`
- Test: `src/loyalty/loyalty-composer.service.spec.ts` (create if absent)

`loyalty-composer.service.ts` parses similarly and returns `obj as unknown as LLMSuccess` at line 220. Loyalty drafts have `earn_mode`, `earn_rate_points_per_dollar`, `earn_points_per_order`, and a `rewards[]` array of `{ name, menu_item_id, point_cost }` (confirm exact keys in the file — adjust below to match).

- [ ] **Step 1: Inspect the parsed field names**

Read `loyalty-composer.service.ts` lines 100-220 — note the `LLMSuccess` shape and the snake_case keys for earn config + rewards. Use the real names in Step 3.

- [ ] **Step 2: Write the failing test**

```ts
// src/loyalty/loyalty-composer.service.spec.ts
import { validateParsedLoyaltyDraft } from './loyalty-composer.service';

const MENU = { itemIds: new Set(['item_1', 'item_2']) };

describe('validateParsedLoyaltyDraft', () => {
  it('rejects a reward referencing an unknown menu item', () => {
    const res = validateParsedLoyaltyDraft(
      { earn_mode: 'PER_DOLLAR', earn_rate_points_per_dollar: 1, rewards: [{ name: 'Free X', menu_item_id: 'nope', point_cost: 100 }] },
      MENU,
    );
    expect('error' in res).toBe(true);
  });

  it('rejects a non-positive point cost', () => {
    const res = validateParsedLoyaltyDraft(
      { earn_mode: 'PER_DOLLAR', earn_rate_points_per_dollar: 1, rewards: [{ name: 'Free X', menu_item_id: 'item_1', point_cost: 0 }] },
      MENU,
    );
    expect('error' in res).toBe(true);
  });

  it('rejects an unknown earn mode', () => {
    const res = validateParsedLoyaltyDraft({ earn_mode: 'PER_VISIT', earn_rate_points_per_dollar: 1, rewards: [] }, MENU);
    expect('error' in res).toBe(true);
  });

  it('passes a clean draft through', () => {
    const res = validateParsedLoyaltyDraft(
      { earn_mode: 'PER_DOLLAR', earn_rate_points_per_dollar: 2, rewards: [{ name: 'Free X', menu_item_id: 'item_2', point_cost: 100 }] },
      MENU,
    ) as any;
    expect(res.rewards).toHaveLength(1);
  });
});
```

- [ ] **Step 3: Run to verify failure**

Run: `cd courier-api && yarn test src/loyalty/loyalty-composer.service.spec.ts`
Expected: FAIL — `validateParsedLoyaltyDraft` not exported.

- [ ] **Step 4: Implement and wire it**

```ts
interface LoyaltyMenuRefs {
  itemIds: Set<string>;
}

/**
 * Hard validation for the parsed loyalty draft (same untrusted-parse posture as
 * the coupon composer). Earn mode must be a known enum, earn values sane, and
 * every reward must reference a real menu item with a positive point cost.
 */
export function validateParsedLoyaltyDraft(
  obj: Record<string, unknown>,
  menu: LoyaltyMenuRefs,
): Record<string, unknown> | { error: string; suggestions: string[] } {
  const reject = (error: string, suggestions: string[] = []) => ({ error, suggestions });

  if (obj.earn_mode !== 'PER_DOLLAR' && obj.earn_mode !== 'PER_ORDER') {
    return reject('I can set points per dollar or per order. Which would you like?', ['1 point per dollar', '10 points per order']);
  }

  const rate = obj.earn_mode === 'PER_DOLLAR' ? obj.earn_rate_points_per_dollar : obj.earn_points_per_order;
  if (rate != null && (typeof rate !== 'number' || rate < 0)) {
    return reject('The earn rate looks off. Try restating it.', ['1 point per dollar']);
  }

  const rewards = Array.isArray(obj.rewards) ? obj.rewards : [];
  for (const r of rewards) {
    const reward = r as { menu_item_id?: unknown; point_cost?: unknown };
    if (typeof reward.menu_item_id !== 'string' || !menu.itemIds.has(reward.menu_item_id)) {
      return reject("One of the rewards points at an item that isn't on your menu.", []);
    }
    if (typeof reward.point_cost !== 'number' || reward.point_cost <= 0) {
      return reject('Each reward needs a positive point cost.', ['100 points for a free side']);
    }
  }

  return obj;
}
```

Wire it into `compose` right after `parseLLMResponse` succeeds (mirroring Task 14): build `LoyaltyMenuRefs` from the menu items the service already loads, and return `{ ok: false, error, suggestions }` if validation returns an error.

- [ ] **Step 5: Run + build**

Run: `cd courier-api && yarn test src/loyalty/loyalty-composer.service.spec.ts && yarn build`
Expected: PASS (4 tests) + build succeeds.

- [ ] **Step 6: Commit**

```bash
cd courier-api && git add src/loyalty/loyalty-composer.service.ts src/loyalty/loyalty-composer.service.spec.ts
git commit -m "feat(loyalty): hard-validate parsed loyalty draft (structured-output gap)"
```

---

## Final verification

- [ ] **Frontend full suite**

Run: `cd courier-web && yarn test && yarn build`
Expected: all tests pass; build clean.

- [ ] **Backend full suite**

Run: `cd courier-api && yarn test && yarn build`
Expected: all tests pass; build clean.

- [ ] **End-to-end manual pass** (app running)

Walk all four dashboard surfaces against the spec's Acceptance section:
- Menu: regression — identical to the pilot.
- Promos: bar → pending dashed card → Confirm; tweak by re-submit; no Advanced drawer.
- Loyalty: bar → pending program card → Confirm; ProgramForm/RewardCatalog still immediate.
- Newsletters: bar → preview card → strip "Send · to N subscribers"; sends.
- Server: confirm (via logs/network) that menu/storefront chat requests run on Sonnet regardless of any client `model`; that a coupon with a bogus item reference or a BOGO without a free item is rejected at compose time.

- [ ] **Open the PRs** (one per repo) when both suites are green, per the `superpowers:finishing-a-development-branch` skill.

---

## Notes on test strategy

This codebase unit-tests components and hooks (e.g. `ConfirmStrip.test.tsx`, `use-menu-change-set.test.tsx`) and services on the backend, but has **no page-level test harness** — the menu pilot was verified live. This plan follows suit: the genuinely unit-testable units (pure mapping helpers, `useOneShotEngine`, the `CommandBar` shell with a stub engine, `ConfirmStrip`, `modelForAgentType`, the two `validateParsed*` functions) are TDD'd; the page reskins (Tasks 5, 8, 10, 12) and the adapter wiring (Task 3) are verified manually with the explicit checklists above. If you want page-level coverage, the highest-value addition is a render test per page asserting the bar mounts and a typed submit produces a pending card — but that requires a Clerk + QueryClient + router test wrapper this repo doesn't yet have, so it's out of scope here.
