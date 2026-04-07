import { createFileRoute } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useState } from 'react'
import { useAuth } from '@clerk/tanstack-react-start'
import { fetchMyRestaurants, fetchMenu, formatPrice, updateMenuItemStatus, reorderCategories, reorderCategoryItems } from '#/lib/api'
import type { MenuCategory } from '#/lib/api'
import { AgentChat } from '#/components/dashboard/AgentChat'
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
  component: MenuSection,
})

const MENU_CONTEXT = `You are helping manage the menu for this restaurant. Focus on menu categories, items, modifier groups, and modifiers.

When the user asks to add items, always confirm the price before creating. Group related changes together (e.g., create a category then add items to it).

Available actions: create/update/delete categories, create/update items, assign items to categories, create modifier groups with modifiers, attach modifier groups to items.`

const EMPTY_MENU_PROMPTS = [
  'Build me a menu for my restaurant',
  'Create categories for my menu',
  'Help me set up my first menu items',
]

const POPULATED_MENU_PROMPTS = [
  'Add a new item',
  'Update prices across the menu',
  'Mark an item as out of stock',
]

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
      <div className="flex flex-1 overflow-hidden">
        <div className="flex flex-1 items-center justify-center">
          <div className="text-center">
            <h2 className="mb-2 font-serif text-xl font-bold text-[var(--color-primary)]">No restaurant yet</h2>
            <p className="text-sm text-[var(--color-muted)]">
              Use the assistant to create your first restaurant location.
            </p>
          </div>
        </div>
        <div className="w-96 shrink-0">
          <AgentChat
            context={MENU_CONTEXT}
            onDataChange={() => queryClient.invalidateQueries({ queryKey: ['my-restaurants'] })}
            suggestedPrompts={EMPTY_MENU_PROMPTS}
          />
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-1 overflow-hidden">
      {/* Main content: state panel */}
      <div className="flex-1 overflow-y-auto bg-white p-6">
        <div className="mb-6 flex items-start justify-between">
          <div>
            <h1 className="font-serif text-2xl font-bold text-[var(--color-primary)]">Menu</h1>
            <p className="text-sm text-[var(--color-muted)]">{restaurant.name}</p>
          </div>
          <a
            href={`/restaurants/${restaurant.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border)] px-3 py-1.5 text-sm text-[var(--color-muted)] transition hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]"
          >
            View live
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M14 3h7m0 0v7m0-7L10 14" />
            </svg>
          </a>
        </div>
        <MenuStatePanel
          categories={categories ?? []}
          onToggleStock={handleToggleStock}
          onReorderCategories={handleReorderCategories}
          onReorderItems={handleReorderItems}
        />
      </div>

      {/* Agent chat: narrow right panel */}
      <div className="w-96 shrink-0">
        <AgentChat
          context={`Restaurant ID: ${restaurant.id}\n\n${MENU_CONTEXT}`}
          onDataChange={handleDataChange}
          suggestedPrompts={(categories ?? []).length === 0 ? EMPTY_MENU_PROMPTS : POPULATED_MENU_PROMPTS}
        />
      </div>
    </div>
  )
}

interface MenuStatePanelProps {
  categories: MenuCategory[]
  onToggleStock?: (itemId: string, currentStatus: string) => void
  onReorderCategories?: (categoryIds: string[]) => void
  onReorderItems?: (categoryId: string, itemIds: string[]) => void
}

function MenuStatePanel({ categories, onToggleStock, onReorderCategories, onReorderItems }: MenuStatePanelProps) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  if (categories.length === 0) {
    return (
      <div className="rounded-lg border-2 border-dashed border-[var(--color-border)] p-12 text-center">
        <p className="text-lg font-medium text-[var(--color-primary)]">Your menu is empty</p>
        <p className="mt-2 text-sm text-[var(--color-muted)]">
          Use the assistant to create categories and add menu items.
        </p>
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
}: {
  category: MenuCategory
  isCollapsed: boolean
  onToggle: () => void
  onToggleStock?: (itemId: string, currentStatus: string) => void
  onReorderItems?: (categoryId: string, itemIds: string[]) => void
  sensors: ReturnType<typeof useSensors>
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
            <div className="border-t border-[var(--color-border)] px-4 py-6 text-center text-sm text-[var(--color-muted)]">
              No items in this category
            </div>
          ) : (
            <div className="border-t border-[var(--color-border)]">
              <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleItemDragEnd}>
                <SortableContext items={cat.items.map((i) => i.item.id)} strategy={verticalListSortingStrategy}>
                  <div className="divide-y divide-[var(--color-border)]">
                    {cat.items.map(({ item }) => (
                      <SortableItem key={item.id} item={item} onToggleStock={onToggleStock} />
                    ))}
                  </div>
                </SortableContext>
              </DndContext>
            </div>
          )}
        </>
      )}
    </div>
  )
}

function SortableItem({ item, onToggleStock }: { item: MenuCategory['items'][number]['item']; onToggleStock?: (itemId: string, currentStatus: string) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id })
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  }

  return (
    <div ref={setNodeRef} style={style} className="flex items-center gap-3 px-4 py-3 bg-white">
      <DragHandle listeners={listeners} attributes={attributes} />

      {item.imageUrl ? (
        <img src={item.imageUrl} alt={item.name} className="h-12 w-12 rounded-lg object-cover" />
      ) : (
        <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-[var(--color-surface)] text-lg text-gray-300">
          🍽
        </div>
      )}

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="font-medium text-[var(--color-primary)]">{item.name}</span>
          {item.status === 'ARCHIVED' && (
            <span className="rounded bg-gray-100 px-1.5 py-0.5 text-xs font-medium text-gray-500">Archived</span>
          )}
        </div>
        {item.description && (
          <p className="mt-0.5 truncate text-sm text-[var(--color-muted)]">{item.description}</p>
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
    </div>
  )
}
