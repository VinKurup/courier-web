import { useEffect, useState } from 'react'
import { useAuth } from '@clerk/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  deleteLoyaltyReward,
  fetchLoyaltyRewards,
  updateLoyaltyReward,
  type LoyaltyReward,
  type UpdateLoyaltyRewardInput,
} from '#/lib/api'

const REWARDS_QUERY_KEY = ['loyalty-rewards']

export function RewardCatalog() {
  const { getToken } = useAuth()
  const queryClient = useQueryClient()

  const { data: rewards, isLoading } = useQuery({
    queryKey: REWARDS_QUERY_KEY,
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return fetchLoyaltyRewards(token)
    },
  })

  const updateMutation = useMutation({
    mutationFn: async ({ rewardId, patch }: { rewardId: string; patch: UpdateLoyaltyRewardInput }) => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return updateLoyaltyReward(rewardId, patch, token)
    },
    onSuccess: (next) => {
      queryClient.setQueryData<LoyaltyReward[]>(REWARDS_QUERY_KEY, (prev) =>
        prev ? prev.map((r) => (r.id === next.id ? next : r)) : prev,
      )
    },
  })

  const deleteMutation = useMutation({
    mutationFn: async (rewardId: string) => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      await deleteLoyaltyReward(rewardId, token)
      return rewardId
    },
    onSuccess: (rewardId) => {
      queryClient.setQueryData<LoyaltyReward[]>(REWARDS_QUERY_KEY, (prev) =>
        prev ? prev.filter((r) => r.id !== rewardId) : prev,
      )
    },
  })

  if (isLoading) {
    return <p className="text-sm text-[var(--color-muted)]">Loading rewards…</p>
  }

  return (
    <section className="space-y-3">
      <div>
        <h2 className="font-serif text-base font-bold text-[var(--color-primary)]">Reward catalog</h2>
        <p className="text-xs text-[var(--color-muted)]">
          Customers redeem points for these. Add or restructure via the composer above; tweak individual values below.
        </p>
      </div>
      {rewards && rewards.length > 0 ? (
        <ul className="divide-y divide-[var(--color-border)] rounded-lg border border-[var(--color-border)] bg-white">
          {rewards.map((reward) => (
            <RewardRow
              key={reward.id}
              reward={reward}
              onPatch={(patch) => updateMutation.mutate({ rewardId: reward.id, patch })}
              onDelete={() => deleteMutation.mutate(reward.id)}
              saving={
                (updateMutation.isPending && updateMutation.variables?.rewardId === reward.id) ||
                (deleteMutation.isPending && deleteMutation.variables === reward.id)
              }
            />
          ))}
        </ul>
      ) : (
        <div className="rounded-lg border border-dashed border-[var(--color-border)] bg-white px-4 py-6 text-center text-sm text-[var(--color-muted)]">
          No rewards yet — describe one in the composer above.
        </div>
      )}
    </section>
  )
}

function RewardRow({
  reward,
  onPatch,
  onDelete,
  saving,
}: {
  reward: LoyaltyReward
  onPatch: (patch: UpdateLoyaltyRewardInput) => void
  onDelete: () => void
  saving: boolean
}) {
  const [pointCost, setPointCost] = useState(reward.pointCost)
  const orphaned = reward.menuItemId === null

  useEffect(() => {
    setPointCost(reward.pointCost)
  }, [reward.pointCost])

  const commitPointCost = () => {
    if (pointCost === reward.pointCost) return
    if (!Number.isInteger(pointCost) || pointCost < 1) {
      setPointCost(reward.pointCost)
      return
    }
    onPatch({ pointCost })
  }

  return (
    <li className={`flex items-center gap-3 px-4 py-3 ${reward.isActive ? '' : 'bg-gray-50'}`}>
      <div className="min-w-0 flex-1">
        <p className={`truncate text-sm font-medium ${reward.isActive ? 'text-[var(--color-primary)]' : 'text-[var(--color-muted)]'}`}>
          {reward.name}
        </p>
        {orphaned && (
          <p className="text-xs text-amber-700">Menu item removed — delete or recreate via composer.</p>
        )}
      </div>
      <label className="flex items-center gap-1.5 text-xs text-[var(--color-muted)]">
        <input
          type="number"
          min={1}
          value={pointCost}
          onChange={(e) => setPointCost(parseInt(e.target.value, 10) || 0)}
          onBlur={commitPointCost}
          disabled={saving}
          className="w-20 rounded border border-[var(--color-border)] px-2 py-1 text-right text-sm focus:border-[var(--color-primary)] focus:outline-none disabled:opacity-50"
        />
        pts
      </label>
      <Toggle
        checked={reward.isActive}
        onChange={(next) => onPatch({ isActive: next })}
        label={`Reward ${reward.name} active`}
        disabled={saving}
      />
      <button
        type="button"
        onClick={() => {
          if (confirm(`Delete reward "${reward.name}"?`)) onDelete()
        }}
        disabled={saving}
        className="rounded p-1 text-[var(--color-muted)] transition hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
        aria-label="Delete reward"
        title="Delete reward"
      >
        ×
      </button>
    </li>
  )
}

function Toggle({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean
  onChange: (next: boolean) => void
  label: string
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:ring-offset-2 disabled:opacity-50 ${
        checked ? 'bg-emerald-500' : 'bg-gray-300'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-4' : 'translate-x-0.5'
        }`}
      />
    </button>
  )
}
