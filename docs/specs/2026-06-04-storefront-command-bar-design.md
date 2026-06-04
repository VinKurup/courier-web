# Storefront → Unified CommandBar (Rollout Phase 3)

**Date:** 2026-06-04
**Status:** Design approved, ready for implementation planning
**Parent spec:** [2026-06-03-unified-command-bar-design.md](./2026-06-03-unified-command-bar-design.md)
**Scope:** Migrate the storefront dashboard page onto the unified `CommandBar`. Frontend-only across two repos (`courier-web`, `storefront-web`); **no backend changes.**

---

## Context

Phases 1 (menu pilot) and 2 (promos/loyalty/newsletters) shipped to `main`. The shared `CommandBar` + `EngineAdapter` pattern exists; menu uses the **agentic engine** (wraps `use-agent-chat`), the one-shot pages use the **one-shot engine** (wraps the composer hooks). Phase 3 brings storefront — the second agentic surface — onto the same bar and retires its `w-96` AgentChat sidebar.

### Why storefront is different from menu

Menu had **no draft tier**, so the pilot built a brand-new server-side staged change-set (cache-backed, transactional confirm). Storefront **already has a draft→publish split**: the agent's content tools write to a DB-backed `draft` immediately, the operator reviews, and `publishStorefront` promotes draft → published. The "not yet live" safety already exists. So phase 3 does **not** add a staging layer — it maps the bar's commit ritual onto the existing draft/publish endpoints.

Relevant existing pieces (verified):

- Backend draft model: `Storefront.draft` (JSON patch) + `draftUpdatedAt`; content fields = `theme, sections, header, footer, seoTitle, seoDescription, faviconUrl`. Settings (`subdomain`, `customDomain`, `isLive`) bypass the draft.
- Endpoints: `GET /brand/storefront` (returns the effective merged storefront — draft on published — plus `resolvedFonts`, `hasDraft`, `draftUpdatedAt`; reads the DB directly, **no token cache**), `POST /brand/storefront/publish`, `POST /brand/storefront/discard`, `POST /brand/storefront/preview-token`.
- Dashboard page: `courier-web/src/routes/dashboard/storefront.tsx` — split layout, `w-96` AgentChat sidebar, Preview/Settings tabs, iframe preview at `${publicHost}/preview?token=…&v=<previewVersion>`, draft banner with Publish/Discard.
- Public renderer: `storefront-web` (separate repo, **no monorepo**). `/preview` route fetches via token and renders `<StorefrontView data={…} />`. `StorefrontView` takes its data as a prop and does not fetch itself; `useTheme(theme)` applies colors/fonts.

---

## Goals

1. Storefront uses the same bottom-docked `CommandBar` + confirm strip as every other dashboard page.
2. The live preview reliably reflects the current draft after **every** agent turn and manual edit.
3. Reuse the existing draft/publish backend with zero new backend.

## Non-goals

- No server-side storefront change-set / staging layer (the draft already is the not-live state).
- No extraction of the storefront renderer into a shared package (rejected — see Deviation 2).
- No changes to the onboarding/cold-start agent, the storefront agent's tools, or direct-manipulation Settings editors.

---

## Decisions

### D1 — Commit model: two-tier, Confirm = Publish

The agent's content tools keep writing to the **draft** as they do today. The unified confirm strip maps onto the existing endpoints:

| ConfirmStrip action | Storefront mapping |
|---|---|
| Confirm | `publishStorefront()` (draft → live) |
| Discard | `discardStorefrontDraft()` (drop the whole draft) |
| Label | **"Unpublished changes"** (no numeric count) |

The strip is shown whenever `hasDraft` is true. Because both the agent's tools **and** the Settings-tab manual editors write to the same draft, the strip covers **both** under one Publish gesture — it effectively absorbs today's "Unpublished changes" banner.

**Accepted trade-off (whole-draft semantics):** Confirm publishes the *entire accumulated draft* (including any manual edits, possibly from a prior session), and Discard drops the *whole draft*, not just the last turn. This differs from menu's change-set, which discards only staged ops. Accepted for the pilot: operators iterate-then-publish within a session; drafts are not long-lived partial artifacts.

### D2 — Storefront agentic engine adapter

A storefront configuration of the agentic engine (new `useStorefrontEngine`, or a config variant of `useAgenticEngine`) implementing `EngineAdapter`:

