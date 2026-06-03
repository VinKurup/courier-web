import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@clerk/react'
import {
  getMenuChangeSet,
  confirmMenuChangeSet,
  discardMenuChangeSet,
} from '#/lib/api'

/**
 * Reads the operator's pending menu change-set and exposes confirm/discard.
 * Shares the ['menu-change-set'] query key so the bar's confirm strip and the
 * menu overlay stay in sync. Pass the restaurantId so confirm can invalidate
 * the live menu query too.
 */
export function useMenuChangeSet(restaurantId: string | undefined) {
  const { getToken } = useAuth()
  const queryClient = useQueryClient()

  const query = useQuery({
    queryKey: ['menu-change-set'],
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return getMenuChangeSet(token)
    },
    staleTime: 5_000,
  })

  const confirm = useMutation({
    mutationFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return confirmMenuChangeSet(token)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['menu-change-set'] })
      if (restaurantId) queryClient.invalidateQueries({ queryKey: ['menu', restaurantId] })
    },
  })

  const discard = useMutation({
    mutationFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return discardMenuChangeSet(token)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['menu-change-set'] })
    },
  })

  return {
    changeSet: query.data ?? null,
    isLoading: query.isLoading,
    refetch: query.refetch,
    confirm: confirm.mutateAsync,
    discard: discard.mutateAsync,
    isMutating: confirm.isPending || discard.isPending,
  }
}
