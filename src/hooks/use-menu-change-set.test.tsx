import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

vi.mock('@clerk/react', () => ({
  useAuth: () => ({ getToken: async () => 'tok' }),
}));

vi.mock('#/lib/api', () => ({
  getMenuChangeSet: vi.fn(async () => ({ changeSetId: 'cs_1', organizationId: 'org_1', ops: [], updatedAt: 'x' })),
  confirmMenuChangeSet: vi.fn(async () => ({ applied: 1 })),
  discardMenuChangeSet: vi.fn(async () => ({ discarded: true })),
}));

import { getMenuChangeSet, confirmMenuChangeSet, discardMenuChangeSet } from '#/lib/api';
import { useMenuChangeSet } from './use-menu-change-set';

function wrapper(client: QueryClient) {
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}

describe('useMenuChangeSet', () => {
  let client: QueryClient;
  beforeEach(() => {
    vi.clearAllMocks();
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  });

  it('loads the active change-set with a token', async () => {
    const { result } = renderHook(() => useMenuChangeSet('rest_1'), { wrapper: wrapper(client) });
    await waitFor(() => expect(result.current.changeSet).not.toBeNull());
    expect(getMenuChangeSet).toHaveBeenCalledWith('tok');
    expect(result.current.changeSet?.changeSetId).toBe('cs_1');
  });

  it('confirm applies and invalidates menu + change-set queries', async () => {
    const spy = vi.spyOn(client, 'invalidateQueries');
    const { result } = renderHook(() => useMenuChangeSet('rest_1'), { wrapper: wrapper(client) });
    await waitFor(() => expect(result.current.changeSet).not.toBeNull());
    await act(async () => { await result.current.confirm(); });
    expect(confirmMenuChangeSet).toHaveBeenCalledWith('tok');
    expect(spy).toHaveBeenCalledWith({ queryKey: ['menu-change-set'] });
    expect(spy).toHaveBeenCalledWith({ queryKey: ['menu', 'rest_1'] });
  });

  it('discard drops and invalidates the change-set query', async () => {
    const spy = vi.spyOn(client, 'invalidateQueries');
    const { result } = renderHook(() => useMenuChangeSet('rest_1'), { wrapper: wrapper(client) });
    await waitFor(() => expect(result.current.changeSet).not.toBeNull());
    await act(async () => { await result.current.discard(); });
    expect(discardMenuChangeSet).toHaveBeenCalledWith('tok');
    expect(spy).toHaveBeenCalledWith({ queryKey: ['menu-change-set'] });
  });
});
