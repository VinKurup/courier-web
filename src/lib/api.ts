const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000'

// ─── Types ──────────────────────────────────────────────────────────────────

export type DeliveryOffsetMode = 'PASSTHROUGH' | 'ABSORB_ALL' | 'FIXED_OFFSET' | 'FREE_OVER_THRESHOLD'

export type PaymentMethod = 'ONLINE' | 'IN_STORE'

export interface Restaurant {
  id: string
  name: string
  slug: string
  address: string
  address2?: string
  city: string
  province: string
  postalCode: string
  country: string
  lat: number
  lng: number
  phone: string
  email?: string
  timezone: string
  isActive: boolean
  deliveryEnabled: boolean
  maxDeliveryRadiusKm?: number
  deliveryOffsetMode?: DeliveryOffsetMode
  deliveryOffsetAmountInCents?: number
  acceptedPaymentMethods: PaymentMethod[]
  organization?: {
    id: string
    brandProfile?: Record<string, unknown>
    assets?: Record<string, unknown>
    storefront?: Storefront
  }
}

export interface StorefrontTheme {
  primaryColor?: string
  secondaryColor?: string
  backgroundColor?: string
  textColor?: string
  accentColor?: string
  headingFont?: string
  bodyFont?: string
  heroImageUrl?: string
  borderRadius?: 'none' | 'sm' | 'md' | 'lg' | 'full'
  spacing?: 'compact' | 'normal' | 'spacious'
  /** @deprecated Use headingFont/bodyFont instead */
  fontFamily?: string
}

export interface StorefrontSection {
  id: string
  type: 'hero' | 'about' | 'featured' | 'menu' | 'cta' | 'gallery' | 'hours' | 'footer'
  props: Record<string, unknown>
}

export interface Storefront {
  id: string
  subdomain: string
  customDomain?: string
  theme?: StorefrontTheme
  sections?: StorefrontSection[]
  seoTitle?: string
  seoDescription?: string
  faviconUrl?: string
  isLive: boolean
}

export interface Modifier {
  id: string
  name: string
  priceInCents: number
  isDefault: boolean
  isAvailable: boolean
}

export interface ModifierGroup {
  id: string
  name: string
  description?: string
  minSelections: number
  maxSelections: number
  modifiers: Modifier[]
}

export interface MenuItem {
  id: string
  name: string
  description?: string
  priceInCents: number
  compareAtPriceInCents?: number
  imageUrl?: string
  status: string
  calories?: number
  prepTimeMin?: number
  tags: string[]
  modifierGroups: Array<{ group: ModifierGroup; sortOrder: number }>
}

export interface MenuCategory {
  id: string
  name: string
  description?: string
  imageUrl?: string
  items: Array<{ item: MenuItem; sortOrder: number }>
}

// ─── Cart Types ─────────────────────────────────────────────────────────────

export interface SelectedModifier {
  modifierId: string
  name: string
  priceInCents: number
  quantity: number
}

export interface CartItem {
  /** Unique key for cart deduplication (menuItemId + sorted modifier IDs) */
  cartKey: string
  menuItemId: string
  name: string
  unitPriceInCents: number
  qty: number
  modifiers: SelectedModifier[]
}

// ─── API Calls ──────────────────────────────────────────────────────────────

export async function fetchRestaurants(): Promise<Restaurant[]> {
  const res = await fetch(`${API_URL}/v1/restaurants/public`)
  if (!res.ok) throw new Error('Failed to fetch restaurants')
  return res.json()
}

export async function fetchRestaurant(id: string): Promise<Restaurant> {
  const res = await fetch(`${API_URL}/v1/restaurants/public/${id}`)
  if (!res.ok) throw new Error('Restaurant not found')
  return res.json()
}

export async function fetchRestaurantBySlug(slug: string): Promise<Restaurant> {
  const res = await fetch(`${API_URL}/v1/restaurants/public/by-slug/${slug}`)
  if (!res.ok) throw new Error('Restaurant not found')
  return res.json()
}

export async function fetchMenu(restaurantId: string): Promise<MenuCategory[]> {
  const res = await fetch(`${API_URL}/v1/restaurants/public/${restaurantId}/menu`)
  if (!res.ok) throw new Error('Failed to fetch menu')
  return res.json()
}

export async function fetchMenuBySlug(slug: string): Promise<MenuCategory[]> {
  const res = await fetch(`${API_URL}/v1/restaurants/public/by-slug/${slug}/menu`)
  if (!res.ok) throw new Error('Failed to fetch menu')
  return res.json()
}

