import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@clerk/react";
import {
  fetchLoyaltyProgram,
  updateLoyaltyProgram,
  type LoyaltyEarnMode,
  type LoyaltyProgram,
  type UpdateLoyaltyProgramInput,
} from "#/lib/api";
import { RequiresAdmin } from "#/components/RequiresAdmin";
import { RewardCatalog } from "#/components/dashboard/RewardCatalog";
import { useLoyaltyComposer } from "#/hooks/use-loyalty-composer";
import { useOneShotEngine } from "#/hooks/use-one-shot-engine";
import { CommandBar } from "#/components/dashboard/CommandBar";
import { LoyaltyDraftCard } from "#/components/dashboard/LoyaltyDraftCard";

export const Route = createFileRoute("/dashboard/loyalty")({
  component: () => (
    <RequiresAdmin>
      <LoyaltySection />
    </RequiresAdmin>
  ),
});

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

function ProgramForm() {
  const { getToken } = useAuth();
  const queryClient = useQueryClient();

  const { data: program, isLoading } = useQuery({
    queryKey: ["loyalty-program"],
    queryFn: async () => {
      const token = await getToken();
      if (!token) throw new Error("Not authenticated");
      return fetchLoyaltyProgram(token);
    },
  });

  const mutation = useMutation({
    mutationFn: async (input: UpdateLoyaltyProgramInput) => {
      const token = await getToken();
      if (!token) throw new Error("Not authenticated");
      return updateLoyaltyProgram(input, token);
    },
    onSuccess: (next) => {
      queryClient.setQueryData(["loyalty-program"], next);
    },
  });

  if (isLoading || !program) {
    return <p className="text-sm text-[var(--color-muted)]">Loading…</p>;
  }

  return (
    <ProgramFormBody
      program={program}
      onSave={(input) => mutation.mutate(input)}
      saving={mutation.isPending}
    />
  );
}

function ProgramFormBody({
  program,
  onSave,
  saving,
}: {
  program: LoyaltyProgram;
  onSave: (input: UpdateLoyaltyProgramInput) => void;
  saving: boolean;
}) {
  const [name, setName] = useState(program.name);
  const [isActive, setIsActive] = useState(program.isActive);
  const [earnMode, setEarnMode] = useState<LoyaltyEarnMode>(program.earnMode);
  const [earnRatePointsPerDollar, setEarnRatePointsPerDollar] = useState(
    program.earnRatePointsPerDollar,
  );
  const [earnPointsPerOrder, setEarnPointsPerOrder] = useState(
    program.earnPointsPerOrder,
  );

  useEffect(() => {
    setName(program.name);
    setIsActive(program.isActive);
    setEarnMode(program.earnMode);
    setEarnRatePointsPerDollar(program.earnRatePointsPerDollar);
    setEarnPointsPerOrder(program.earnPointsPerOrder);
  }, [program]);

  const dirty =
    name !== program.name ||
    isActive !== program.isActive ||
    earnMode !== program.earnMode ||
    earnRatePointsPerDollar !== program.earnRatePointsPerDollar ||
    earnPointsPerOrder !== program.earnPointsPerOrder;

  return (
    <form
      className="space-y-6 rounded-lg border border-[var(--color-border)] bg-white p-6"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({
          name,
          isActive,
          earnMode,
          earnRatePointsPerDollar,
          earnPointsPerOrder,
        });
      }}
    >
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-base font-bold text-[var(--color-primary)]">
            Program status
          </h2>
          <p className="text-xs text-[var(--color-muted)]">
            {isActive
              ? "On — your customers earn points on every order they pick up."
              : "Off — no new points are earned. Past balances stay safe."}
          </p>
        </div>
        <Toggle
          checked={isActive}
          onChange={setIsActive}
          label="Program active"
        />
      </div>

      <Field label="Program name" hint="Shown to customers in the storefront.">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={60}
          className="w-full rounded-md border border-[var(--color-border)] px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none"
        />
      </Field>

      <Field
        label="Earn mode"
        hint={
          earnMode === "PER_DOLLAR"
            ? "Customers earn points proportional to what they spend."
            : "Customers earn a flat number of points per delivered order, regardless of subtotal."
        }
      >
        <div className="inline-flex rounded-md border border-[var(--color-border)] bg-white p-0.5 text-sm">
          <ModeButton
            active={earnMode === "PER_DOLLAR"}
            onClick={() => setEarnMode("PER_DOLLAR")}
            label="Per dollar"
          />
          <ModeButton
            active={earnMode === "PER_ORDER"}
            onClick={() => setEarnMode("PER_ORDER")}
            label="Per order"
          />
        </div>
      </Field>

      {earnMode === "PER_DOLLAR" ? (
        <Field
          label="Earn rate"
          hint={`Customers earn ${earnRatePointsPerDollar} point${earnRatePointsPerDollar === 1 ? "" : "s"} per $1 spent on the order subtotal.`}
        >
          <div className="flex items-center gap-2 text-sm">
            <input
              type="number"
              min={0}
              max={100}
              value={earnRatePointsPerDollar}
              onChange={(e) => setEarnRatePointsPerDollar(clampInt(e.target.value, 0, 100))}
              className="w-20 rounded-md border border-[var(--color-border)] px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none"
            />
            <span className="text-[var(--color-muted)]">points per $1</span>
          </div>
        </Field>
      ) : (
        <Field
          label="Points per order"
          hint={`Every delivered order credits ${earnPointsPerOrder} point${earnPointsPerOrder === 1 ? "" : "s"}.`}
        >
          <div className="flex items-center gap-2 text-sm">
            <input
              type="number"
              min={1}
              max={1000}
              value={earnPointsPerOrder}
              onChange={(e) => setEarnPointsPerOrder(clampInt(e.target.value, 1, 1000))}
              className="w-20 rounded-md border border-[var(--color-border)] px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none"
            />
            <span className="text-[var(--color-muted)]">points per order</span>
          </div>
        </Field>
      )}

      <div className="flex items-center justify-end gap-3 border-t border-[var(--color-border)] pt-4">
        {!dirty && (
          <span className="text-xs text-[var(--color-muted)]">
            No unsaved changes
          </span>
        )}
        <button
          type="submit"
          disabled={!dirty || saving}
          className="rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
    </form>
  );
}

function ModeButton({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded px-3 py-1.5 text-sm transition ${
        active
          ? "bg-[var(--color-primary)] text-white"
          : "text-[var(--color-primary)] hover:bg-gray-100"
      }`}
    >
      {label}
    </button>
  );
}

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:ring-offset-2 ${
        checked ? "bg-emerald-500" : "bg-gray-300"
      }`}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
          checked ? "translate-x-5" : "translate-x-0.5"
        }`}
      />
    </button>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-[var(--color-primary)]">
        {label}
      </label>
      {children}
      {hint && <p className="mt-1 text-xs text-[var(--color-muted)]">{hint}</p>}
    </div>
  );
}

function clampInt(raw: string, min: number, max: number): number {
  const n = parseInt(raw, 10);
  if (Number.isNaN(n)) return min;
  return Math.max(min, Math.min(max, n));
}
