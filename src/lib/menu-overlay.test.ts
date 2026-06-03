import { describe, it, expect } from 'vitest';
import { applyChangeSetOverlay } from './menu-overlay';
import type { MenuCategory, MenuChangeSet } from './api';

const cat = (id: string, name: string): MenuCategory => ({
  id,
  name,
  isActive: true,
  isOrderable: true,
  availableFrom: null,
  availableTo: null,
  items: [],
});

const setWith = (...ops: MenuChangeSet['ops']): MenuChangeSet => ({
  changeSetId: 'cs_1',
  organizationId: 'org_1',
  ops,
  updatedAt: 'x',
});

describe('applyChangeSetOverlay', () => {
  const categories = [cat('cat_pizza', 'Pizzas'), cat('cat_drinks', 'Drinks')];

  it('null change-set yields no pending and an empty edit map', () => {
    const o = applyChangeSetOverlay(categories, null);
    expect(o.pendingCount).toBe(0);
    expect(o.uncategorizedPending).toEqual([]);
    expect(o.edits).toEqual({});
    expect(o.categories.map((c) => c.category.id)).toEqual(['cat_pizza', 'cat_drinks']);
    expect(o.categories.every((c) => c.pendingCreates.length === 0)).toBe(true);
  });

  it('places a createItem ghost row in each referenced existing category', () => {
    const o = applyChangeSetOverlay(
      categories,
      setWith({
        opId: 'op_1',
        type: 'createItem',
        args: { name: 'Margherita', price_in_cents: 1400, category_ids: ['cat_pizza'] },
        summary: 'Add "Margherita" ($14.00)',
      }),
    );
    const pizzas = o.categories.find((c) => c.category.id === 'cat_pizza')!;
    expect(pizzas.pendingCreates).toEqual([
      { kind: 'create', opId: 'op_1', name: 'Margherita', priceInCents: 1400, summary: 'Add "Margherita" ($14.00)' },
    ]);
    expect(o.uncategorizedPending).toEqual([]);
    expect(o.pendingCount).toBe(1);
  });

  it('buckets a createItem with no category_ids as uncategorized', () => {
    const o = applyChangeSetOverlay(
      categories,
      setWith({ opId: 'op_2', type: 'createItem', args: { name: 'Mystery', price_in_cents: 500 }, summary: 'Add "Mystery" ($5.00)' }),
    );
    expect(o.uncategorizedPending).toHaveLength(1);
    expect(o.uncategorizedPending[0]).toMatchObject({ name: 'Mystery', priceInCents: 500 });
    expect(o.categories.every((c) => c.pendingCreates.length === 0)).toBe(true);
  });

  it('buckets a createItem referencing an unknown category as uncategorized', () => {
    const o = applyChangeSetOverlay(
      categories,
      setWith({ opId: 'op_3', type: 'createItem', args: { name: 'Ghost', price_in_cents: 100, category_ids: ['cat_gone'] }, summary: 'Add "Ghost" ($1.00)' }),
    );
    expect(o.uncategorizedPending).toHaveLength(1);
  });

  it('shows a createItem assigned to two categories in both', () => {
    const o = applyChangeSetOverlay(
      categories,
      setWith({ opId: 'op_4', type: 'createItem', args: { name: 'Combo', price_in_cents: 900, category_ids: ['cat_pizza', 'cat_drinks'] }, summary: 'Add "Combo" ($9.00)' }),
    );
    expect(o.categories.find((c) => c.category.id === 'cat_pizza')!.pendingCreates).toHaveLength(1);
    expect(o.categories.find((c) => c.category.id === 'cat_drinks')!.pendingCreates).toHaveLength(1);
    expect(o.pendingCount).toBe(1);
  });

  it('maps updateItem ops to edit badges keyed by item id', () => {
    const o = applyChangeSetOverlay(
      categories,
      setWith({ opId: 'op_5', type: 'updateItem', args: { item_id: 'item_9', name: 'New' }, summary: 'Update "Old"' }),
    );
    expect(o.edits).toEqual({ item_9: { kind: 'update', opId: 'op_5', summary: 'Update "Old"' } });
    expect(o.pendingCount).toBe(1);
  });

  it('pendingCount counts all ops together', () => {
    const o = applyChangeSetOverlay(
      categories,
      setWith(
        { opId: 'a', type: 'createItem', args: { name: 'A', price_in_cents: 100, category_ids: ['cat_pizza'] }, summary: 's' },
        { opId: 'b', type: 'updateItem', args: { item_id: 'item_1' }, summary: 's' },
      ),
    );
    expect(o.pendingCount).toBe(2);
  });

  it('with mixed known and unknown category_ids, places the item only in the known category', () => {
    const o = applyChangeSetOverlay(
      categories,
      setWith({
        opId: 'op_mix',
        type: 'createItem',
        args: { name: 'Half', price_in_cents: 700, category_ids: ['cat_pizza', 'cat_gone'] },
        summary: 'Add "Half" ($7.00)',
      }),
    );
    expect(o.categories.find((c) => c.category.id === 'cat_pizza')!.pendingCreates).toHaveLength(1);
    expect(o.uncategorizedPending).toEqual([]);
  });

  it('preserves a price_in_cents of 0 (free item) rather than defaulting it away', () => {
    const o = applyChangeSetOverlay(
      categories,
      setWith({
        opId: 'op_free',
        type: 'createItem',
        args: { name: 'Free Sample', price_in_cents: 0, category_ids: ['cat_pizza'] },
        summary: 'Add "Free Sample" ($0.00)',
      }),
    );
    expect(o.categories.find((c) => c.category.id === 'cat_pizza')!.pendingCreates[0].priceInCents).toBe(0);
  });

  it('createCategory ops become pendingCategories indexed by tempId', () => {
    const o = applyChangeSetOverlay(categories, setWith(
      { opId: 'c1', type: 'createCategory', args: { name: 'Desserts' }, summary: 'Add category "Desserts"', tempId: 'tmp_cat' },
    ));
    expect(o.pendingCategories).toHaveLength(1);
    expect(o.pendingCategories[0]).toMatchObject({ opId: 'c1', tempId: 'tmp_cat', name: 'Desserts' });
    expect(o.pendingCategories[0].pendingCreates).toEqual([]);
  });

  it('a createItem referencing a temp category lands under that pending category', () => {
    const o = applyChangeSetOverlay(categories, setWith(
      { opId: 'c1', type: 'createCategory', args: { name: 'Desserts' }, summary: 's', tempId: 'tmp_cat' },
      { opId: 'i1', type: 'createItem', args: { name: 'Tiramisu', price_in_cents: 800, category_ids: ['tmp_cat'] }, summary: 's' },
    ));
    expect(o.pendingCategories[0].pendingCreates).toHaveLength(1);
    expect(o.pendingCategories[0].pendingCreates[0].name).toBe('Tiramisu');
    expect(o.uncategorizedPending).toEqual([]);
  });

  it('a createItem referencing a real category still lands under it', () => {
    const o = applyChangeSetOverlay(categories, setWith(
      { opId: 'i1', type: 'createItem', args: { name: 'Pie', price_in_cents: 600, category_ids: ['cat_pizza'] }, summary: 's' },
    ));
    expect(o.categories.find((c) => c.category.id === 'cat_pizza')!.pendingCreates).toHaveLength(1);
  });

  it('modifier / assign / category-update ops become otherPending summaries', () => {
    const o = applyChangeSetOverlay(categories, setWith(
      { opId: 'm1', type: 'createModifierGroup', args: { name: 'Size' }, summary: 'Add modifier group "Size"', tempId: 'tmp_grp' },
      { opId: 'a1', type: 'assignItemToCategories', args: { item_id: 'i', category_ids: [] }, summary: 'Assign "X" to 2 categories' },
      { opId: 'u1', type: 'updateCategory', args: { category_id: 'cat_pizza' }, summary: 'Update category "Pizzas"' },
    ));
    expect(o.otherPending.map((p) => p.summary)).toEqual([
      'Add modifier group "Size"',
      'Assign "X" to 2 categories',
      'Update category "Pizzas"',
    ]);
    expect(o.pendingCount).toBe(3);
  });
});