- `submit`, `threadMessages`, `replyText`, `status`, attachments — from `use-agent-chat` (identical to menu).
- `pendingChanges` — derived from `hasDraft` (present when an unpublished draft exists). Drives strip visibility only; there is no per-op list.
- `confirm()` → `publishStorefront()`; `discard()` → `discardStorefrontDraft()`.
- `commitLabel: 'Publish'`; new optional no-count strip label (see D3).
- `capabilities.attachments: true` (image upload / ingestion); `expandable: true`.
- `busy` true while publish/discard is in flight.
- Exposes an **`onStreamEnd`** passthrough (already emitted by `use-agent-chat`; menu doesn't consume it) so the page can react when a turn finishes (refetch + push preview — see D4).

### D3 — ConfirmStrip no-count label

`ConfirmStrip` currently renders "N changes ready". Add an optional adapter-supplied label override (e.g. `commitSummary?: string`) so storefront reads **"Unpublished changes · Discard / Publish"** instead of a fabricated count. Menu/one-shot behavior unchanged when the override is absent.

### D4 — Preview: postMessage live-push (reliability fix)

The current iframe refresh (bump `previewVersion` → reload → re-fetch the token-resolved `/preview` endpoint) is **unreliable**: after publishing once, a subsequent draft frequently fails to appear without a full page reload (token-resolved preview endpoint is server-cacheable; reload-on-`v`-change is not deterministic). The preview must not depend on re-fetch or reload.

**Mechanism — the dashboard pushes the draft into the iframe; the iframe never reloads after initial load.**

`storefront-web` `/preview` route:
- On mount: fetch via token as today → `{ storefront, restaurant, menu }` → render `StorefrontView`. Hold the data in state.
- Add a `message` listener. Validate `event.origin` against a configured dashboard origin (`VITE_DASHBOARD_ORIGIN`). On `{ type: 'storefront:preview-update', storefront }`, merge into state (`setData(prev => ({ ...prev, storefront }))`) and re-render. `useTheme` re-applies automatically.
- On mount, `window.parent.postMessage({ type: 'storefront:preview-ready' }, '*')` (handshake) so the dashboard pushes current state without racing the listener attach.

`courier-web` dashboard `storefront.tsx`:
- Keep the iframe loaded via token, but **stop bumping `previewVersion` / never reload it** after initial load.
- On receiving `storefront:preview-ready` (validate `event.origin` === the storefront public host the dashboard built), push the current storefront content.
- On engine `onStreamEnd`, on manual Settings-edit success, and on discard: refetch `GET /brand/storefront`, then `iframeRef.current.contentWindow.postMessage({ type: 'storefront:preview-update', storefront: { theme, sections, header, footer, seoTitle, seoDescription, faviconUrl } }, storefrontOrigin)`.
- Publish is a visual no-op (the preview already shows the draft); it only flips `hasDraft` off, hiding the strip.

**Why reliable:** no re-fetch, no reload, no token/server/browser cache in the update path — the dashboard pushes content it already holds from a DB-direct query. Updates are instant and deterministic on every turn.

**Known limitation:** restaurant/menu changes made mid-session elsewhere are not pushed (only storefront content is). This is not the storefront-editing flow; a manual page reload re-fetches everything. Noted, not addressed in the pilot.

### D5 — Layout

- Remove the `w-96` AgentChat sidebar from `storefront.tsx`.
- Preview/Settings tabbed area becomes full-width and stays the hero.
- Mount `CommandBar` bottom-docked with the storefront agentic engine.
- Add bottom padding to the tab container so the floating bar + confirm strip never occlude content.
- Settings tab is unchanged: theme / asset / ingestion / SectionComposer / header / footer editors stay as immediate direct-manipulation writes to the draft (per the parent spec's direct-vs-bar boundary). Their saves trigger the same preview push (D4) and surface in the confirm strip via `hasDraft`.
- Suggested prompts (`STOREFRONT_PROMPTS`): carry into the `CommandBar` idle state **only if** the existing CommandBar already renders idle suggestions for menu; otherwise drop for the pilot rather than add a new surface. Confirm against `CommandBar.tsx` during planning.

---

## Deviations from the parent command-bar spec

1. **Two-tier, not three-tier.** The parent spec described storefront as "confirm = apply to draft; publish = go live" (three tiers). We ship **two-tier: Confirm = Publish.** Leaner, reuses the draft backend, and the operator still previews the draft before committing (preview shows the draft between edit and publish). Granular per-turn discard is given up; whole-draft Discard is accepted (D1).
2. **No in-tree dashed overlay for pending changes.** Menu overlays pending rows in the React tree. Storefront's renderer lives in a separate repo with a global-DOM theme system; rendering it in-tree would require extracting a shared `storefront-ui` package + scoping the theme + isolating Tailwind + code-splitting OrderFlow (~2–3 sprints). Rejected for the pilot. Pending changes are shown via the **live preview re-render** (D4) instead; the draft *is* the not-live state.

---

## Affected files

**courier-web**
- `src/hooks/use-agentic-engine.ts` (or new `use-storefront-engine.ts`) — storefront adapter config.
- `src/hooks/engine-adapter.ts` — optional `commitSummary` (no-count label) field.
- `src/components/dashboard/ConfirmStrip.tsx` — honor the no-count label.
- `src/routes/dashboard/storefront.tsx` — remove sidebar, mount CommandBar, postMessage push + handshake, drop `previewVersion` reload.

**storefront-web**
- `src/routes/preview.tsx` — postMessage listener + ready handshake + origin validation; render from pushed state.
- Env: `VITE_DASHBOARD_ORIGIN` for origin validation.

**No backend changes.**

---

## Acceptance

- Typing a storefront change into the bar updates the live preview within the same turn — no reload, every time, including after a prior publish.
- The confirm strip appears whenever there's an unpublished draft (agent or manual), reads "Unpublished changes," and Publish makes it live / Discard reverts the preview to published.
- The thread expands/collapses; collapsed view is pristine and full-width; the sidebar is gone.
- Settings-tab manual edits still write immediately and also refresh the preview + show in the strip.
- postMessage is origin-validated on both sides.

---

## Open questions / risks

- **Iframe handshake timing.** If the dashboard pushes before the iframe listener is attached, the update is lost. Mitigated by the `storefront:preview-ready` handshake; confirm the dashboard always responds to it (including when the operator opens the page mid-draft).
- **Origin config in non-prod.** `VITE_DASHBOARD_ORIGIN` and the storefront public-host origin differ across local/preview/prod (custom domains included). Verify both validations pass for subdomain and custom-domain storefronts.
- **Suggested-prompts surface.** Pending a read of `CommandBar.tsx` — keep or drop (D5).