export async function createOrder(
  order: {
    restaurantId: string
    type?: 'DELIVERY' | 'PICKUP' | 'DINE_IN'
    customerName: string
    customerPhone: string
    customerEmail?: string
    deliveryAddress?: string
    deliveryLat?: number
    deliveryLng?: number
    deliveryNotes?: string
    items: Array<{
      menuItemId?: string
      name: string
      quantity: number
      unitPriceInCents: number
      notes?: string
      modifiers?: Array<{
        modifierId?: string
        name: string
        priceInCents: number
        quantity?: number
      }>
    }>
    subtotalInCents: number
    taxInCents: number
    deliveryFeeInCents?: number
    courierCostInCents?: number
    tipInCents?: number
    discountInCents?: number
    totalInCents: number
    notes?: string
  },
  /** Optional shopper Clerk token. If present, the order is linked to the shopper's account and accrues loyalty. */
  shopperToken?: string | null,
) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (shopperToken) headers.Authorization = `Bearer ${shopperToken}`
  const res = await fetch(`${API_URL}/v1/orders`, {
    method: 'POST',
    headers,
    body: JSON.stringify(order),
  })
  if (!res.ok) throw new Error('Failed to place order')
  return res.json()
}

export interface DeliveryQuote {
  available: boolean
  /** What we owe DoorDash (informational; the customer doesn't see this directly). */
  courierCostInCents: number
  /** What the customer pays at checkout, after the restaurant's offset policy. */
  customerDeliveryLineInCents: number
  etaMinutes: number
  distanceKm: number
  reason?: 'delivery_disabled' | 'out_of_range' | 'courier_unavailable'
}

export async function fetchDeliveryQuote(args: {
  restaurantId: string
  address: string
  lat: number
  lng: number
  subtotalInCents: number
  phone: string
}): Promise<DeliveryQuote> {
  const params = new URLSearchParams({
    restaurantId: args.restaurantId,
    address: args.address,
    lat: String(args.lat),
    lng: String(args.lng),
    subtotalInCents: String(args.subtotalInCents),
    phone: args.phone,
  })
  const res = await fetch(`${API_URL}/v1/delivery/quote?${params}`)
  if (!res.ok) throw new Error('Failed to get delivery quote')
  return res.json()
}

// ─── Order Types ───────────────────────────────────────────────────────────

export interface OrderItem {
  id: string
  name: string
  quantity: number
  unitPriceInCents: number
  totalInCents: number
  notes?: string
}

export interface OrderAssignment {
  id: string
  status: 'OFFERED' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED'
  driver: {
    id: string
    phone: string
  }
}

export interface Order {
  id: string
  orderNumber: number
  type: 'DELIVERY' | 'PICKUP' | 'DINE_IN'
  status: 'PENDING' | 'CONFIRMED' | 'PREPARING' | 'READY' | 'ASSIGNED' | 'PICKED_UP' | 'DELIVERED' | 'COMPLETED' | 'CANCELLED' | 'REFUNDED'
  customerName: string
  customerPhone: string
  customerEmail?: string
  deliveryAddress?: string
  deliveryNotes?: string
  subtotalInCents: number
  taxInCents: number
  deliveryFeeInCents: number
  tipInCents: number
  discountInCents: number
  totalInCents: number
  notes?: string
  createdAt: string
  confirmedAt?: string
  readyAt?: string
  pickedUpAt?: string
  deliveredAt?: string
  cancelledAt?: string
  items: OrderItem[]
  assignments: OrderAssignment[]
}

// ─── Authenticated API Calls ───────────────────────────────────────────────

/** Fetch restaurants for the authenticated user's org (dashboard use) */
export async function fetchMyRestaurants(token: string): Promise<Restaurant[]> {
  const res = await fetch(`${API_URL}/v1/restaurants`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) throw new Error('Failed to fetch restaurants')
  return res.json()
}

/** Fetch menu for a restaurant (authenticated, for dashboard) */
export async function fetchMyMenu(restaurantId: string, token: string): Promise<MenuCategory[]> {
  const res = await fetch(`${API_URL}/v1/restaurants/public/${restaurantId}/menu`)
  if (!res.ok) throw new Error('Failed to fetch menu')
  return res.json()
}

/** Fetch storefront config (authenticated) */
export async function fetchStorefront(token: string): Promise<Storefront & { subdomain: string | null }> {
  const res = await fetch(`${API_URL}/v1/brand/storefront`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) throw new Error('Failed to fetch storefront')
  return res.json()
}

