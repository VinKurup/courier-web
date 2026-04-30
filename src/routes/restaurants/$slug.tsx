import { createFileRoute } from '@tanstack/react-router'
import { queryOptions, useSuspenseQuery } from '@tanstack/react-query'
import { useState, useEffect } from 'react'
import {
  fetchRestaurantBySlug,
  fetchMenuBySlug,
  fetchDeliveryQuote,
  createOrder,
  formatPrice,
  cartKey,
  cartItemTotal,
} from '#/lib/api'
import type {
  MenuItem,
  CartItem,
  SelectedModifier,
  Restaurant,
  MenuCategory,
  StorefrontTheme,
  DeliveryQuote,
} from '#/lib/api'
import { ModifierModal } from '#/components/ModifierModal'
import { SectionRenderer } from '#/components/storefront/SectionRenderer'

const restaurantQuery = (slug: string) =>
  queryOptions({
    queryKey: ['restaurant', slug],
    queryFn: () => fetchRestaurantBySlug(slug),
    staleTime: 5 * 60 * 1000,
  })

const menuQuery = (slug: string) =>
  queryOptions({
    queryKey: ['menu', slug],
    queryFn: () => fetchMenuBySlug(slug),
    staleTime: 5 * 60 * 1000,
  })

export const Route = createFileRoute('/restaurants/$slug')({
  component: RestaurantPage,
  loader: ({ context, params }) =>
    Promise.all([
      context.queryClient.ensureQueryData(restaurantQuery(params.slug)),
      context.queryClient.ensureQueryData(menuQuery(params.slug)),
    ]),
  head: ({ loaderData }) => ({
    meta: [
      { title: `${loaderData?.[0]?.name ?? 'Restaurant'} — Order Online` },
      {
        name: 'description',
        content: `Order delivery from ${loaderData?.[0]?.name ?? 'this restaurant'} online.`,
      },
    ],
  }),
})

const TAX_RATE = 0.05 // 5% GST — TODO: use item-level tax rates

/** Apply theme CSS vars and load Google Fonts */
function useTheme(theme?: StorefrontTheme) {
  useEffect(() => {
    if (!theme) return
    const root = document.documentElement
    const props: [string, string | undefined][] = [
      ['--color-primary', theme.primaryColor],
      ['--color-accent', theme.accentColor || theme.primaryColor],
      ['--color-surface', theme.backgroundColor],
      ['--color-text', theme.textColor],
    ]
    for (const [prop, value] of props) {
      if (value) root.style.setProperty(prop, value)
    }

    // Load Google Fonts dynamically
    const fonts = [theme.headingFont, theme.bodyFont].filter(Boolean) as string[]
    let fontLink: HTMLLinkElement | null = null
    if (fonts.length > 0) {
      const families = fonts.map((f) => `family=${encodeURIComponent(f)}:wght@400;500;600;700`).join('&')
      fontLink = document.createElement('link')
      fontLink.rel = 'stylesheet'
      fontLink.href = `https://fonts.googleapis.com/css2?${families}&display=swap`
      fontLink.id = 'storefront-brand-fonts'
      if (!document.getElementById('storefront-brand-fonts')) {
        document.head.appendChild(fontLink)
      }
    }

    return () => {
      for (const [prop] of props) root.style.removeProperty(prop)
      fontLink?.remove()
    }
  }, [theme])
}

function RestaurantPage() {
  const { slug } = Route.useParams()
  const { data: restaurant } = useSuspenseQuery(restaurantQuery(slug))
  const { data: categories } = useSuspenseQuery(menuQuery(slug))

  const theme = restaurant.organization?.storefront?.theme
  const sections = restaurant.organization?.storefront?.sections

  useTheme(theme)

  // Section-based storefront
  if (sections?.length) {
    return (
      <div style={{
        backgroundColor: theme?.backgroundColor ?? '#FAFAFA',
        fontFamily: theme?.bodyFont ? `"${theme.bodyFont}", var(--font-sans)` : undefined,
      }}>
        <SectionRenderer
          sections={sections}
          theme={theme}
          restaurant={restaurant}
          categories={categories}
          menuContent={
            <div className="mx-auto max-w-6xl px-4" data-section="menu">
              <MenuAndCart restaurant={restaurant} categories={categories} />
            </div>
          }
        />
      </div>
    )
  }

  // Fallback: original layout
  return <DefaultStorefront restaurant={restaurant} categories={categories} />
}

