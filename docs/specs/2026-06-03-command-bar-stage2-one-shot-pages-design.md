# Command Bar Stage 2 — One-Shot Pages onto the Unified Bar

**Date:** 2026-06-03
**Status:** Design approved, ready for implementation planning
**Parent spec:** [2026-06-03-unified-command-bar-design.md](./2026-06-03-unified-command-bar-design.md)
**Scope:** Rollout stage 2 — promos, loyalty, newsletters. Plus the engine-adapter
extraction the menu pilot deferred, and two server reliability fixes.

---

## Context

The menu pilot (rollout stage 1) shipped and merged to `main` in both repos
(courier-web, courier-api). It proved the propose → review → confirm pattern, but
took a shortcut: `CommandBar` hardcodes the agentic engine (`useAgentChat` +
`useMenuChangeSet`) instead of the engine-agnostic shell the parent spec assumes
(parent spec, Architecture → "Engine adapter interface"). The adapter abstraction
was never extracted.

So stage 2 is not pure surface work. It must first generalize `CommandBar` into the
engine-agnostic shell, then build the one-shot adapter and reskin the three
composer pages onto it. This is the cheapest moment to extract the seam — the menu
is currently the only consumer to migrate.

### Decisions locked during brainstorming

1. **Full adapter extraction now**, migrating the menu wiring into an agentic
   adapter (not a minimal seam, not a parallel one-shot path).
2. **In-view pending cards** for all three one-shot pages (full parent-spec
   fidelity), not a relocated composer card.
3. Server corrections **(d) server-authoritative model** and
   **(c) structured-output hardening on money composers** are in scope.
   Correction (b) newsletter model A/B is **deferred** to a fast-follow.
4. **Promos goes composer-only**: the agentic "Advanced ›" drawer
   (`agentType: 'promo'`) is retired from the dashboard. Iteration happens via
   re-submit/tweak. The `agentType: 'promo'` backend agent stays in place but
   unused by the dashboard.

---

## A. The engine-adapter seam (core refactor)

`CommandBar` becomes a pure shell that renders an injected adapter and forwards
user intent. One interface, two implementations.

```ts
interface PendingChange {
  id: string
  label: string        // short line for the strip / overlay
  summary?: string
}

interface ThreadMessage {
  role: 'user' | 'assistant'
  content: string
}

interface Attachment {
  url: string
  kind: 'pdf' | 'image'
  filename: string
}

interface EngineAdapter {
  submit(text: string, attachments?: Attachment[]): void
  status: 'idle' | 'working'
  replyText: string | null            // streaming text — agentic only, null for one-shot
  threadMessages: ThreadMessage[]     // [] for one-shot
  pendingChanges: PendingChange[]     // drives confirm strip + in-view proposals
  error: string | null
  confirm(): void
  discard(): void
  busy: boolean                       // mid confirm/discard (or mid-compose) — disables strip
  expandable: boolean                 // whether the thread affordance is offered
  capabilities: { attachments: boolean }  // attach/gallery affordances
  commitLabel?: 'Confirm' | 'Send'    // strip verb (default 'Confirm')
  commitDetail?: string               // e.g. "to 1,240 subscribers"
}
```

`CommandBar`'s new prop is `engine: EngineAdapter` plus a `placeholder` string. It:

- gates the tucked thread on `expandable` + non-empty `threadMessages`,
- gates the paperclip/gallery buttons on `capabilities.attachments`,
- renders the `ConfirmStrip` from `pendingChanges.length` / `confirm` / `discard`
  / `busy`, with `commitLabel` + `commitDetail`,
- shows the in-bar status line from `status`,
- shows the reply bubble / streaming text from `replyText`.

The attachment-upload logic (`/v1/uploads/menu-source`, paste handler, asset
picker) stays inside `CommandBar` but only mounts when
`capabilities.attachments` is true. The bar keeps owning local input state,
expand/collapse state, and attachment chips; all engine state comes through the
adapter.

**Files:** `src/components/dashboard/CommandBar.tsx` (refactor),
new `src/hooks/engine-adapter.ts` (the interface + shared types).

---

## B. Agentic adapter — menu migration (behavior-preserving)

`useAgenticEngine({ agentType, restaurantId, context }): EngineAdapter` lifts
today's `CommandBar` internals into a hook with no visible change:

