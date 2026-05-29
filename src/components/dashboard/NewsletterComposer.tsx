import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@clerk/react";
import { useNewsletterComposer } from "#/hooks/use-newsletter-composer";
import { getNewsletterAudienceCount } from "#/lib/api";

const PLACEHOLDER_EXAMPLES = [
  "Tell our regulars about the fall menu",
  "Thank our customers for a busy month and tease what's coming",
  "Free dessert this weekend with any large pizza",
  "We're closed Thanksgiving — back Friday with brunch",
  "New brunch hours start Saturday",
];

interface Props {
  onSent?: (count: number) => void;
}

/**
 * Magic surface for newsletter creation.
 *
 * One input → one structured-output LLM call → one preview card → Send button.
 * The button shows the live audience count; clicking it fans out immediately
 * to every opted-in customer at this org.
 */
export function NewsletterComposer({ onSent }: Props) {
  const { getToken } = useAuth();
  const composer = useNewsletterComposer({ onSent });
  const [input, setInput] = useState("");
  const [placeholderIdx, setPlaceholderIdx] = useState(0);
  const [tweaking, setTweaking] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const { data: audience } = useQuery({
    queryKey: ["newsletter-audience-count"],
    queryFn: async () => {
      const token = await getToken();
      if (!token) throw new Error("Not authenticated");
      return getNewsletterAudienceCount(token);
    },
    staleTime: 30_000,
  });

  useEffect(() => {
    if (composer.draft || composer.isComposing || composer.error) return;
    const id = setInterval(() => {
      setPlaceholderIdx((i) => (i + 1) % PLACEHOLDER_EXAMPLES.length);
    }, 4000);
    return () => clearInterval(id);
  }, [composer.draft, composer.isComposing, composer.error]);

  const handleSubmit = () => {
    const text = input.trim();
    if (!text || composer.isComposing) return;
    setInput("");
    if (tweaking && composer.draft) {
      composer.tweak(text);
    } else {
      composer.submit(text);
    }
    setTweaking(false);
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

  const audienceCount = audience?.count ?? 0;
  const sendDisabled = composer.state === "sending" || audienceCount === 0;

  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="font-serif text-lg font-bold text-[var(--color-primary)]">
            {composer.state === "sent"
              ? "Newsletter sent"
              : composer.draft
                ? tweaking
                  ? "Tweaking your newsletter"
                  : "Preview"
                : "Write a newsletter"}
          </h2>
          <p className="text-xs text-[var(--color-muted)]">
            {composer.state === "sent"
              ? "It's on its way to your subscribers."
              : composer.draft
                ? "Read it back. Tweak the wording or hit Send."
                : "Describe what to say. We'll draft it for you."}
          </p>
        </div>
        {composer.draft && composer.state !== "sending" && (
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
      {(!composer.draft || tweaking) && composer.state !== "sent" && (
        <div className="rounded-lg border border-[var(--color-border)] bg-white">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              tweaking ? "What should change?" : PLACEHOLDER_EXAMPLES[placeholderIdx]
            }
            disabled={composer.isComposing}
            rows={2}
            className="block w-full resize-none rounded-t-lg px-4 py-3 text-base focus:outline-none disabled:opacity-50"
          />
          <div className="flex items-center justify-between border-t border-[var(--color-border)] px-3 py-2">
            <span className="text-xs text-[var(--color-muted)]">
              {composer.isComposing ? "✨ Drafting…" : "↵ to draft"}
            </span>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={composer.isComposing || !input.trim()}
              className="rounded-md bg-[var(--color-primary)] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-gray-800 disabled:opacity-50"
            >
              {composer.isComposing ? "Drafting…" : tweaking ? "Refine" : "Draft"}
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

      {/* Preview card */}
      {composer.draft && !tweaking && composer.state !== "sent" && (
        <div className="mt-4 overflow-hidden rounded-lg border border-[var(--color-border)] bg-white">
          <div className="border-b border-[var(--color-border)] px-4 py-3">
            <p className="text-[10px] uppercase tracking-wide text-[var(--color-muted)]">
              Subject
            </p>
            <p className="mt-0.5 text-sm font-semibold text-[var(--color-primary)]">
              {composer.draft.subject}
            </p>
          </div>
          {/* Sandbox the agent HTML so any future template tweaks can't reach
              the dashboard origin's CSS or scripts. */}
          <iframe
            title="Newsletter preview"
            sandbox=""
            srcDoc={previewHtml(composer.draft.bodyHtml)}
            className="block h-80 w-full border-0"
          />
          {composer.sendError && (
            <div className="border-t border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900">
              {composer.sendError}
            </div>
          )}
          <div className="flex items-center justify-between border-t border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3">
            <button
              type="button"
              onClick={handleTweak}
              disabled={composer.state === "sending"}
              className="text-xs text-[var(--color-muted)] hover:text-[var(--color-primary)] hover:underline disabled:opacity-50"
            >
              Tweak
            </button>
            <button
              type="button"
              onClick={composer.send}
              disabled={sendDisabled}
              className="rounded-md bg-[var(--color-primary)] px-3 py-1.5 text-sm font-medium text-white transition hover:bg-gray-800 disabled:opacity-50"
            >
              {composer.state === "sending"
                ? "Sending…"
                : audienceCount === 0
                  ? "No subscribers yet"
                  : `Send to ${audienceCount.toLocaleString()} subscriber${audienceCount === 1 ? "" : "s"}`}
            </button>
          </div>
          {audienceCount === 0 && (
            <p className="border-t border-[var(--color-border)] bg-[var(--color-surface)] px-4 pb-3 text-xs text-[var(--color-muted)]">
              Customers opt in at checkout or after signing in. Once you have
              subscribers, you'll be able to send.
            </p>
          )}
        </div>
      )}

      {/* Sent confirmation */}
      {composer.state === "sent" && (
        <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm">
          <p className="text-emerald-900">
            Sent. Check the list below in a moment for delivery details.
          </p>
          <button
            type="button"
            onClick={handleStartOver}
            className="mt-2 text-xs text-emerald-800 hover:underline"
          >
            Write another →
          </button>
        </div>
      )}
    </div>
  );
}

function previewHtml(body: string): string {
  // Match the platform's outer wrap so the operator's preview looks like the
  // real send. The unsubscribe footer is appended server-side; we mirror it
  // here only as a visual placeholder so they can see the layout.
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f5f5f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#222;">
<div style="max-width:560px;margin:0 auto;padding:24px;background:#fff;">
${body}
<hr style="border:none;border-top:1px solid #eee;margin:32px 0 16px;">
<p style="font-size:12px;color:#888;line-height:1.5;margin:0;">You're receiving this because you opted in to updates.<br>
<span style="color:#888;text-decoration:underline;">Unsubscribe</span> (added by the platform on send)</p>
</div></body></html>`;
}
