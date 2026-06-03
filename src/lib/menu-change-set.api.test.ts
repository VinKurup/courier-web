import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { getMenuChangeSet, confirmMenuChangeSet, discardMenuChangeSet, type MenuChangeSet } from './api';

const SET: MenuChangeSet = {
  changeSetId: 'cs_1',
  organizationId: 'org_1',
  ops: [{ opId: 'op_1', type: 'createItem', args: { name: 'Pizza' }, summary: 'Add "Pizza"' }],
  updatedAt: '2026-06-03T00:00:00.000Z',
};

function mockFetch(body: unknown, ok = true, status = 200) {
  return vi.fn(async () => ({
    ok,
    status,
    json: async () => body,
    text: async () => (body === null ? '' : JSON.stringify(body)),
  })) as unknown as typeof fetch;
}

describe('menu change-set api client', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', mockFetch(SET));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('getMenuChangeSet GETs with bearer auth and returns the set', async () => {
    const f = mockFetch(SET);
    vi.stubGlobal('fetch', f);
    const out = await getMenuChangeSet('tok');
    expect(f).toHaveBeenCalledWith(
      'http://localhost:4000/v1/menu/change-set',
      { headers: { Authorization: 'Bearer tok' } },
    );
    expect(out).toEqual(SET);
  });

  it('getMenuChangeSet returns null on an empty body', async () => {
    vi.stubGlobal('fetch', mockFetch(null));
    expect(await getMenuChangeSet('tok')).toBeNull();
  });

  it('getMenuChangeSet throws on a non-ok response', async () => {
    vi.stubGlobal('fetch', mockFetch(SET, false, 500));
    await expect(getMenuChangeSet('tok')).rejects.toThrow('Failed to load menu changes');
  });

  it('confirmMenuChangeSet POSTs and returns the applied count', async () => {
    const f = mockFetch({ applied: 2 });
    vi.stubGlobal('fetch', f);
    const out = await confirmMenuChangeSet('tok');
    expect(f).toHaveBeenCalledWith(
      'http://localhost:4000/v1/menu/change-set/confirm',
      { method: 'POST', headers: { Authorization: 'Bearer tok' } },
    );
    expect(out).toEqual({ applied: 2 });
  });

  it('discardMenuChangeSet POSTs and returns the discarded flag', async () => {
    const f = mockFetch({ discarded: true });
    vi.stubGlobal('fetch', f);
    expect(await discardMenuChangeSet('tok')).toEqual({ discarded: true });
    expect(f).toHaveBeenCalledWith(
      'http://localhost:4000/v1/menu/change-set/discard',
      { method: 'POST', headers: { Authorization: 'Bearer tok' } },
    );
  });
});
