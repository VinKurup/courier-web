import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { useAuth } from "@clerk/react";
import { listNewsletters, getNewsletterAudienceCount } from "#/lib/api";
import type { NewsletterListItem } from "#/lib/api";
import { useNewsletterComposer } from "#/hooks/use-newsletter-composer";
import { useOneShotEngine } from "#/hooks/use-one-shot-engine";
import { CommandBar } from "#/components/dashboard/CommandBar";
import { NewsletterPreviewCard } from "#/components/dashboard/NewsletterPreviewCard";
import { RequiresAdmin } from "#/components/RequiresAdmin";

export const Route = createFileRoute("/dashboard/newsletters")({
  component: () => (
    <RequiresAdmin>
      <NewslettersSection />
    </RequiresAdmin>
  ),
});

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

function PastNewsletters() {
  const { getToken } = useAuth();
  const { data, isLoading } = useQuery({
    queryKey: ["newsletters"],
    queryFn: async () => {
      const token = await getToken();
      if (!token) throw new Error("Not authenticated");
      return listNewsletters(token);
    },
    staleTime: 15_000,
    // While a newsletter is mid-send we want the row to flip to SENT without
    // a page refresh. Polling is cheaper than wiring SSE for the pilot.
    refetchInterval: (q) =>
      q.state.data?.some((n) => n.status === "SENDING") ? 5_000 : false,
  });

  return (
    <div>
      <h2 className="mb-3 font-serif text-base font-bold text-[var(--color-primary)]">
        Recent sends
      </h2>
      {isLoading && <p className="text-sm text-[var(--color-muted)]">Loading…</p>}
      {!isLoading && (data?.length ?? 0) === 0 && (
        <p className="rounded-lg bg-[var(--color-surface)] p-4 text-sm text-[var(--color-muted)]">
          Nothing sent yet — write your first one above.
        </p>
      )}
      {(data?.length ?? 0) > 0 && (
        <ul className="space-y-2">
          {data!.map((n) => (
            <NewsletterRow key={n.id} newsletter={n} />
          ))}
        </ul>
      )}
    </div>
  );
}

function NewsletterRow({ newsletter: n }: { newsletter: NewsletterListItem }) {
  const when = n.sentAt ?? n.createdAt;
  return (
    <li className="rounded-lg border border-[var(--color-border)] bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-[var(--color-primary)]">
            {n.subject}
          </p>
          <p className="mt-1 text-xs text-[var(--color-muted)]">
            {new Date(when).toLocaleString()}
          </p>
        </div>
        <StatusBadge newsletter={n} />
      </div>
    </li>
  );
}

function StatusBadge({ newsletter: n }: { newsletter: NewsletterListItem }) {
  if (n.status === "SENDING") {
    return (
      <span className="shrink-0 rounded-full bg-blue-50 px-2 py-0.5 text-xs text-blue-700">
        Sending… ({n.sentCount}/{n.recipientCount})
      </span>
    );
  }
  if (n.status === "FAILED") {
    return (
      <span className="shrink-0 rounded-full bg-red-50 px-2 py-0.5 text-xs text-red-700">
        Failed
      </span>
    );
  }
  // SENT
  const failures = n.bouncedCount + (n.recipientCount - n.sentCount - n.bouncedCount);
  return (
    <div className="shrink-0 text-right text-xs">
      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700">
        Sent · {n.sentCount}/{n.recipientCount}
      </span>
      {failures > 0 && (
        <p className="mt-1 text-[var(--color-muted)]">{failures} undelivered</p>
      )}
    </div>
  );
}
