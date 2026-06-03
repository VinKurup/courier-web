# Unified Command Bar — Dashboard AI Consolidation

**Date:** 2026-06-03
**Status:** Design approved, ready for implementation planning
**Pilot scope:** Menu page (full pattern specified; Menu implemented first)

---

## Problem

The dashboard has grown several different front doors to the same underlying capability ("tell the AI what you want"), and they don't agree with each other:

- **Two grammars.** Promos/loyalty/newsletters use a one-shot *composer* (single input → structured card → confirm). Menu and storefront use a persistent *chat sidebar* (`AgentChat`, streaming bubbles + tool-activity lines). The same conceptual action has opposite ergonomics depending on the page.
- **Chat's status flips per page.** Primary on menu/storefront, demoted behind an "Advanced ›" drawer on promos, absent on loyalty/newsletters. Users can't form a stable mental model of when to chat vs. type one line.
- **Commit rituals differ.** Promos/loyalty confirm a card, newsletter previews then sends, storefront drafts then publishes, and **menu writes immediately with no confirm step at all.**
- **No app identity.** The lack of one consistent interaction surface costs the product the cohesion users instinctively look for.

## Goals

1. One consistent AI interaction surface across every dashboard page — the app's signature gesture.
2. The page's existing view stays the hero; the AI surface is a slim control strip, not a competing panel.
3. One consistent commit ritual: **propose → review → confirm**, everywhere.
4. Preserve full agentic power for open-ended work (menu/storefront) without making a chat thread the default surface.

## Non-goals (explicitly out of scope for this spec)

- Building the **onboarding / cold-start agent** (the heavy, do-everything engine that stands up a new account). It is the future home of the "big agent," specified at a high level here but built in a later effort.
- An **org-wide agent** / global command router that acts across domains from anywhere. Considered and rejected for now (intent-routing complexity + off-screen action erodes trust).
- Reworking direct-manipulation controls (drag-reorder, stock toggle). They stay; see the direct-vs-bar boundary below.

---

## The model: one bar, view stays hero

A single **`CommandBar`** component, **bottom-docked and floating**, on every dashboard page. Behind it sits one of two **engines**, chosen per page. The user never sees which.

- **One-shot engine** — promos, loyalty, newsletters. Text → one structured-output call → a proposal. Wraps today's `use-promo-composer` / `use-loyalty-composer` / `use-newsletter-composer` hooks.
- **Agentic engine** — menu, storefront. Text → multi-turn tool loop → one or more proposals. Wraps today's `use-agent-chat`.

The "big agent" doesn't disappear — it moves from *being a chat sidebar* to *sitting behind the bar* (door vs. room), and its open-ended cold-start form becomes the future onboarding engine.

### Why bottom dock (vs. top)

The conversation model (below) accumulates over the session and expands upward. A bottom bar hosts both the input and the rising thread in one place as an overlay — collapsed = pristine view, expanded = history right where the cursor is. A top bar has nowhere good to put an accumulating thread (it pushes the hero view down or strands history above the input). Bottom also matches the pattern every modern AI app has trained users on.

---

## Interaction spec

### Bar states

1. **Idle** — empty pill input, bottom-center, floating over the view with a soft shadow. Attach + gallery affordances on menu/storefront only (carried over from `AgentChat`).
2. **Working** — a one-line status inside the bar ("Adding Margherita… ✓"), reusing the existing `tool-language.ts` inflight labels and `ActivityLine` phrasing.
3. **Agent reply** — when the engine has something to say or ask, a **single reply bubble** appears just above the bar. Multi-turn back-and-forth auto-expands the thread.

### Conversation: the tucked thread

- Day-to-day, nothing piles up over the view.
- The full conversation accumulates in a thread that **expands upward on ▲** and **collapses back to a pristine view**. Persists for the session.
- Promos/loyalty rarely need the thread; menu/storefront lean on it for back-and-forth and (later) cold-start.

### Commit ritual: propose → review → confirm

