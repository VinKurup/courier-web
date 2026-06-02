import { useState, useEffect, useRef } from "react";
import { usePromoComposer } from "#/hooks/use-promo-composer";
import type { CouponDraft } from "#/lib/api";
import { PromoCard } from "./PromoCard";

const PLACEHOLDER_EXAMPLES = [
  "20% off orders over $30 this weekend",
  "Free fries with any large order",
  "Welcome promo: $5 off first order",
  "Buy any pizza, get garlic bread free",
  "Loyalty boost: 15% off for the next month",
];

interface Props {
  onActivated?: () => void;
  /**
   * A draft snapshotted from an existing promo (via the "Edit" affordance on a
   * promo row). When set, the composer loads it as the current draft so the
   * operator can Update it as-is or Tweak to describe a change. Call
   * onSeedConsumed once loaded so the parent can clear it.
   */
  seedDraft?: CouponDraft | null;
  onSeedConsumed?: () => void;
}

/**
 * The magic surface for promo creation.
 *
 * One input → one structured-output LLM call → one card. No streaming, no
 * tool-call badges, no chat bubbles. The card is the thing.
 *
 * Activate calls /coupons/confirm with just the draftId — the safety property
 * is identical to the agent flow (nothing commits without an explicit click).
 * Server-computed riskFlags surface as chips on the card; the LLM cannot
 * suppress them.
 */
export function PromoComposer({ onActivated, seedDraft, onSeedConsumed }: Props) {
  const composer = usePromoComposer({ onActivated });
  const [input, setInput] = useState("");
  const [placeholderIdx, setPlaceholderIdx] = useState(0);
  const [tweaking, setTweaking] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const loadDraft = composer.loadDraft;

  useEffect(() => {
    if (composer.draft || composer.isComposing || composer.error) return;
    const id = setInterval(() => {
      setPlaceholderIdx((i) => (i + 1) % PLACEHOLDER_EXAMPLES.length);
    }, 4000);
    return () => clearInterval(id);
  }, [composer.draft, composer.isComposing, composer.error]);

  // An existing promo was sent in for editing — load it as the current draft
  // and bring the composer into view (it sits above the promo list).
  useEffect(() => {
    if (!seedDraft) return;
    loadDraft(seedDraft);
    setInput("");
    setTweaking(false);
    onSeedConsumed?.();
    containerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [seedDraft, loadDraft, onSeedConsumed]);

  const isEditing = composer.draft?.updateOfCouponId != null;

  const handleSubmit = () => {
    const text = input.trim();
    if (!text || composer.isComposing) return;
    setInput("");
    setTweaking(false);
    if (tweaking && composer.draft) {
      composer.tweak(text);
    } else {
      composer.submit(text);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleTweak = () => {
    setTweaking(true);
    setInput(composer.lastPrompt ? `${composer.lastPrompt} — ` : "");
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  const handleStartOver = () => {
    composer.reset();
    setInput("");
    setTweaking(false);
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  // Three states: idle/composing (show input + loading), draft (show card), error (show inline + retry)
  return (
    <div
      ref={containerRef}
      className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6"
    >
      {/* Header */}
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="font-serif text-lg font-bold text-[var(--color-primary)]">
            {composer.draft
              ? tweaking
                ? "Tweaking your promo"
                : isEditing
                  ? `Editing ${composer.draft.code}`
                  : "Your promo is ready"
              : "Compose a promo"}
          </h2>
          <p className="text-xs text-[var(--color-muted)]">
            {composer.draft
              ? isEditing && !tweaking
                ? "Update it as-is, or click Tweak to describe a change."
                : "Review the details below and click Activate to publish."
              : "Type what you want. The promo card appears below."}
          </p>
        </div>
        {composer.draft && composer.state !== "confirming" && (
          <button
            type="button"
            onClick={handleStartOver}
            className="text-xs text-[var(--color-muted)] hover:text-[var(--color-primary)] hover:underline"
          >
            Start over
          </button>
        )}
      </div>

      {/* Input — shown when idle, composing, tweaking, or after error */}
      {(!composer.draft || tweaking) && (
        <div className="rounded-lg border border-[var(--color-border)] bg-white">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              tweaking
                ? "What should change?"
                : PLACEHOLDER_EXAMPLES[placeholderIdx]
            }
            disabled={composer.isComposing}
            rows={2}
            className="block w-full resize-none rounded-t-lg px-4 py-3 text-base focus:outline-none disabled:opacity-50"
          />
          <div className="flex items-center justify-between border-t border-[var(--color-border)] px-3 py-2">
            <span className="text-xs text-[var(--color-muted)]">
              {composer.isComposing ? "✨ Drafting your promo…" : "↵ to draft"}
            </span>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={composer.isComposing || !input.trim()}
              className="rounded-md bg-[var(--color-primary)] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-gray-800 disabled:opacity-50"
            >
              {composer.isComposing
                ? "Drafting…"
                : tweaking
                  ? "Refine"
                  : "Draft"}
            </button>
          </div>
        </div>
      )}

      {/* Inline error from compose endpoint */}
      {composer.error && !composer.isComposing && (
        <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
          <p className="text-amber-900">{composer.error.message}</p>
          {composer.error.suggestions.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {composer.error.suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setInput(s);
                    setTimeout(() => inputRef.current?.focus(), 0);
                  }}
                  className="rounded-full border border-amber-300 bg-white px-2.5 py-1 text-xs text-amber-900 transition hover:bg-amber-100"
                >
                  Try: {s}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* The promo card — the magic surface */}
      {composer.draft && !tweaking && (
        <div className="mt-4">
          <PromoCard
            draft={composer.draft}
            state={composer.state}
            errorMessage={composer.confirmError ?? undefined}
            onConfirm={composer.confirm}
            onCancel={composer.cancel}
            onTweak={composer.state === "pending" ? handleTweak : undefined}
            standalone
          />
        </div>
      )}
    </div>
  );
}