/** Original hardcoded storefront layout — used when no sections are configured */
function DefaultStorefront({ restaurant, categories }: { restaurant: Restaurant; categories: MenuCategory[] }) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      {/* Restaurant header */}
      <div className="mb-8">
        <h1 className="mb-1 font-serif text-3xl font-bold text-[var(--color-primary)]">{restaurant.name}</h1>
        <p className="text-[var(--color-muted)]">
          {restaurant.address}, {restaurant.city}
        </p>
      </div>
      <MenuAndCart restaurant={restaurant} categories={categories} />
    </div>
  )
}

/** Interactive menu, cart, and checkout — used in both section-based and default layouts */
function MenuAndCart({ restaurant, categories }: { restaurant: Restaurant; categories: MenuCategory[] }) {
  const [cart, setCart] = useState<CartItem[]>([])
  const [activeCategory, setActiveCategory] = useState<string | null>(null)
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [customerAddress, setCustomerAddress] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [orderPlaced, setOrderPlaced] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [modifierItem, setModifierItem] = useState<MenuItem | null>(null)
  const [deliveryQuote, setDeliveryQuote] = useState<DeliveryQuote | null>(null)
  const [quoteLoading, setQuoteLoading] = useState(false)

  const handleAddItem = (item: MenuItem) => {
    if (item.modifierGroups.length > 0) {
      setModifierItem(item)
      return
    }
    addToCart(item, [])
  }

  const addToCart = (item: MenuItem, selectedModifiers: SelectedModifier[]) => {
    const key = cartKey(item.id, selectedModifiers)
    setCart((prev) => {
      const existing = prev.find((c) => c.cartKey === key)
      if (existing) {
        return prev.map((c) => (c.cartKey === key ? { ...c, qty: c.qty + 1 } : c))
      }
      return [
        ...prev,
        {
          cartKey: key,
          menuItemId: item.id,
          name: item.name,
          unitPriceInCents: item.priceInCents,
          qty: 1,
          modifiers: selectedModifiers,
        },
      ]
    })
  }

  const removeFromCart = (key: string) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.cartKey === key)
      if (existing && existing.qty > 1) {
        return prev.map((c) => (c.cartKey === key ? { ...c, qty: c.qty - 1 } : c))
      }
      return prev.filter((c) => c.cartKey !== key)
    })
  }

  const subtotalCents = cart.reduce((sum, c) => sum + cartItemTotal(c), 0)
  const taxCents = Math.round(subtotalCents * TAX_RATE)
  const deliveryFeeCents = deliveryQuote?.available ? deliveryQuote.customerDeliveryLineInCents : 0
  const courierCostCents = deliveryQuote?.available ? deliveryQuote.courierCostInCents : 0
  const totalCents = subtotalCents + taxCents + deliveryFeeCents

  // Fetch a delivery quote when the customer has entered enough info. Debounced 600ms.
  useEffect(() => {
    if (subtotalCents <= 0 || !customerAddress || !customerPhone) {
      setDeliveryQuote(null)
      return
    }
    let cancelled = false
    const timer = setTimeout(() => {
      setQuoteLoading(true)
      fetchDeliveryQuote({
        restaurantId: restaurant.id,
        address: customerAddress,
        lat: 53.5461, // TODO: geocode address
        lng: -113.4937,
        subtotalInCents: subtotalCents,
        phone: customerPhone,
      })
        .then((q) => {
          if (!cancelled) setDeliveryQuote(q)
        })
        .catch(() => {
          if (!cancelled) setDeliveryQuote(null)
        })
        .finally(() => {
          if (!cancelled) setQuoteLoading(false)
        })
    }, 600)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [restaurant.id, customerAddress, customerPhone, subtotalCents])

  const filteredCategories = activeCategory
    ? categories.filter((c) => c.id === activeCategory)
    : categories

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (cart.length === 0) return

    setSubmitting(true)
    setError(null)

    try {
      await createOrder({
        restaurantId: restaurant.id,
        type: 'DELIVERY',
        customerName,
        customerPhone,
        deliveryAddress: customerAddress,
        deliveryLat: 53.5461, // TODO: geocode address
        deliveryLng: -113.4937,
        items: cart.map((c) => ({
          menuItemId: c.menuItemId,
          name: c.name,
          quantity: c.qty,
          unitPriceInCents: c.unitPriceInCents,
          modifiers: c.modifiers.map((m) => ({
            modifierId: m.modifierId,
            name: m.name,
            priceInCents: m.priceInCents,
            quantity: m.quantity,
          })),
        })),
        subtotalInCents: subtotalCents,
        taxInCents: taxCents,
        deliveryFeeInCents: deliveryFeeCents,
        courierCostInCents: courierCostCents,
        totalInCents: totalCents,
      })
      setOrderPlaced(true)
      setCart([])
    } catch {
      setError('Something went wrong. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  if (orderPlaced) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-24 text-center">
        <div className="mb-6 text-5xl">✓</div>
        <h1 className="mb-3 font-serif text-3xl font-bold text-[var(--color-primary)]">Order placed</h1>
        <p className="mb-8 text-[var(--color-muted)]">
          We're finding a driver. You'll get a text at{' '}
          <strong className="text-[var(--color-primary)]">{customerPhone}</strong> with updates.
        </p>
        <button
          onClick={() => setOrderPlaced(false)}
          className="rounded bg-[var(--color-primary)] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-gray-800"
        >
          Place another order
        </button>
      </div>
    )
  }

  return (
    <>
      <div className="grid gap-8 py-10 lg:grid-cols-3">
        {/* Menu */}
        <div className="lg:col-span-2">
          {categories.length > 1 && (
            <div className="mb-6 flex flex-wrap gap-2">
              <button
                onClick={() => setActiveCategory(null)}
                className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
                  !activeCategory
                    ? 'bg-[var(--color-primary)] text-white'
                    : 'border border-[var(--color-border)] text-[var(--color-muted)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]'
                }`}
              >
                All
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setActiveCategory(cat.id)}
                  className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
                    activeCategory === cat.id
                      ? 'bg-[var(--color-primary)] text-white'
                      : 'border border-[var(--color-border)] text-[var(--color-muted)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          )}

          {filteredCategories.length === 0 ? (
            <p className="py-10 text-center text-[var(--color-muted)]">No menu items available.</p>
          ) : (
            filteredCategories.map((cat) => (
              <div key={cat.id} className="mb-8">
                <h2 className="mb-1 font-serif text-xl font-bold text-[var(--color-primary)]">{cat.name}</h2>
                {cat.description && <p className="mb-4 text-sm text-[var(--color-muted)]">{cat.description}</p>}
                <div className="space-y-3">
                  {cat.items.map(({ item }) => {
                    const isOutOfStock = item.status === 'OUT_OF_STOCK'
                    return (
                      <div
                        key={item.id}
                        className={`flex items-start justify-between rounded-lg border border-[var(--color-border)] bg-white p-4 transition ${isOutOfStock ? 'opacity-60' : 'hover:border-gray-300'}`}
                      >
                        <div className="flex flex-1 gap-4">
                          {item.imageUrl && (
                            <img
                              src={item.imageUrl}
                              alt={item.name}
                              className="h-20 w-20 shrink-0 rounded-lg object-cover"
                            />
                          )}
                          <div className="flex-1 pr-4">
                            <h3 className="font-semibold text-[var(--color-primary)]">{item.name}</h3>
                            {item.description && (
                              <p className="mt-0.5 text-sm text-[var(--color-muted)] line-clamp-2">{item.description}</p>
                            )}
                            <div className="mt-2 flex items-center gap-2">
                              <span className="font-semibold text-[var(--color-primary)]">
                                {formatPrice(item.priceInCents)}
                              </span>
                              {item.compareAtPriceInCents && (
                                <span className="text-sm text-[var(--color-muted)] line-through">
                                  {formatPrice(item.compareAtPriceInCents)}
                                </span>
                              )}
                              {isOutOfStock && (
                                <span className="rounded bg-red-100 px-1.5 py-0.5 text-xs font-medium text-red-600">
                                  Sold out
                                </span>
                              )}
                            </div>
                            {item.tags.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-1">
                                {item.tags.map((tag) => (
                                  <span
                                    key={tag}
                                    className="rounded bg-[var(--color-surface)] px-2 py-0.5 text-xs text-[var(--color-muted)]"
                                  >
                                    {tag}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                        <button
                          onClick={() => handleAddItem(item)}
                          disabled={isOutOfStock}
                          className="mt-1 shrink-0 rounded border border-[var(--color-border)] bg-white px-4 py-2 text-sm font-semibold text-[var(--color-primary)] transition hover:bg-[var(--color-surface)] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {isOutOfStock ? 'Sold out' : 'Add'}
                        </button>
                      </div>
                    )
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Cart + Checkout */}
        <div className="lg:col-span-1">
          <div className="sticky top-20 rounded-lg border border-[var(--color-border)] bg-white p-5">
            <h2 className="mb-4 font-serif text-lg font-bold text-[var(--color-primary)]">Your Order</h2>

            {cart.length === 0 ? (
              <p className="text-sm text-[var(--color-muted)]">Your cart is empty.</p>
            ) : (
              <>
                <div className="space-y-3">
                  {cart.map((item) => (
                    <div key={item.cartKey} className="text-sm">
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="font-medium text-[var(--color-primary)]">{item.qty}x</span>{' '}
                          <span className="text-[var(--color-primary)]">{item.name}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[var(--color-primary)]">{formatPrice(cartItemTotal(item))}</span>
                          <button
                            onClick={() => removeFromCart(item.cartKey)}
                            className="text-gray-400 hover:text-red-500"
                          >
                            ×
                          </button>
                        </div>
                      </div>
                      {item.modifiers.length > 0 && (
                        <div className="mt-0.5 pl-6 text-xs text-[var(--color-muted)]">
                          {item.modifiers.map((m) => (
                            <div key={m.modifierId}>
                              {m.name}
                              {m.priceInCents > 0 && ` +${formatPrice(m.priceInCents)}`}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <div className="mt-4 space-y-1 border-t border-[var(--color-border)] pt-3 text-sm">
                  <div className="flex justify-between text-[var(--color-muted)]">
                    <span>Subtotal</span>
                    <span>{formatPrice(subtotalCents)}</span>
                  </div>
                  <div className="flex justify-between text-[var(--color-muted)]">
                    <span>Tax</span>
                    <span>{formatPrice(taxCents)}</span>
                  </div>
                  <div className="flex justify-between text-[var(--color-muted)]">
                    <span>Delivery fee</span>
                    <span>
                      {quoteLoading
                        ? '…'
                        : !customerAddress || !customerPhone
                          ? 'Enter address & phone'
                          : deliveryQuote && !deliveryQuote.available
                            ? deliveryQuote.reason === 'out_of_range'
                              ? 'Out of range'
                              : deliveryQuote.reason === 'delivery_disabled'
                                ? 'Pickup only'
                                : 'Unavailable'
                            : formatPrice(deliveryFeeCents)}
                    </span>
                  </div>
                  <div className="flex justify-between font-semibold text-[var(--color-primary)]">
                    <span>Total</span>
                    <span>{formatPrice(totalCents)}</span>
                  </div>
                </div>

                <form onSubmit={handleSubmit} className="mt-5 space-y-3">
                  <input
                    type="text"
                    placeholder="Your name"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full rounded border border-[var(--color-border)] px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
                  />
                  <input
                    type="tel"
                    placeholder="Phone number"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    className="w-full rounded border border-[var(--color-border)] px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
                  />
                  <input
                    type="text"
                    placeholder="Delivery address"
                    required
                    value={customerAddress}
                    onChange={(e) => setCustomerAddress(e.target.value)}
                    className="w-full rounded border border-[var(--color-border)] px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
                  />

                  {error && <p className="text-sm text-red-500">{error}</p>}

                  <button
                    type="submit"
                    disabled={submitting || !deliveryQuote?.available}
                    className="w-full rounded bg-[var(--color-primary)] py-3 text-sm font-semibold text-white transition hover:bg-gray-800 disabled:opacity-50"
                  >
                    {submitting
                      ? 'Placing order...'
                      : !deliveryQuote?.available
                        ? 'Delivery unavailable'
                        : `Place Order — ${formatPrice(totalCents)}`}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Modifier modal */}
      {modifierItem && (
        <ModifierModal
          item={modifierItem}
          onAdd={(modifiers) => {
            addToCart(modifierItem, modifiers)
            setModifierItem(null)
          }}
          onClose={() => setModifierItem(null)}
        />
      )}
    </>
  )
}