- Every **bar-driven** action produces a **proposal that lands in the view**:
  - Menu → pending dashed row(s) in the list, in place.
  - Promos → the offer card in the list.
  - Loyalty → the program card. Newsletters → the preview card.
  - Storefront → changed sections in the live preview.
- A **single confirm strip** sits just above the bar: *"N changes ready · Discard / Confirm."* Same component, same position, every page. Multiple edits **stack into one confirm**.
- **Storefront keeps its extra Publish step** (confirm = apply to draft; publish = go live). This is the one page with a public/draft split, not an inconsistency.
- **Newsletters**: confirm strip resolves to **Send** (with live audience count, as today).

### The direct-vs-bar boundary (important)

The propose→confirm ritual governs **bar-driven (agent) changes only**. **Direct-manipulation controls stay immediate and optimistic** — drag-reorder categories/items, toggle stock on the menu, toggle/delete on the offers list. Forcing a confirm on a stock toggle would be hostile, and these are direct schema edits that never needed an agent in the first place. So the view keeps its snappy hand controls; the bar adds a staged layer on top of them. This also resolves the "the composer might cut into the views" worry: the view and its own controls are untouched; the bar is additive.

---

## Architecture

### `CommandBar` component (new, shared)

Owns: the floating input, attach/gallery affordances, collapsed/expanded thread, in-bar status line, the reply bubble, and the confirm strip. It is **engine-agnostic** — it renders state and forwards user intent to an injected engine adapter.

### Engine adapter interface

A small interface both engine families implement, so `CommandBar` doesn't care which is behind it:

- `submit(text, attachments?)` — kick off a turn.
- Observable state: `status` (`idle | working`), streaming `replyText`, `threadMessages[]`, `pendingChanges[]` (the proposals), and per-page error.
- `confirm()` / `discard()` — commit or drop the staged proposals.
- `expandable: boolean` — whether the thread affordance is offered (true for agentic, effectively unused for one-shot).

**One-shot adapter** wraps the existing composer hooks: `pendingChanges` is the single draft card; `confirm()` calls the existing `/confirm` (or `/activate` / `send`) endpoint by draft id. No thread.

**Agentic adapter** wraps `use-agent-chat`: `threadMessages` is the streamed history; `pendingChanges` are the staged operations (see Menu plumbing); `confirm()` applies the staged change-set.

### Model selection (lives in the engine adapter, server-authoritative)

Model choice is a property of the **engine**, not the bar — the `CommandBar` is model-agnostic, so the spread can be tuned per surface without touching the shared component. Three corrections to the current setup, to be folded in as the adapters are built:

- **(a) Keep the cheap/capable split, but re-derive it on the right axis.** One-shot composers stay on a cheap model (`moonshotai/kimi-k2` today) because the work is schema translation guarded by the confirm card + server-computed risk flags. Agentic engines (menu, storefront) stay on Sonnet — not for "intensity" but for **multi-turn tool-calling reliability** (small models drop tool calls / hallucinate args). The staged-changes work makes the menu agent's job harder, reinforcing this. The future onboarding agent is a Sonnet/Opus candidate.
- **(b) Pull newsletter out of the cheap bucket.** It is prose/brand-voice work, not schema translation, and has no "confirm catches the error" net for mediocre copy. A/B it against a stronger model before settling.
- **(c) Close the structured-output gap on money composers.** `kimi-k2`'s OpenRouter providers don't support `json_object` response_format ([coupon-composer.service.ts](../../../courier-api/src/coupons/coupon-composer.service.ts), [loyalty-composer.service.ts](../../../courier-api/src/loyalty/loyalty-composer.service.ts)), so discount/eligibility/BOGO fields are parsed from free-form output with no enforced schema. Either move to a cheap model that supports structured outputs, or add hard server-side validation + repair on the parsed draft. This is a bigger reliability hole than the model tier.
- **(d) Make agent model server-authoritative per `agentType`.** Today the agentic model is supplied by the client (`dto.model`; [agent.service.ts](../../../courier-api/src/agent/agent.service.ts) only overrides for promo), which is a cost/abuse vector and means the "menu/storefront = Sonnet" guarantee isn't enforced anywhere. Pick the model server-side from `agentType`, the way tax rates and refund logic are server-owned.