export type CustomDomainPhase = 'pending_dns' | 'pending_ssl' | 'active' | 'error'

export interface CustomDomainStatusResponse {
  connected: boolean
  domain?: string
  status?: { phase: CustomDomainPhase; verificationErrors?: string[] }
  cnameTarget?: string
}

/** Re-poll Cloudflare for the current cert/DNS status of the org's custom domain. */
export async function fetchCustomDomainStatus(
  token: string,
): Promise<CustomDomainStatusResponse> {
  const res = await fetch(`${API_URL}/v1/brand/storefront/custom-domain/status`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) throw new Error('Failed to fetch domain status')
  return res.json()
}

/** Update storefront config (authenticated) */
export async function updateStorefront(
  data: {
    subdomain?: string
    customDomain?: string
    theme?: Record<string, unknown>
    seoTitle?: string
    seoDescription?: string
    faviconUrl?: string
    isLive?: boolean
  },
  token: string,
): Promise<Storefront> {
  const res = await fetch(`${API_URL}/v1/brand/storefront`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  })
  if (!res.ok) throw new Error('Failed to update storefront')
  return res.json()
}

/** Create a restaurant (and ensure a Storefront row) for the authenticated org. */
export async function createRestaurant(
  data: {
    name: string
    slug: string
    address: string
    address2?: string
    city: string
    province: string
    postalCode: string
    country?: string
    phone: string
    email?: string
  },
  token: string,
): Promise<Restaurant> {
  const res = await fetch(`${API_URL}/v1/restaurants`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  })
  if (!res.ok) {
    const text = await res.text()
    throw new Error(text || `Failed to create restaurant (${res.status})`)
  }
  return res.json()
}

/** Reorder categories for a restaurant (authenticated) */
export async function reorderCategories(
  restaurantId: string,
  categoryIds: string[],
  token: string,
): Promise<void> {
  const res = await fetch(`${API_URL}/v1/restaurants/${restaurantId}/categories/reorder`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ categoryIds }),
  })
  if (!res.ok) throw new Error('Failed to reorder categories')
}

/** Reorder items within a category (authenticated) */
export async function reorderCategoryItems(
  categoryId: string,
  itemIds: string[],
  token: string,
): Promise<void> {
  const res = await fetch(`${API_URL}/v1/restaurants/categories/${categoryId}/items/reorder`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ itemIds }),
  })
  if (!res.ok) throw new Error('Failed to reorder items')
}

/** Fetch orders for a restaurant (authenticated) */
export async function fetchOrders(restaurantId: string, token: string, status?: string): Promise<Order[]> {
  const params = status ? `?status=${status}` : ''
  const res = await fetch(`${API_URL}/v1/restaurants/${restaurantId}/orders${params}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) throw new Error('Failed to fetch orders')
  return res.json()
}

/** Update restaurant details (authenticated) */
export async function updateRestaurant(
  restaurantId: string,
  data: Partial<Pick<Restaurant, 'name' | 'address' | 'city' | 'province' | 'postalCode' | 'phone' | 'email' | 'deliveryEnabled' | 'maxDeliveryRadiusKm' | 'deliveryOffsetMode' | 'deliveryOffsetAmountInCents' | 'acceptedPaymentMethods'>>,
  token: string,
): Promise<Restaurant> {
  const res = await fetch(`${API_URL}/v1/restaurants/${restaurantId}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  })
  if (!res.ok) throw new Error('Failed to update restaurant')
  return res.json()
}

// ─── Power Portal ──────────────────────────────────────────────────────────

export interface Me {
  id: string
  tags: string[]
  organizationId: string
  role: string
  plan: string
}