- wraps `useAgentChat({ agentType, onStreamEnd })` and `useMenuChangeSet(restaurantId)`,
- `threadMessages` = chat messages; `replyText` = streaming text blocks,
- `status` = `isStreaming ? 'working' : 'idle'`,
- `pendingChanges` = `changeSet.ops` mapped to `{ id, label }`,
- `confirm`/`discard`/`busy` = the change-set's `confirm`/`discard`/`isMutating`,
- `expandable: true`, `capabilities.attachments: true`,
- `submit(text, attachments)` builds the attachment-marker message (moved from the
  bar) and calls `sendMessage(final, context)`.

Menu's in-view rendering (pending dashed overlay rows) is **untouched** — it
already derives from the change-set, independent of the bar. Menu page becomes:

```tsx
const engine = useAgenticEngine({ agentType: 'menu', restaurantId: restaurant.id, context: MENU_CONTEXT })
<CommandBar engine={engine} placeholder="Add a Margherita pizza, $14…" />
```

This is the highest-risk edit. Treated as a strict refactor: regression-verify
against the live menu pilot (add item → pending row → confirm; multi-op stack;
attach/gallery/paste; thread expand/collapse).

**Files:** `src/hooks/use-agentic-engine.ts` (new), `src/routes/dashboard/menu.tsx`.

---

## C. One-shot adapter

`useOneShotEngine(config): EngineAdapter` adapts any composer hook to the
interface. The three composers differ in verbs (confirm vs send,
onActivated vs onSent, cancel/reset), so the config normalizes them:

```ts
useOneShotEngine({
  draft,            // composer.draft | null
  isComposing,      // → status 'working'
  busy,             // mid confirm/send → disable strip
  error,            // composer error message (string | null)
  submit,           // (text) => void — fresh compose
  tweak,            // (text) => void — re-compose carrying priorDraftId
  commit,           // confirm() | send()
  discard,          // reset()/cancel()
  toPendingChange,  // (draft) => PendingChange
  commitLabel,      // 'Confirm' | 'Send'
  commitDetail,     // optional subtitle (newsletter audience count)
})
```

Behavior:

- `submit(text)` routes to `tweak(text)` when a draft already exists, else
  `submit(text)`. This is the iteration path that replaces the retired drawer —
  type a refinement while a draft is pending and it re-composes carrying
  `priorDraftId`.
- `pendingChanges = draft ? [toPendingChange(draft)] : []` (always 0 or 1).
- `threadMessages: []`, `replyText: null`, `expandable: false`,
  `capabilities.attachments: false`.

No backend change — this is a thin client wrapper over the existing
compose/confirm hooks.

**Files:** `src/hooks/use-one-shot-engine.ts` (new).

---

## D. In-view pending proposals

Each page renders its existing view plus the pending draft as a dashed proposal
card. The page owns the composer hook; its `draft` feeds both the in-view card
and (via `useOneShotEngine`) the bar's `pendingChanges` — single source of truth.

- **promos.tsx** — pending coupon renders as a dashed `PromoCard` at the top of
  the offers list. The standalone `PromoComposer` panel **and** the Advanced
  drawer (`AgentChat agentType="promo"`) are removed.
- **loyalty.tsx** — pending program renders as a dashed version of the program
  card. `ProgramForm` + `RewardCatalog` (direct manipulation) stay immediate.
- **newsletters.tsx** — pending preview card (subject + body iframe) renders in
  place; the `PastNewsletters` list stays below. Strip verb = **Send** with live
  audience count as `commitDetail`.

Inline confirm/activate/send buttons come off the card components, gated behind a
`pending` prop (card renders read-only when staged); commit flows only through the
`ConfirmStrip`.

**Files:** `src/routes/dashboard/{promos,loyalty,newsletters}.tsx`,
`PromoCard`/`LoyaltyDraftCard`/newsletter-preview components (add `pending` prop),
retire `PromoComposer.tsx` / `LoyaltyComposer.tsx` / `NewsletterComposer.tsx`
panels (or reduce them to the in-view card).

---

## E. ConfirmStrip enhancement

Add two optional props to the existing shared component:

- `label?: string` (default `'Confirm'`) — the commit-button verb.
- `detail?: string` — a subtitle next to the count (e.g. "to 1,240 subscribers").

Busy text derives from the label (`Confirm` → "Confirming…", `Send` →
"Sending…"). Everything else unchanged; menu/promos/loyalty pass nothing and keep
today's appearance.

**Files:** `src/components/dashboard/ConfirmStrip.tsx`.

---

## F. Server correction (d) — server-authoritative model

