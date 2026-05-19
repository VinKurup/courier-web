import { useQuery } from '@tanstack/react-query'
import { useAuth } from '@clerk/react'
import {
  fetchConnectStatus,
  fetchMyMenu,
  fetchOperatingHours,
} from '#/lib/api'
import { TaskTile } from '#/components/ui/TaskTile'

// Today-page setup checklist. Only renders the tasks the operator hasn't
// completed yet — once everything's done it returns null so the page stays
// clean for established restaurants.
export function SetupTasks({ restaurantId }: { restaurantId: string }) {
  const { getToken } = useAuth()

  const { data: connectStatus, isLoading: loadingConnect } = useQuery({
    queryKey: ['connect-status'],
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return fetchConnectStatus(token)
    },
  })

  const { data: menu, isLoading: loadingMenu } = useQuery({
    queryKey: ['my-menu', restaurantId],
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return fetchMyMenu(restaurantId, token)
    },
    staleTime: 60_000,
  })

  const { data: hours, isLoading: loadingHours } = useQuery({
    queryKey: ['operating-hours', restaurantId],
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return fetchOperatingHours(restaurantId, token)
    },
    staleTime: 60_000,
  })

  // While anything is loading, render nothing — avoids flashing a stale
  // checklist that disappears a second later.
  if (loadingConnect || loadingMenu || loadingHours) return null

  const payoutsReady = Boolean(
    connectStatus?.onboardingComplete &&
      connectStatus?.chargesEnabled &&
      connectStatus?.payoutsEnabled,
  )
  const hasMenuItems = (menu ?? []).some((category) => category.items.length > 0)
  const hasHours = (hours ?? []).length > 0

  const tasks = [
    !payoutsReady && {
      title: 'Set up payouts',
      description: 'Connect a bank account so customers can pay by card.',
      href: '/dashboard/settings/get-paid',
    },
    !hasMenuItems && {
      title: 'Add your menu',
      description: 'Add categories and items so customers can order.',
      href: '/dashboard/menu',
    },
    !hasHours && {
      title: 'Set your hours',
      description: 'Tell customers when they can pick up, get delivery, or dine in.',
      href: '/dashboard/settings/hours',
    },
  ].filter((t): t is { title: string; description: string; href: string } => Boolean(t))

  if (tasks.length === 0) return null

  return (
    <div className="rounded-xl border border-[var(--color-border)]/70 bg-white p-5">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="font-serif text-base font-semibold text-[var(--color-primary)]">
          Get set up
        </h2>
        <span className="text-xs text-[var(--color-muted)]">
          {tasks.length} left
        </span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {tasks.map((task) => (
          <TaskTile
            key={task.href}
            title={task.title}
            description={task.description}
            href={task.href}
            status="todo"
          />
        ))}
      </div>
    </div>
  )
}