export interface PowerOrganization {
  id: string
  brandProfile: Record<string, unknown> | null
  assets: Record<string, unknown> | null
  agentRules: string | null
  stripeCustomerId: string | null
  stripeConnectAccountId: string | null
  stripeConnectOnboardedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface CreateRestaurantInput {
  name: string
  slug: string
  address: string
  address2?: string
  city: string
  province: string
  postalCode: string
  country?: string
  lat: number
  lng: number
  phone: string
  email?: string
  timezone?: string
  deliveryEnabled?: boolean
  maxDeliveryRadiusKm?: number
  deliveryOffsetMode?: DeliveryOffsetMode
  deliveryOffsetAmountInCents?: number
}

export async function fetchMe(token: string): Promise<Me> {
  const res = await fetch(`${API_URL}/v1/me`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) throw new Error('Failed to fetch user')
  return res.json()
}

export async function fetchAllOrgs(token: string): Promise<{ data: PowerOrganization[]; rowCount: number }> {
  const res = await fetch(`${API_URL}/v1/organizations?take=100`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) throw new Error('Failed to fetch organizations')
  return res.json()
}

export async function fetchOrg(token: string, id: string): Promise<PowerOrganization> {
  const res = await fetch(`${API_URL}/v1/organizations/${id}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) throw new Error('Organization not found')
  return res.json()
}

export async function fetchOrgRestaurants(token: string, orgId: string): Promise<Restaurant[]> {
  const res = await fetch(`${API_URL}/v1/organizations/${orgId}/restaurants`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) throw new Error('Failed to fetch restaurants')
  return res.json()
}

export async function createOrgRestaurant(
  token: string,
  orgId: string,
  input: CreateRestaurantInput,
): Promise<Restaurant> {
  const res = await fetch(`${API_URL}/v1/organizations/${orgId}/restaurants`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(input),
  })
  if (!res.ok) {
    const body = await res.text().catch(() => '')
    throw new Error(body || 'Failed to create restaurant')
  }
  return res.json()
}

// ─── Payments / Stripe Connect ─────────────────────────────────────────────

export interface ConnectStatus {
  connected: boolean
  onboardingComplete: boolean
  chargesEnabled: boolean
  payoutsEnabled: boolean
  detailsSubmitted: boolean
  requirements?: string[]
}

/** Fetch Stripe Connect onboarding status for the current org (authenticated) */
export async function fetchConnectStatus(token: string): Promise<ConnectStatus> {
  const res = await fetch(`${API_URL}/v1/payments/connect/status`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) throw new Error('Failed to fetch payment status')
  return res.json()
}

/** Start (or resume) Stripe Connect onboarding — returns a hosted URL to redirect to */
export async function startConnectOnboarding(
  token: string,
  refreshUrl: string,
  returnUrl: string,
): Promise<{ url: string }> {
  const res = await fetch(`${API_URL}/v1/payments/connect/onboarding`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ refreshUrl, returnUrl }),
  })
  if (!res.ok) throw new Error('Failed to start Stripe onboarding')
  return res.json()
}

/** Toggle menu item stock status (authenticated) */
export async function updateMenuItemStatus(
  itemId: string,
  status: 'ACTIVE' | 'OUT_OF_STOCK',
  token: string,
): Promise<void> {
  const res = await fetch(`${API_URL}/v1/restaurants/menu-items/${itemId}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ status }),
  })
  if (!res.ok) throw new Error('Failed to update item status')
}

// ─── Shopper Account ───────────────────────────────────────────────────────

export interface ShopperProfile {
  id: string
  email: string | null
  firstName: string | null
  lastName: string | null
  imageUrl: string | null
  loyalty: ShopperLoyalty[]
}

export interface ShopperLoyalty {
  customerId: string
  organizationId: string
  restaurants: Array<{ id: string; name: string; slug: string }>
  loyaltyPoints: number
  totalOrders: number
  totalSpentInCents: number
}

export interface ShopperOrder extends Omit<Order, 'assignments'> {
  restaurant: { id: string; name: string; slug: string }
}

export async function fetchShopperMe(token: string): Promise<ShopperProfile> {
  const res = await fetch(`${API_URL}/v1/shopper/me`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) throw new Error('Failed to fetch shopper profile')
  return res.json()
}

export async function fetchShopperOrders(token: string): Promise<ShopperOrder[]> {
  const res = await fetch(`${API_URL}/v1/shopper/orders`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) throw new Error('Failed to fetch shopper orders')
  return res.json()
}

export async function fetchShopperLoyalty(token: string): Promise<ShopperLoyalty[]> {
  const res = await fetch(`${API_URL}/v1/shopper/loyalty`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) throw new Error('Failed to fetch loyalty')
  return res.json()
}

// ─── Helpers ────────────────────────────────────────────────────────────────

export function formatPrice(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`
}

/** Generate a unique cart key for an item + its selected modifiers */
export function cartKey(menuItemId: string, modifiers: SelectedModifier[]): string {
  const modKey = modifiers
    .map((m) => m.modifierId)
    .sort()
    .join(',')
  return `${menuItemId}:${modKey}`
}

/** Calculate the total price of a cart item including modifiers */
export function cartItemTotal(item: CartItem): number {
  const modifierTotal = item.modifiers.reduce((sum, m) => sum + m.priceInCents * m.quantity, 0)
  return (item.unitPriceInCents + modifierTotal) * item.qty
}
