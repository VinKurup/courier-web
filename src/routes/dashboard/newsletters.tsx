import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { useAuth } from "@clerk/react";
import { listNewsletters } from "#/lib/api";
import type { NewsletterListItem } from "#/lib/api";
import { NewsletterComposer } from "#/components/dashboard/NewsletterComposer";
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

  const handleSent = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ["newsletters"] });
    queryClient.invalidateQueries({ queryKey: ["newsletter-audience-count"] });
  }, [queryClient]);

  return (
    <div className="flex-1 overflow-y-auto bg-white">
      <div className="mx-auto max-w-4xl space-y-6 p-6">
        <div>
          <h1 className="font-serif text-2xl font-bold text-[var(--color-primary)]">
            Newsletters
          </h1>
          <p className="text-sm text-[var(--color-muted)]">
            Stay in touch with your regulars. Describe the message below and
            we'll draft it.
          </p>
        </div>

        <NewsletterComposer onSent={handleSent} />

        <PastNewsletters />
      </div>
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
