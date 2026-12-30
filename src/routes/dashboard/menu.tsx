import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useState } from 'react'
import { useAuth } from '@clerk/react'
import { fetchMyRestaurants, fetchMenu, formatPrice, updateMenuItemStatus, reorderCategories, reorderCategoryItems } from '#/lib/api'
import type { MenuCategory } from '#/lib/api'
import { CommandBar } from '#/components/dashboard/CommandBar'
import { useAgenticEngine } from '#/hooks/use-agentic-engine'
import { useMenuChangeSet } from '#/hooks/use-menu-change-set'
import { applyChangeSetOverlay, type MenuOverlay, type PendingCreate, type PendingEdit } from '#/lib/menu-overlay'
import { RequiresAdmin } from '#/components/RequiresAdmin'
import { EmptyState } from '#/components/ui/EmptyState'
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'

export const Route = createFileRoute('/dashboard/menu')({
  component: () => (
    <RequiresAdmin>
      <MenuSection />
    </RequiresAdmin>
  ),
})

const MENU_CONTEXT = `You are helping manage the menu for this restaurant. Focus on menu categories, items, modifier groups, and modifiers.

When the user asks to add items, always confirm the price before creating. Group related changes together (e.g., create a category then add items to it).

Available actions: create/update/delete categories, create/update items, assign items to categories, create modifier groups with modifiers, attach modifier groups to items.`

function MenuSection() {
  const { getToken } = useAuth()
  const queryClient = useQueryClient()

  // Fetch restaurants for this org (authenticated)
  const { data: restaurants, isLoading: loadingRestaurants } = useQuery({
    queryKey: ['my-restaurants'],
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return fetchMyRestaurants(token)
    },
    staleTime: 5 * 60 * 1000,
  })

  const restaurant = restaurants?.[0]

  // Fetch menu for the restaurant
  const { data: categories } = useQuery({
    queryKey: ['menu', restaurant?.id],
    queryFn: () => fetchMenu(restaurant!.id),
    staleTime: 30_000,
    enabled: !!restaurant,
  })

  const { changeSet } = useMenuChangeSet(restaurant?.id)
  const overlay = applyChangeSetOverlay(categories ?? [], changeSet)

  const menuEngine = useAgenticEngine({
    agentType: 'menu',
    restaurantId: restaurant?.id ?? '',
    context: `Restaurant ID: ${restaurant?.id ?? ''}\n\n${MENU_CONTEXT}`,
  })

  const handleDataChange = useCallback(() => {
    if (restaurant) {
      queryClient.invalidateQueries({ queryKey: ['menu', restaurant.id] })
    }
  }, [restaurant, queryClient])

  const handleToggleStock = useCallback(async (itemId: string, currentStatus: string) => {
    const token = await getToken()
    if (!token) return
    const newStatus = currentStatus === 'OUT_OF_STOCK' ? 'ACTIVE' as const : 'OUT_OF_STOCK' as const
    await updateMenuItemStatus(itemId, newStatus, token)
    handleDataChange()
  }, [getToken, handleDataChange])

  const handleReorderCategories = useCallback(async (categoryIds: string[]) => {
    const token = await getToken()
    if (!token || !restaurant) return
    await reorderCategories(restaurant.id, categoryIds, token)
    handleDataChange()
  }, [getToken, restaurant, handleDataChange])

  const handleReorderItems = useCallback(async (categoryId: string, itemIds: string[]) => {
    const token = await getToken()
    if (!token) return
    await reorderCategoryItems(categoryId, itemIds, token)
    handleDataChange()
  }, [getToken, handleDataChange])

  if (loadingRestaurants) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <p className="text-sm text-[var(--color-muted)]">Loading...</p>
      </div>
    )
  }

  if (!restaurant) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <div className="max-w-md text-center">
          <h2 className="mb-2 font-serif text-xl font-bold text-[var(--color-primary)]">No restaurant yet</h2>
          <p className="mb-5 text-sm text-[var(--color-muted)]">
            Set up your restaurant location to start building your menu and accepting orders.
          </p>
          <Link
            to="/dashboard/setup"
            className="inline-block rounded bg-[var(--color-primary)] px-5 py-2.5 text-sm font-semibold text-white no-underline transition hover:bg-gray-800"
          >
            Set up your restaurant
          </Link>
        </div>
      </div>
    )
  }

  // The API refuses these changes when the menu comes from a POS.
  const fromPos = !!restaurant.posEnabled

  return (
    <div className="relative flex flex-1 overflow-hidden">
      <div className="flex-1 overflow-y-auto bg-white p-6 pb-44">
        <div className="mb-6">
          <h1 className="font-serif text-2xl font-bold text-[var(--color-primary)]">Menu</h1>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            {fromPos
              ? 'This menu comes from your point of sale, so change dishes, prices and stock there. Photos and descriptions can be changed here.'
              : "Categories, items, and what's in stock. Use the bar below to add or update items."}
          </p>
        </div>
        <MenuStatePanel
          categories={categories ?? []}
          overlay={overlay}
          onToggleStock={fromPos ? undefined : handleToggleStock}
          onReorderCategories={fromPos ? undefined : handleReorderCategories}
          onReorderItems={fromPos ? undefined : handleReorderItems}
        />
      </div>
      <CommandBar engine={menuEngine} placeholder={fromPos ? 'Write a description for the Margherita pizza…' : 'Add a Margherita pizza, $14…'} />
    </div>
  )
}