[agent.service.ts:121](../../../courier-api/src/agent/agent.service.ts#L121)
currently derives `effectiveModel = isPromo ? COMPOSER_MODEL : model`, where
`model` comes from the client (`dto.model`). Replace with a server-side map keyed
on `agentType` and stop trusting the client value:

```ts
function modelForAgentType(agentType: 'menu' | 'storefront' | 'promo'): string {
  switch (agentType) {
    case 'menu':
    case 'storefront':
      return AGENT_MODEL          // Sonnet (exact OpenRouter slug pinned in planning)
    case 'promo':
      return COMPOSER_MODEL       // kimi-k2
  }
}
```

`dto.model` is dropped from the trust path (accept-and-ignore, or remove from the
DTO). This enforces the "menu/storefront = Sonnet" guarantee server-side and
closes the cost/abuse vector — the same posture as server-owned tax rates and
refund logic.

**Files:** `courier-api/src/agent/agent.service.ts`, `composer-model.ts` (add the
`AGENT_MODEL` constant), the chat DTO.

---

## G. Server correction (c) — structured-output hardening on money composers

[coupon-composer.service.ts:201](../../../courier-api/src/coupons/coupon-composer.service.ts#L201)
validates only `discount_type` / `discount_value`, then casts the rest
`as unknown as LLMSuccess`. Every other field — `minOrderInCents`, `maxUsages`,
`perCustomerLimit`, `itemRestrictions`, `freeItem`, `customerEligibility`,
`startsAt`/`expiresAt` — is unvalidated. kimi-k2's OpenRouter providers don't
support `json_object`, so there's no schema enforcement at the model layer either.

Add a strict `validateDraft(obj, menu)` pass to both the coupon and loyalty
composers, run after `parseLLMResponse`:

- coerce/range-clamp where safe (negative amounts → reject; out-of-range percent →
  clamp + risk flag),
- verify item references in `itemRestrictions` / `freeItem` / loyalty rewards
  resolve to real menu items,
- require `freeItem` iff `discountType === 'BOGO'`,
- validate enum fields (`discountType`, eligibility) and parse dates,
- on unrecoverable violation, return the existing clarifying-error shape
  (`{ error, suggestions }`) instead of a malformed draft.

Risk flags stay server-computed (not agent-suppressible). Keep no-`response_format`
(kimi limitation) but stop trusting the parsed shape. Hand-rolled validators match
the existing parse-function style; `class-validator` is available but these are
internal parse results, not request DTOs, so a dedicated function reads cleaner.

**Files:** `courier-api/src/coupons/coupon-composer.service.ts`,
`courier-api/src/loyalty/loyalty-composer.service.ts`, plus their spec files.

---

## Implementation phasing

1. `EngineAdapter` interface + `CommandBar` shell refactor + `useAgenticEngine`
   (menu behavior-preserving) → regression-verify the menu pilot.
2. `useOneShotEngine` + `ConfirmStrip` label/detail.
3. Promos reskin (retire Advanced drawer + composer panel, in-view pending card).
4. Loyalty reskin.
5. Newsletters reskin (Send verb + audience count).
6. Server (d) model authority.
7. Server (c) composer validation hardening.

Phases 1–5 are courier-web; 6–7 are courier-api. Each phase is independently
shippable; 1 must land before 2–5.

---

## Acceptance

- **Menu (regression):** add item → pending row + strip; multi-op stack into one
  Confirm; attach/gallery/paste still work; thread expands/collapses. No visible
  change from the pilot.
- **Promos:** typing a promo into the bar produces a pending dashed offer card in
  the list + the confirm strip; nothing persists until Confirm; tweak by
  re-submitting; no Advanced drawer remains.
- **Loyalty:** typing a program change produces a pending program card + strip;
  ProgramForm/RewardCatalog still write immediately.
- **Newsletters:** typing produces a pending preview card; strip reads "Send · to
  N subscribers"; Send fans out as today.
- **Server (d):** menu/storefront chat uses Sonnet regardless of any client-sent
  model; promo uses the composer model.
- **Server (c):** a coupon/loyalty draft with an unresolvable item reference, a
  BOGO without a free item, or an out-of-range value is repaired or rejected
  before it reaches the confirm card.

## Out of scope (carried from parent spec)

Storefront reskin (rollout stage 3), onboarding/cold-start agent, org-wide
router, persisted cross-session thread history, newsletter model A/B (correction
b — fast-follow), changes to direct-manipulation controls.