**Consolidation caveat:** once every surface shares one bar and one ritual, a capability gap between engines becomes *more perceptible* — if a cheap surface feels worse at understanding phrasing, the unified front door makes the seam show. The cheap end must be **reliable**, not merely cheap.

### What `AgentChat` becomes

`AgentChat`'s rendering (bubbles, `TurnSummary`, `ActivityLine`, markdown, attach/gallery, coupon `PromoCard`) is **reused inside the expanded thread**, not as a permanent sidebar. The sidebar layout in `menu.tsx` and `storefront.tsx` is removed; the agentic adapter feeds the same renderers into the `CommandBar` thread.

---

## Menu pilot (first implementation)

### Layout change

- Remove the `w-96` right-hand `AgentChat` sidebar from `menu.tsx`.
- `MenuStatePanel` (categories/items list, drag-reorder, stock toggle) becomes full-width and stays the hero.
- Mount `CommandBar` bottom-docked with the **agentic adapter** (`agentType: 'menu'`).

### Staged-changes plumbing (the one real piece of new backend)

Today the menu agent's write tools (`CreateCategory`, `CreateItem`, attach modifiers, etc.) mutate live tables immediately. To honor propose→confirm, they must **stage** instead:

- **Recommended approach — staged change-set.** Bar-driven menu writes produce a server-side **menu change-set draft** (a batch of proposed operations), mirroring the existing coupon-draft pattern (`CreateCouponDraft` → `confirmCouponDraft`) but as a multi-operation batch with the same short TTL/expiry semantics. The client renders the pending state by **overlaying the change-set on the live menu** (pending dashed rows). **Confirm** calls a new endpoint that applies the operations **transactionally**; **Discard** drops the draft. Risk flags (if any) surface on the proposal the same way coupon `riskFlags` do — server-computed, not agent-suppressible.
- This keeps the safety property identical to every other surface: nothing commits without an explicit click, and the defense lives outside the agent's reach.
- Direct-manipulation menu controls (reorder, stock) bypass staging and write immediately, as today.

### Acceptance for the pilot

- Typing a menu change into the bar produces pending rows in the list + the confirm strip; nothing persists until Confirm.
- Multiple changes in one or several turns stack into one Confirm.
- The thread expands/collapses; collapsed view is pristine and full-width.
- Drag-reorder and stock toggle still work immediately.
- A first user can add an item, see it pending, and confirm — without ever opening the thread.

---

## Rollout

1. **Menu pilot** — build `CommandBar` + agentic adapter + menu staged change-set. Prove the pattern and get first-user signal.
2. **One-shot pages** — reskin promos/loyalty/newsletters onto `CommandBar` + confirm strip (engine already stages; mostly surface work). Retire the "Advanced ›" drawer; the thread replaces it.
3. **Storefront** — agentic adapter + preview proposals + keep Publish.
4. **Later, separate spec** — the onboarding / cold-start engine.

---

## Open questions / risks

- **Change-set granularity & conflict.** If a bar-driven change-set is pending and the operator makes a direct edit (e.g., toggles stock) on an item the change-set also touches, how do we reconcile on Confirm? Proposed default: direct edits win for their field; change-set applies the rest; flag genuine collisions. Needs eng-review.
- **Expiry UX.** Coupon drafts expire after ~10 min. A half-built menu change-set expiring mid-review is more annoying than a single coupon. Consider a longer TTL or refresh-on-activity for menu change-sets.
- **Floating-bar occlusion.** The bar + confirm strip cover the bottom slice of the view; ensure the list has bottom padding so the last row is never hidden.
- **Thread scope.** Per-session only (no persisted transcript) for the pilot — confirm that's acceptable before building persistence.

## Out of scope

Onboarding/cold-start agent build, org-wide agent/global router, changes to direct-manipulation controls, persisted cross-session chat history.