interface MenuStatePanelProps {
  categories: MenuCategory[]
  overlay: MenuOverlay
  onToggleStock?: (itemId: string, currentStatus: string) => void
  onReorderCategories?: (categoryIds: string[]) => void
  onReorderItems?: (categoryId: string, itemIds: string[]) => void
}

function MenuStatePanel({ categories, overlay, onToggleStock, onReorderCategories, onReorderItems }: MenuStatePanelProps) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  if (categories.length === 0) {
    return (
      <div className="space-y-4">
        {overlay.pendingCategories.map((pc) => (
          <div key={pc.opId} className="rounded-lg border border-dashed border-amber-300 bg-amber-50/50">
            <div className="flex items-center gap-2 px-4 py-3">
              <span className="rounded bg-amber-200 px-1.5 py-0.5 text-[10px] font-medium text-amber-900">Pending</span>
              <h3 className="font-semibold text-[var(--color-primary)]">{pc.name}</h3>
            </div>
            {pc.pendingCreates.length > 0 && (
              <div className="border-t border-dashed border-amber-300">
                {pc.pendingCreates.map((p) => (
                  <div key={p.opId} className="flex items-center justify-between px-4 py-3 text-sm">
                    <span className="text-[var(--color-primary)]">{p.name}</span>
                    <span className="font-medium text-[var(--color-primary)]">${(p.priceInCents / 100).toFixed(2)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
        {overlay.uncategorizedPending.length > 0 && (
          <div className="rounded-lg border border-dashed border-amber-300 bg-amber-50/50 p-4">
            <p className="mb-2 text-xs font-medium text-amber-800">Pending — confirm in the bar below</p>
            <ul className="space-y-1.5">
              {overlay.uncategorizedPending.map((p) => (
                <li key={p.opId} className="flex items-center justify-between rounded-md border border-dashed border-amber-300 bg-white px-3 py-2 text-sm">
                  <span className="text-[var(--color-primary)]">{p.name}</span>
                  <span className="font-medium text-[var(--color-primary)]">${(p.priceInCents / 100).toFixed(2)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {overlay.otherPending.length > 0 && (
          <div className="rounded-lg border border-dashed border-amber-300 bg-amber-50/50 p-4">
            <p className="mb-2 text-xs font-medium text-amber-800">Other pending changes — confirm in the bar below</p>
            <ul className="space-y-1 text-sm text-[var(--color-primary)]">
              {overlay.otherPending.map((p) => (
                <li key={p.opId} className="flex items-center gap-2">
                  <span className="text-amber-500">•</span>
                  {p.summary}
                </li>
              ))}
            </ul>
          </div>
        )}
        <EmptyState
          title="Your menu starts here"
          description="Use the bar below to build your first category and add items."
        />
      </div>
    )
  }

  const totalItems = categories.reduce((sum, cat) => sum + cat.items.length, 0)

  const toggleCategory = (catId: string) => {
    setCollapsed((prev) => ({ ...prev, [catId]: !prev[catId] }))
  }

  const handleCategoryDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id || !onReorderCategories) return
    const oldIndex = categories.findIndex((c) => c.id === active.id)
    const newIndex = categories.findIndex((c) => c.id === over.id)
    const newOrder = arrayMove(categories, oldIndex, newIndex)
    onReorderCategories(newOrder.map((c) => c.id))
  }

  return (
    <div className="space-y-4">
      {/* Summary stats */}
      <div className="flex gap-4">
        <div className="rounded-lg bg-[var(--color-surface)] px-5 py-3">
          <p className="text-2xl font-bold text-[var(--color-primary)]">{categories.length}</p>
          <p className="text-xs text-[var(--color-muted)]">Categories</p>
        </div>
        <div className="rounded-lg bg-[var(--color-surface)] px-5 py-3">
          <p className="text-2xl font-bold text-[var(--color-primary)]">{totalItems}</p>
          <p className="text-xs text-[var(--color-muted)]">Items</p>
        </div>
      </div>

      {/* Pending (staged-new) categories */}
      {overlay.pendingCategories.map((pc) => (
        <div key={pc.opId} className="rounded-lg border border-dashed border-amber-300 bg-amber-50/50">
          <div className="flex items-center gap-2 px-4 py-3">
            <span className="rounded bg-amber-200 px-1.5 py-0.5 text-[10px] font-medium text-amber-900">Pending</span>
            <h3 className="font-semibold text-[var(--color-primary)]">{pc.name}</h3>
          </div>
          {pc.pendingCreates.length > 0 && (
            <div className="border-t border-dashed border-amber-300">
              {pc.pendingCreates.map((p) => (
                <div key={p.opId} className="flex items-center justify-between px-4 py-3 text-sm">
                  <span className="text-[var(--color-primary)]">{p.name}</span>
                  <span className="font-medium text-[var(--color-primary)]">${(p.priceInCents / 100).toFixed(2)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      ))}

      {/* Uncategorized pending items */}
      {overlay.uncategorizedPending.length > 0 && (
        <div className="rounded-lg border border-dashed border-amber-300 bg-amber-50/50 p-4">
          <p className="mb-2 text-xs font-medium text-amber-800">Pending — confirm in the bar below</p>
          <ul className="space-y-1.5">
            {overlay.uncategorizedPending.map((p) => (
              <li key={p.opId} className="flex items-center justify-between rounded-md border border-dashed border-amber-300 bg-white px-3 py-2 text-sm">
                <span className="text-[var(--color-primary)]">{p.name}</span>
                <span className="font-medium text-[var(--color-primary)]">${(p.priceInCents / 100).toFixed(2)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Other pending changes (modifiers, assigns, category update/delete) */}
      {overlay.otherPending.length > 0 && (
        <div className="rounded-lg border border-dashed border-amber-300 bg-amber-50/50 p-4">
          <p className="mb-2 text-xs font-medium text-amber-800">Other pending changes — confirm in the bar below</p>
          <ul className="space-y-1 text-sm text-[var(--color-primary)]">
            {overlay.otherPending.map((p) => (
              <li key={p.opId} className="flex items-center gap-2">
                <span className="text-amber-500">•</span>
                {p.summary}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Sortable categories */}
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleCategoryDragEnd}>
        <SortableContext items={categories.map((c) => c.id)} strategy={verticalListSortingStrategy}>
          {categories.map((cat) => (
            <SortableCategory
              key={cat.id}
              category={cat}
              isCollapsed={collapsed[cat.id] ?? false}
              onToggle={() => toggleCategory(cat.id)}
              onToggleStock={onToggleStock}
              onReorderItems={onReorderItems}
              sensors={sensors}
              pendingCreates={overlay.categories.find((c) => c.category.id === cat.id)?.pendingCreates ?? []}
              edits={overlay.edits}
            />
          ))}
        </SortableContext>
      </DndContext>
    </div>
  )
}

function DragHandle({ listeners, attributes }: { listeners?: ReturnType<typeof useSortable>['listeners']; attributes?: ReturnType<typeof useSortable>['attributes'] }) {
  return (
    <button
      type="button"
      className="cursor-grab touch-none text-[var(--color-muted)] hover:text-[var(--color-primary)]"
      {...listeners}
      {...attributes}
    >
      <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24">
        <circle cx="9" cy="6" r="1.5" />
        <circle cx="15" cy="6" r="1.5" />
        <circle cx="9" cy="12" r="1.5" />
        <circle cx="15" cy="12" r="1.5" />
        <circle cx="9" cy="18" r="1.5" />
        <circle cx="15" cy="18" r="1.5" />
      </svg>
    </button>
  )
}

function SortableCategory({
  category: cat,
  isCollapsed,
  onToggle,
  onToggleStock,
  onReorderItems,
  sensors,
  pendingCreates,
  edits,
}: {
  category: MenuCategory
  isCollapsed: boolean
  onToggle: () => void
  onToggleStock?: (itemId: string, currentStatus: string) => void
  onReorderItems?: (categoryId: string, itemIds: string[]) => void
  sensors: ReturnType<typeof useSensors>
  pendingCreates: PendingCreate[]
  edits: Record<string, PendingEdit>
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: cat.id })
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  }

  const handleItemDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id || !onReorderItems) return
    const items = cat.items.map((i) => i.item)
    const oldIndex = items.findIndex((i) => i.id === active.id)
    const newIndex = items.findIndex((i) => i.id === over.id)
    const newOrder = arrayMove(items, oldIndex, newIndex)
    onReorderItems(cat.id, newOrder.map((i) => i.id))
  }

  return (
    <div ref={setNodeRef} style={style} className="rounded-lg border border-[var(--color-border)] bg-white">
      <div className="flex items-center gap-2 px-4 py-3">
        <DragHandle listeners={listeners} attributes={attributes} />
        <button
          type="button"
          onClick={onToggle}
          className="flex flex-1 items-center justify-between text-left hover:opacity-80 transition-opacity"
        >
          <div>
            <h3 className="font-semibold text-[var(--color-primary)]">{cat.name}</h3>
            {cat.description && (
              <p className="mt-0.5 text-sm text-[var(--color-muted)]">{cat.description}</p>
            )}
            {cat.availableFrom && cat.availableTo && (
              <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                Available {cat.availableFrom}&ndash;{cat.availableTo}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-[var(--color-muted)]">{cat.items.length} items</span>
            <svg
              className={`h-4 w-4 text-[var(--color-muted)] transition-transform ${isCollapsed ? '' : 'rotate-180'}`}
              fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
          </div>
        </button>
      </div>

      {!isCollapsed && (
        <>
          {cat.items.length === 0 ? (
            <div className="border-t border-[var(--color-border)]">
              {pendingCreates.length === 0 && (
                <div className="px-4 py-6 text-center text-sm text-[var(--color-muted)]">
                  No items in this category
                </div>
              )}
              {pendingCreates.map((p) => (
                <div key={p.opId} className="flex items-center justify-between border-b border-dashed border-amber-300 bg-amber-50/50 px-4 py-3 text-sm">
                  <span className="flex items-center gap-2 text-[var(--color-primary)]">
                    <span className="rounded bg-amber-200 px-1.5 py-0.5 text-[10px] font-medium text-amber-900">Pending</span>
                    {p.name}
                  </span>
                  <span className="font-medium text-[var(--color-primary)]">${(p.priceInCents / 100).toFixed(2)}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="border-t border-[var(--color-border)]">
              <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleItemDragEnd}>
                <SortableContext items={cat.items.map((i) => i.item.id)} strategy={verticalListSortingStrategy}>
                  <div className="divide-y divide-[var(--color-border)]">
                    {cat.items.map(({ item }) => (
                      <SortableItem key={item.id} item={item} onToggleStock={onToggleStock} edit={edits[item.id]} />
                    ))}
                  </div>
                </SortableContext>
              </DndContext>
              {pendingCreates.map((p) => (
                <div key={p.opId} className="flex items-center justify-between border-t border-dashed border-amber-300 bg-amber-50/50 px-4 py-3 text-sm">
                  <span className="flex items-center gap-2 text-[var(--color-primary)]">
                    <span className="rounded bg-amber-200 px-1.5 py-0.5 text-[10px] font-medium text-amber-900">Pending</span>
                    {p.name}
                  </span>
                  <span className="font-medium text-[var(--color-primary)]">${(p.priceInCents / 100).toFixed(2)}</span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}

function modifierGroupRule(group: MenuCategory['items'][number]['item']['modifierGroups'][number]['group']): string {
  const { minSelections, maxSelections } = group
  if (maxSelections <= 1) return minSelections >= 1 ? 'Choose 1' : 'Optional · pick 1'
  if (minSelections >= 1) return `Choose ${minSelections}–${maxSelections}`
  return `Optional · up to ${maxSelections}`
}

function SortableItem({ item, onToggleStock, edit }: { item: MenuCategory['items'][number]['item']; onToggleStock?: (itemId: string, currentStatus: string) => void; edit?: PendingEdit }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id })
  const [expanded, setExpanded] = useState(false)
  const hasDetail = Boolean(item.description) || item.modifierGroups.length > 0
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  }

  return (
    <div ref={setNodeRef} style={style} className="bg-white">
      <div className="flex items-center gap-3 px-4 py-3">
        <DragHandle listeners={listeners} attributes={attributes} />

        {item.imageUrl ? (
          <img src={item.imageUrl} alt={item.name} className="h-12 w-12 rounded-lg object-cover" />
        ) : (
          <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-[var(--color-surface)] text-lg text-gray-300">
            🍽
          </div>
        )}

        <div
          className={`min-w-0 flex-1 ${hasDetail ? 'cursor-pointer' : ''}`}
          onClick={hasDetail ? () => setExpanded((e) => !e) : undefined}
        >
          <div className="flex items-center gap-2">
            <span className="font-medium text-[var(--color-primary)]">{item.name}</span>
            {item.status === 'ARCHIVED' && (
              <span className="rounded bg-gray-100 px-1.5 py-0.5 text-xs font-medium text-gray-500">Archived</span>
            )}
            {edit && (
              <span className="ml-2 rounded bg-amber-200 px-1.5 py-0.5 text-[10px] font-medium text-amber-900">Edited · pending</span>
            )}
          </div>
          {item.description && (
            <p className={`mt-0.5 text-sm text-[var(--color-muted)] ${expanded ? 'whitespace-pre-wrap' : 'truncate'}`}>
              {item.description}
            </p>
          )}
          {item.tags.length > 0 && (
            <div className="mt-1 flex gap-1">
              {item.tags.map((tag) => (
                <span key={tag} className="rounded bg-[var(--color-surface)] px-1.5 py-0.5 text-xs text-[var(--color-muted)]">
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="text-right">
          <span className="font-semibold text-[var(--color-primary)]">{formatPrice(item.priceInCents)}</span>
          {item.compareAtPriceInCents && (
            <span className="ml-1.5 text-sm text-[var(--color-muted)] line-through">
              {formatPrice(item.compareAtPriceInCents)}
            </span>
          )}
        </div>

        {item.modifierGroups.length > 0 && (
          <span className="rounded bg-blue-50 px-1.5 py-0.5 text-xs text-blue-600">
            {item.modifierGroups.length} modifier{item.modifierGroups.length > 1 ? 's' : ''}
          </span>
        )}

        {onToggleStock && item.status !== 'ARCHIVED' && (
          <button
            type="button"
            onClick={() => onToggleStock(item.id, item.status)}
            title={item.status === 'OUT_OF_STOCK' ? 'Mark as in stock' : 'Mark as out of stock'}
            className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium transition ${
              item.status === 'OUT_OF_STOCK'
                ? 'bg-red-100 text-red-600 hover:bg-red-200'
                : 'bg-emerald-100 text-emerald-600 hover:bg-emerald-200'
            }`}
          >
            {item.status === 'OUT_OF_STOCK' ? 'Out' : 'In stock'}
          </button>
        )}

        {hasDetail && (
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            aria-expanded={expanded}
            aria-label={expanded ? 'Collapse item details' : 'Expand item details'}
            className="shrink-0 rounded p-1 text-[var(--color-muted)] transition hover:bg-[var(--color-surface)]"
          >
            <svg
              viewBox="0 0 20 20"
              className={`h-4 w-4 transition-transform ${expanded ? 'rotate-180' : ''}`}
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
            >
              <path d="M6 8l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        )}
      </div>

      {expanded && hasDetail && (
        <div className="space-y-3 border-t border-[var(--color-border)] bg-[var(--color-surface)]/40 px-4 py-3 pl-[4.75rem]">
          {item.modifierGroups.length === 0 ? (
            <p className="text-sm text-[var(--color-muted)]">No modifier options on this item.</p>
          ) : (
            item.modifierGroups.map(({ group }) => (
              <div key={group.id}>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-[var(--color-primary)]">{group.name}</span>
                  <span className="text-xs text-[var(--color-muted)]">{modifierGroupRule(group)}</span>
                </div>
                <ul className="mt-1 space-y-0.5">
                  {group.modifiers.map((mod) => (
                    <li key={mod.id} className="flex items-center justify-between gap-2 text-sm">
                      <span className={mod.isAvailable ? 'text-[var(--color-primary)]' : 'text-[var(--color-muted)] line-through'}>
                        {mod.name}
                        {mod.isDefault && (
                          <span className="ml-1.5 rounded bg-[var(--color-surface)] px-1 py-0.5 text-xs text-[var(--color-muted)]">default</span>
                        )}
                        {!mod.isAvailable && (
                          <span className="ml-1.5 rounded bg-red-50 px-1 py-0.5 text-xs text-red-500 no-underline">unavailable</span>
                        )}
                      </span>
                      <span className="shrink-0 text-[var(--color-muted)]">
                        {mod.priceInCents > 0 ? `+${formatPrice(mod.priceInCents)}` : '—'}
                      </span>
                    </li>
                  ))}
                  {group.modifiers.length === 0 && (
                    <li className="text-sm text-[var(--color-muted)]">No options in this group.</li>
                  )}
                </ul>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  )
}
