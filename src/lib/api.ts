const API_URL = import.meta.env.VITE_API_URL || "http://localhost:4000";

// ─── Types ──────────────────────────────────────────────────────────────────

export type DeliveryOffsetMode =
  | "PASSTHROUGH"
  | "ABSORB_ALL"
  | "FIXED_OFFSET"
  | "FREE_OVER_THRESHOLD";

export type PaymentMethod = "ONLINE" | "IN_STORE";

export interface Restaurant {
  id: string;
  name: string;
  slug: string;
  address: string;
  address2?: string;
  city: string;
  province: string;
  postalCode: string;
  country: string;
  lat: number;
  lng: number;
  phone: string;
  email?: string;
  timezone: string;
  isActive: boolean;
  deliveryEnabled: boolean;
  maxDeliveryRadiusKm?: number;
  deliveryOffsetMode?: DeliveryOffsetMode;
  deliveryOffsetAmountInCents?: number;
  acceptedPaymentMethods: PaymentMethod[];
  collectsTax?: boolean;
  taxNumber?: string;
  acceptsReservations?: boolean;
  reservationWindowMinutes?: number;
  defaultTurnTimeMinutes?: number;
  organization?: {
    id: string;
    brandProfile?: Record<string, unknown>;
    assets?: Record<string, unknown>;
    storefront?: Storefront;
  };
}

export type FontSource = "google" | "fontshare";
export type FontCategory = "sans" | "serif" | "display" | "script" | "mono";

/** The API's verdict on a single theme font — see courier-api font-catalog.ts. */
export interface ResolvedFont {
  requested: string;
  renderable: boolean;
  family: string | null;
  source: FontSource | null;
  cssFamily: string | null;
}

export interface ResolvedThemeFonts {
  heading: ResolvedFont | null;
  body: ResolvedFont | null;
  stylesheets: string[];
}

/** One entry in the platform font palette (GET /v1/storefronts/fonts). */
export interface FontCatalogItem {
  family: string;
  source: FontSource;
  category: FontCategory;
}

export interface StorefrontTheme {
  primaryColor?: string;
  secondaryColor?: string;
  backgroundColor?: string;
  textColor?: string;
  accentColor?: string;
  headingFont?: string;
  bodyFont?: string;
  heroImageUrl?: string;
  borderRadius?: "none" | "sm" | "md" | "lg" | "full";
  spacing?: "compact" | "normal" | "spacious";
  /** @deprecated Use headingFont/bodyFont instead */
  fontFamily?: string;
  /** Server-resolved font verdict — populated on read responses, never stored. */
  resolvedFonts?: ResolvedThemeFonts;
}

export interface StorefrontSection {
  id: string;
  // 'footer' is legacy — top-level Storefront.footer is the supported path now.
  // Kept in the union for backward-compat reads of existing pilot storefronts.
  type:
    | "hero"
    | "about"
    | "featured"
    | "menu"
    | "cta"
    | "gallery"
    | "hours"
    | "footer"
    | "full_bleed_banner"
    | "columns";
  props: Record<string, unknown>;
}

export interface StorefrontNavItem {
  label: string;
  /** Must match a section.id; renderer uses it as an in-page anchor. */
  anchor: string;
}

export interface StorefrontHeader {
  logoUrl?: string;
  logoAssetId?: string;
  navItems?: StorefrontNavItem[];
  sticky?: boolean;
}

export interface StorefrontSocialLink {
  platform: string;
  url: string;
}

export interface StorefrontFooter {
  text?: string;
  socialLinks?: StorefrontSocialLink[];
  showPoweredBy?: boolean;
}

export interface Storefront {
  id: string;
  subdomain: string;
  customDomain?: string;
  theme?: StorefrontTheme;
  sections?: StorefrontSection[];
  header?: StorefrontHeader;
  footer?: StorefrontFooter;
  seoTitle?: string;
  seoDescription?: string;
  faviconUrl?: string;
  isLive: boolean;
  /** True when content fields have unpublished changes. */
  hasDraft?: boolean;
  /** ISO timestamp of last draft edit (UTC). Used to render "edited 2m ago". */
  draftUpdatedAt?: string | null;
}

export interface Modifier {
  id: string;
  name: string;
  priceInCents: number;
  isDefault: boolean;
  isAvailable: boolean;
}

export interface ModifierGroup {
  id: string;
  name: string;
  description?: string;
  minSelections: number;
  maxSelections: number;
  modifiers: Modifier[];
}

export interface MenuItem {
  id: string;
  name: string;
  description?: string;
  priceInCents: number;
  compareAtPriceInCents?: number;
  imageUrl?: string;
  status: string;
  calories?: number;
  prepTimeMin?: number;
  tags: string[];
  modifierGroups: Array<{ group: ModifierGroup; sortOrder: number }>;
}

export interface MenuCategory {
  id: string;
  name: string;
  description?: string;
  imageUrl?: string;
  isActive: boolean;
  // When false, the category renders in MenuDisplay (brand showcase) but is
  // hidden from OrderFlow (the cart). Use for view-only categories like
  // alcohol that aren't legal to sell online.
  isOrderable: boolean;
  // Time-of-day availability in the restaurant's local timezone, "HH:MM" 24h.
  // Both null = always available. If from > to, the window crosses midnight.
  availableFrom: string | null;
  availableTo: string | null;
  items: Array<{ item: MenuItem; sortOrder: number }>;
}

// ─── Menu change-set (agent staging) ─────────────────────────────────────────

export type MenuChangeOpType =
  | "createItem"
  | "updateItem"
  | "createCategory"
  | "updateCategory"
  | "deleteCategory"
  | "assignItemToCategories"
  | "createModifierGroup"
  | "updateModifierGroup"
  | "deleteModifierGroup"
  | "addModifier"
  | "updateModifier"
  | "removeModifier"
  | "attachModifierGroupToItems"
  | "detachModifierGroupFromItems";

export interface MenuChangeOp {
  opId: string;
  type: MenuChangeOpType;
  /** Raw staged tool args (snake_case keys: name, price_in_cents, category_ids, item_id, …). */
  args: Record<string, unknown>;
  summary: string;
  /** For create ops: the temp id later ops reference (resolved on confirm). */
  tempId?: string;
}

export interface MenuChangeSet {
  changeSetId: string;
  organizationId: string;
  ops: MenuChangeOp[];
  updatedAt: string;
}

// ─── Cart Types ─────────────────────────────────────────────────────────────

export interface SelectedModifier {
  modifierId: string;
  name: string;
  priceInCents: number;
  quantity: number;
}

export interface CartItem {
  /** Unique key for cart deduplication (menuItemId + sorted modifier IDs) */
  cartKey: string;
  menuItemId: string;
  name: string;
  unitPriceInCents: number;
  qty: number;
  modifiers: SelectedModifier[];
}

// ─── API Calls ──────────────────────────────────────────────────────────────

export async function fetchRestaurants(): Promise<Restaurant[]> {
  const res = await fetch(`${API_URL}/v1/restaurants/public`);
  if (!res.ok) throw new Error("Failed to fetch restaurants");
  return res.json();
}

export async function fetchRestaurant(id: string): Promise<Restaurant> {
  const res = await fetch(`${API_URL}/v1/restaurants/public/${id}`);
  if (!res.ok) throw new Error("Restaurant not found");
  return res.json();
}

export async function fetchRestaurantBySlug(slug: string): Promise<Restaurant> {
  const res = await fetch(`${API_URL}/v1/restaurants/public/by-slug/${slug}`);
  if (!res.ok) throw new Error("Restaurant not found");
  return res.json();
}

export async function fetchMenu(restaurantId: string): Promise<MenuCategory[]> {
  const res = await fetch(
    `${API_URL}/v1/restaurants/public/${restaurantId}/menu`,
  );
  if (!res.ok) throw new Error("Failed to fetch menu");
  return res.json();
}

export async function fetchMenuBySlug(slug: string): Promise<MenuCategory[]> {
  const res = await fetch(
    `${API_URL}/v1/restaurants/public/by-slug/${slug}/menu`,
  );
  if (!res.ok) throw new Error("Failed to fetch menu");
  return res.json();
}

/** The operator's pending, unconfirmed menu changes (null when nothing is staged). */
export async function getMenuChangeSet(
  token: string,
): Promise<MenuChangeSet | null> {
  const res = await fetch(`${API_URL}/v1/menu/change-set`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to load menu changes");
  // The endpoint returns the set or null; null serializes to an empty body.
  const text = await res.text();
  return text ? (JSON.parse(text) as MenuChangeSet) : null;
}

/** Apply every staged op in one transaction. Returns how many were applied. */
export async function confirmMenuChangeSet(
  token: string,
): Promise<{ applied: number }> {
  const res = await fetch(`${API_URL}/v1/menu/change-set/confirm`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "Failed to confirm changes");
    throw new Error(body || "Failed to confirm changes");
  }
  return res.json();
}

/** Drop the staged change-set without applying it. */
export async function discardMenuChangeSet(
  token: string,
): Promise<{ discarded: true }> {
  const res = await fetch(`${API_URL}/v1/menu/change-set/discard`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to discard changes");
  return res.json();
}

export async function createOrder(
  order: {
    restaurantId: string;
    type?: "DELIVERY" | "PICKUP" | "DINE_IN";
    customerName: string;
    customerPhone: string;
    customerEmail?: string;
    deliveryAddress?: string;
    deliveryLat?: number;
    deliveryLng?: number;
    deliveryNotes?: string;
    items: Array<{
      menuItemId?: string;
      name: string;
      quantity: number;
      unitPriceInCents: number;
      notes?: string;
      modifiers?: Array<{
        modifierId?: string;
        name: string;
        priceInCents: number;
        quantity?: number;
      }>;
    }>;
    subtotalInCents: number;
    taxInCents: number;
    deliveryFeeInCents?: number;
    courierCostInCents?: number;
    tipInCents?: number;
    discountInCents?: number;
    totalInCents: number;
    notes?: string;
  },
  /** Optional shopper Clerk token. If present, the order is linked to the shopper's account and accrues loyalty. */
  shopperToken?: string | null,
) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (shopperToken) headers.Authorization = `Bearer ${shopperToken}`;
  const res = await fetch(`${API_URL}/v1/orders`, {
    method: "POST",
    headers,
    body: JSON.stringify(order),
  });
  if (!res.ok) throw new Error("Failed to place order");
  return res.json();
}

export interface DeliveryQuote {
  available: boolean;
  /** What we owe DoorDash (informational; the customer doesn't see this directly). */
  courierCostInCents: number;
  /** What the customer pays at checkout, after the restaurant's offset policy. */
  customerDeliveryLineInCents: number;
  etaMinutes: number;
  distanceKm: number;
  reason?: "delivery_disabled" | "out_of_range" | "courier_unavailable";
}

export async function fetchDeliveryQuote(args: {
  restaurantId: string;
  address: string;
  lat: number;
  lng: number;
  subtotalInCents: number;
  phone: string;
}): Promise<DeliveryQuote> {
  const params = new URLSearchParams({
    restaurantId: args.restaurantId,
    address: args.address,
    lat: String(args.lat),
    lng: String(args.lng),
    subtotalInCents: String(args.subtotalInCents),
    phone: args.phone,
  });
  const res = await fetch(`${API_URL}/v1/delivery/quote?${params}`);
  if (!res.ok) throw new Error("Failed to get delivery quote");
  return res.json();
}

// ─── Order Types ───────────────────────────────────────────────────────────

export interface OrderItemModifier {
  id: string;
  name: string;
  priceInCents: number;
  quantity: number;
}

export interface OrderItem {
  id: string;
  name: string;
  quantity: number;
  unitPriceInCents: number;
  totalInCents: number;
  notes?: string;
  modifiers?: OrderItemModifier[];
  /** The catalog item this line came from. Used to pinpoint a redeemed reward
      line; null when the menu item was later deleted. */
  menuItemId?: string | null;
}

export interface Order {
  id: string;
  orderNumber: number;
  type: "DELIVERY" | "PICKUP" | "DINE_IN";
  status:
    | "PENDING"
    | "CONFIRMED"
    | "PREPARING"
    | "READY"
    | "ASSIGNED"
    | "PICKED_UP"
    | "DELIVERED"
    | "COMPLETED"
    | "CANCELLED"
    | "REFUNDED";
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  deliveryAddress?: string;
  deliveryNotes?: string;
  subtotalInCents: number;
  taxInCents: number;
  deliveryFeeInCents: number;
  tipInCents: number;
  discountInCents: number;
  totalInCents: number;
  paymentMethod?: "ONLINE" | "IN_STORE";
  paymentStatus:
    | "PENDING"
    | "AUTHORIZED"
    | "CAPTURED"
    | "FAILED"
    | "REFUNDED"
    | "PARTIALLY_REFUNDED";
  refundedInCents: number;
  refundReason?: string;
  refundedAt?: string;
  notes?: string;
  createdAt: string;
  confirmedAt?: string;
  readyAt?: string;
  pickedUpAt?: string;
  deliveredAt?: string;
  cancelledAt?: string;
  cancellationReason?: string;
  cancelledBy?: string;
  courierExternalId?: string;
  items: OrderItem[];
  couponUsages?: CouponUsageSummary[];
  /** Loyalty reward redeemed on this order, if any. The reward's menu item is
      added as a $0 line; these fields explain that line to the operator. */
  loyaltyRewardId?: string | null;
  loyaltyPointsSpent?: number;
  loyaltyReward?: { menuItemId: string | null } | null;
}

/**
 * Identify the order line that is a redeemed loyalty reward (a $0 line the
 * platform added when the shopper spent points), so the dashboard and receipt
 * can tag it. Returns the OrderItem id, or undefined when nothing was redeemed.
 *
 * Matches the reward's menu item among the $0 lines, so a customer who also
 * *paid* for the same item (a non-$0 line) doesn't get the wrong line tagged.
 * If the reward's menu item was deleted (menuItemId null) we fall back to the
 * sole $0 line; if that's ambiguous we tag nothing and rely on the order-level
 * badge + points line instead.
 */
export function rewardItemId(order: Order): string | undefined {
  if (!order.loyaltyPointsSpent || order.loyaltyPointsSpent <= 0)
    return undefined;
  const zeroLines = order.items.filter((i) => i.totalInCents === 0);
  if (zeroLines.length === 0) return undefined;

  const rewardMenuItemId = order.loyaltyReward?.menuItemId;
  if (rewardMenuItemId) {
    const match = zeroLines.find((i) => i.menuItemId === rewardMenuItemId);
    if (match) return match.id;
  }
  return zeroLines.length === 1 ? zeroLines[0].id : undefined;
}

export interface CouponUsageSummary {
  amountInCents: number;
  coupon?: {
    code: string;
    description?: string | null;
  };
}

// ─── Authenticated API Calls ───────────────────────────────────────────────

/** Fetch restaurants for the authenticated user's org (dashboard use) */
export async function fetchMyRestaurants(token: string): Promise<Restaurant[]> {
  const res = await fetch(`${API_URL}/v1/restaurants`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to fetch restaurants");
  return res.json();
}

/** Fetch a restaurant's menu via the public endpoint. */
export async function fetchMyMenu(
  restaurantId: string,
): Promise<MenuCategory[]> {
  const res = await fetch(
    `${API_URL}/v1/restaurants/public/${restaurantId}/menu`,
  );
  if (!res.ok) throw new Error("Failed to fetch menu");
  return res.json();
}

/** Fetch the platform font palette — every family the storefront can render. Public. */
export async function fetchFontCatalog(): Promise<FontCatalogItem[]> {
  const res = await fetch(`${API_URL}/v1/storefronts/fonts`);
  if (!res.ok) throw new Error("Failed to fetch font catalog");
  const data = await res.json();
  return data.fonts as FontCatalogItem[];
}

/** Fetch storefront config (authenticated) */
export async function fetchStorefront(
  token: string,
): Promise<Storefront & { subdomain: string | null }> {
  const res = await fetch(`${API_URL}/v1/brand/storefront`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to fetch storefront");
  const data = await res.json();
  data.sections = normalizeSections(data.sections);
  return data;
}

// sections is a Prisma JsonValue column — the agent (via MCP update_storefront)
// can write any JSON shape, including a stringified array. Recover when we can,
// drop to [] otherwise, so consumers never see a non-array.
function normalizeSections(raw: unknown): StorefrontSection[] {
  if (Array.isArray(raw)) return raw as StorefrontSection[];
  if (typeof raw === "string") {
    const parsed = parseLenient(raw);
    if (Array.isArray(parsed)) return parsed as StorefrontSection[];
  }
  return [];
}

// LLM-written JSON strings sometimes contain bogus escape sequences like `\s`
// (the model meant `\n` but typo'd). Try strict parse first; on failure, strip
// any backslash that isn't followed by a valid JSON escape character and retry.
function parseLenient(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    const repaired = raw.replace(/\\([^"\\/bfnrtu])/g, "$1");
    try {
      return JSON.parse(repaired);
    } catch {
      return null;
    }
  }
}

export type CustomDomainPhase =
  | "pending_dns"
  | "pending_ssl"
  | "active"
  | "error";

export interface CustomDomainStatusResponse {
  connected: boolean;
  domain?: string;
  status?: { phase: CustomDomainPhase; verificationErrors?: string[] };
  cnameTarget?: string;
}

/** Re-poll Cloudflare for the current cert/DNS status of the org's custom domain. */
export async function fetchCustomDomainStatus(
  token: string,
): Promise<CustomDomainStatusResponse> {
  const res = await fetch(
    `${API_URL}/v1/brand/storefront/custom-domain/status`,
    {
      headers: { Authorization: `Bearer ${token}` },
    },
  );
  if (!res.ok) throw new Error("Failed to fetch domain status");
  return res.json();
}

export interface ConnectCustomDomainResponse {
  domain: string;
  status: { phase: CustomDomainPhase; verificationErrors?: string[] };
  instructions: {
    recordType: "CNAME";
    name: string;
    target: string;
    ttl: string;
    note: string;
  };
}

/** Register the org's custom domain with Cloudflare for SaaS. */
export async function connectCustomDomain(
  domain: string,
  token: string,
): Promise<ConnectCustomDomainResponse> {
  const res = await fetch(`${API_URL}/v1/brand/storefront/custom-domain`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ domain }),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as {
      message?: string;
    } | null;
    throw new Error(body?.message || "Failed to connect domain");
  }
  return res.json();
}

/** Remove the org's custom domain registration from Cloudflare. */
export async function disconnectCustomDomain(token: string): Promise<void> {
  const res = await fetch(`${API_URL}/v1/brand/storefront/custom-domain`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to disconnect domain");
}

/** Update storefront config (authenticated) */
export async function updateStorefront(
  data: {
    subdomain?: string;
    customDomain?: string;
    theme?: Record<string, unknown>;
    sections?: StorefrontSection[];
    header?: StorefrontHeader | null;
    footer?: StorefrontFooter | null;
    seoTitle?: string;
    seoDescription?: string;
    faviconUrl?: string;
    isLive?: boolean;
  },
  token: string,
): Promise<Storefront> {
  const res = await fetch(`${API_URL}/v1/brand/storefront`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error("Failed to update storefront");
  return res.json();
}

/** Promote the draft to published. Idempotent if there's no draft. */
export async function publishStorefront(token: string): Promise<Storefront> {
  const res = await fetch(`${API_URL}/v1/brand/storefront/publish`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to publish storefront");
  const data = await res.json();
  data.sections = normalizeSections(data.sections);
  return data;
}

/** Discard the pending draft. */
export async function discardStorefrontDraft(
  token: string,
): Promise<Storefront> {
  const res = await fetch(`${API_URL}/v1/brand/storefront/discard`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to discard storefront draft");
  const data = await res.json();
  data.sections = normalizeSections(data.sections);
  return data;
}

/** Mint a short-lived token for embedding the draft preview iframe. */
export async function mintStorefrontPreviewToken(
  token: string,
): Promise<{ token: string; ttlSeconds: number }> {
  const res = await fetch(`${API_URL}/v1/brand/storefront/preview-token`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to mint preview token");
  return res.json();
}

// ─── Storefront asset library ──────────────────────────────────────────────

export type StorefrontAssetKind = "IMAGE" | "COLOR" | "FONT" | "TEXT";

export interface StorefrontImagePayload {
  url: string;
  alt?: string;
}
export interface StorefrontColorPayload {
  hex: string;
  role: "primary" | "accent" | "background" | "text" | "surface";
}
export interface StorefrontFontPayload {
  family: string;
  role: "heading" | "body";
}
export interface StorefrontTextPayload {
  content: string;
  kind: "heading" | "tagline" | "paragraph" | "hours" | "address";
}

export interface StorefrontAsset {
  id: string;
  organizationId: string;
  kind: StorefrontAssetKind;
  payload:
    | StorefrontImagePayload
    | StorefrontColorPayload
    | StorefrontFontPayload
    | StorefrontTextPayload;
  sourceUrl?: string | null;
  sourcePage?: string | null;
  contextHint?: string | null;
  hidden: boolean;
  ingestionJobId?: string | null;
  createdAt: string;
  updatedAt: string;
}

interface ListAssetsResponse {
  count: number;
  assets: StorefrontAsset[];
}

export async function listStorefrontAssets(
  token: string,
  opts: {
    kind?: StorefrontAssetKind;
    includeHidden?: boolean;
    limit?: number;
  } = {},
): Promise<ListAssetsResponse> {
  const params = new URLSearchParams();
  if (opts.kind) params.set("kind", opts.kind);
  if (opts.includeHidden) params.set("includeHidden", "true");
  if (opts.limit) params.set("limit", String(opts.limit));
  const qs = params.toString() ? `?${params.toString()}` : "";
  const res = await fetch(`${API_URL}/v1/brand/storefront/assets${qs}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to list storefront assets");
  return res.json();
}

export async function updateStorefrontAsset(
  id: string,
  data: {
    hidden?: boolean;
    payload?: Record<string, unknown>;
    contextHint?: string;
  },
  token: string,
): Promise<StorefrontAsset> {
  const res = await fetch(`${API_URL}/v1/brand/storefront/assets/${id}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error("Failed to update storefront asset");
  return res.json();
}

export async function deleteStorefrontAsset(
  id: string,
  token: string,
): Promise<void> {
  const res = await fetch(`${API_URL}/v1/brand/storefront/assets/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to delete storefront asset");
}

// ─── Storefront ingestion ──────────────────────────────────────────────────

export interface IngestionJob {
  id: string;
  organizationId: string;
  sourceUrl: string;
  status:
    | "pending"
    | "crawling"
    | "extracting"
    | "ready"
    | "failed"
    | "applied";
  errorMessage?: string | null;
  proposedTheme?: Record<string, unknown> | null;
  appliedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export async function startStorefrontIngest(
  url: string,
  token: string,
): Promise<IngestionJob> {
  const res = await fetch(`${API_URL}/v1/brand/storefront/ingest`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ url }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || "Failed to start ingestion");
  }
  return res.json();
}

export async function getStorefrontIngestJob(
  jobId: string,
  token: string,
): Promise<IngestionJob> {
  const res = await fetch(`${API_URL}/v1/brand/storefront/ingest/${jobId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to get ingestion job");
  return res.json();
}

/** Create a restaurant (and ensure a Storefront row) for the authenticated org. */
export async function createRestaurant(
  data: {
    name: string;
    slug: string;
    address: string;
    address2?: string;
    city: string;
    province: string;
    postalCode: string;
    country?: string;
    phone: string;
    email?: string;
  },
  token: string,
): Promise<Restaurant> {
  const res = await fetch(`${API_URL}/v1/restaurants`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Failed to create restaurant (${res.status})`);
  }
  return res.json();
}

/** Reorder categories for a restaurant (authenticated) */
export async function reorderCategories(
  restaurantId: string,
  categoryIds: string[],
  token: string,
): Promise<void> {
  const res = await fetch(
    `${API_URL}/v1/restaurants/${restaurantId}/categories/reorder`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ categoryIds }),
    },
  );
  if (!res.ok) throw new Error("Failed to reorder categories");
}

/** Reorder items within a category (authenticated) */
export async function reorderCategoryItems(
  categoryId: string,
  itemIds: string[],
  token: string,
): Promise<void> {
  const res = await fetch(
    `${API_URL}/v1/restaurants/categories/${categoryId}/items/reorder`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ itemIds }),
    },
  );
  if (!res.ok) throw new Error("Failed to reorder items");
}

/** Fetch orders for a restaurant (authenticated) */
export async function fetchOrders(
  restaurantId: string,
  token: string,
  status?: string,
): Promise<Order[]> {
  const params = status ? `?status=${status}` : "";
  const res = await fetch(
    `${API_URL}/v1/restaurants/${restaurantId}/orders${params}`,
    {
      headers: { Authorization: `Bearer ${token}` },
    },
  );
  if (!res.ok) throw new Error("Failed to fetch orders");
  return res.json();
}

// ─── Analytics ──────────────────────────────────────────────────────────────

export interface AnalyticsPeriodTotals {
  revenueInCents: number;
  orderCount: number;
  avgOrderValueInCents: number;
}

export interface AnalyticsDailyPoint {
  date: string;
  revenueInCents: number;
  orderCount: number;
}

export interface AnalyticsHourPoint {
  hour: number;
  count: number;
}

export interface AnalyticsTopItem {
  name: string;
  quantity: number;
  revenueInCents: number;
}

export interface AnalyticsServiceWindow {
  /** First hour to display, 0-23, restaurant-local. Inclusive. */
  startHour: number;
  /** One past the last hour to display, 1-24, restaurant-local. Exclusive. */
  endHour: number;
}

export interface AnalyticsSummary {
  timezone: string;
  today: AnalyticsPeriodTotals & { date: string };
  yesterday: AnalyticsPeriodTotals & { date: string };
  last7Days: AnalyticsPeriodTotals & { dailyRevenue: AnalyticsDailyPoint[] };
  ordersByHour: AnalyticsHourPoint[];
  /** Today's open→close hour range so the hourly chart skips dead hours. Null when closed today. */
  serviceWindow: AnalyticsServiceWindow | null;
  topItems: AnalyticsTopItem[];
}

/** Fetch the dashboard home stats summary (admin-only on the API). */
export async function fetchAnalyticsSummary(
  restaurantId: string,
  token: string,
): Promise<AnalyticsSummary> {
  const res = await fetch(
    `${API_URL}/v1/restaurants/${restaurantId}/analytics/summary`,
    {
      headers: { Authorization: `Bearer ${token}` },
    },
  );
  if (!res.ok) throw new Error("Failed to fetch analytics summary");
  return res.json();
}

/** Mark a pickup order as ready. Triggers the "your order is ready" customer email. */
export async function markOrderReady(
  orderId: string,
  token: string,
): Promise<Order> {
  const res = await fetch(`${API_URL}/v1/orders/${orderId}/mark-ready`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to mark order ready");
  return res.json();
}

/** Mark a pickup order as picked up by the customer. Closes the order out. */
export async function markOrderPickedUp(
  orderId: string,
  token: string,
): Promise<Order> {
  const res = await fetch(`${API_URL}/v1/orders/${orderId}/mark-picked-up`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to mark order picked up");
  return res.json();
}

export interface CancelOrderBody {
  reason: string;
  refundMode: "full" | "partial" | "none";
  refundAmountInCents?: number;
}

/**
 * Cancel an order. Cancels the courier delivery (if dispatched), optionally
 * refunds, and flips the order to CANCELLED. Returns 409 if the courier
 * rejects (driver already en route). org:admin only on the API.
 */
export async function cancelOrder(
  orderId: string,
  token: string,
  body: CancelOrderBody,
): Promise<Order> {
  const res = await fetch(`${API_URL}/v1/orders/${orderId}/cancel`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const payload = await res.json().catch(() => ({}));
    throw new Error(payload.message || "Failed to cancel order");
  }
  return res.json();
}

/** Remove a line item from an order; refunds the line value if Stripe-eligible. */
export async function removeOrderItem(
  orderId: string,
  itemId: string,
  token: string,
  body: { reason: string },
): Promise<Order> {
  const res = await fetch(`${API_URL}/v1/orders/${orderId}/items/${itemId}`, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const payload = await res.json().catch(() => ({}));
    throw new Error(payload.message || "Failed to remove item");
  }
  return res.json();
}

/**
 * Live operator queue: in-flight orders (any date) plus terminal orders
 * from today (restaurant-local). Bounded by a single day's volume.
 */
export async function fetchTodayOrders(
  restaurantId: string,
  token: string,
): Promise<Order[]> {
  const res = await fetch(
    `${API_URL}/v1/restaurants/${restaurantId}/orders/today`,
    {
      headers: { Authorization: `Bearer ${token}` },
    },
  );
  if (!res.ok) throw new Error("Failed to fetch today's orders");
  return res.json();
}

export interface OrderHistoryPage {
  items: Order[];
  nextCursor: string | null;
}

/** Prior-day terminal orders, cursor-paginated. */
export async function fetchOrderHistory(
  restaurantId: string,
  token: string,
  opts: { cursor?: string; limit?: number; from?: string; to?: string } = {},
): Promise<OrderHistoryPage> {
  const qs = new URLSearchParams();
  if (opts.cursor) qs.set("cursor", opts.cursor);
  if (opts.limit) qs.set("limit", String(opts.limit));
  if (opts.from) qs.set("from", opts.from);
  if (opts.to) qs.set("to", opts.to);
  const query = qs.toString();
  const res = await fetch(
    `${API_URL}/v1/restaurants/${restaurantId}/orders/history${query ? `?${query}` : ""}`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!res.ok) throw new Error("Failed to fetch order history");
  return res.json();
}

export interface OrderEventRow {
  id: string;
  orderId: string;
  type: string;
  payload: Record<string, unknown>;
  actorId: string | null;
  actorRole: string | null;
  createdAt: string;
}

/** Chronological audit timeline for an order. */
export async function fetchOrderEvents(
  orderId: string,
  token: string,
): Promise<OrderEventRow[]> {
  const res = await fetch(`${API_URL}/v1/orders/${orderId}/events`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to fetch order events");
  return res.json();
}

/** Reduce quantity and/or modify notes on a line item. */
export async function updateOrderItem(
  orderId: string,
  itemId: string,
  token: string,
  body: { quantity?: number; notes?: string | null; reason: string },
): Promise<Order> {
  const res = await fetch(`${API_URL}/v1/orders/${orderId}/items/${itemId}`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const payload = await res.json().catch(() => ({}));
    throw new Error(payload.message || "Failed to update item");
  }
  return res.json();
}

/**
 * Refund an online-paid order. Omit `amountInCents` for a full refund of the
 * remaining balance; pass it for a partial refund. org:admin only on the API.
 */
export async function refundOrder(
  orderId: string,
  token: string,
  body: {
    amountInCents?: number;
    reason?: string;
    idempotencyKey?: string;
  } = {},
): Promise<Order> {
  const res = await fetch(`${API_URL}/v1/payments/orders/${orderId}/refund`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.message ?? "Failed to refund order");
  }
  return res.json();
}

/** Update restaurant details (authenticated) */
export async function updateRestaurant(
  restaurantId: string,
  data: Partial<
    Pick<
      Restaurant,
      | "name"
      | "address"
      | "city"
      | "province"
      | "postalCode"
      | "phone"
      | "email"
      | "deliveryEnabled"
      | "maxDeliveryRadiusKm"
      | "deliveryOffsetMode"
      | "deliveryOffsetAmountInCents"
      | "acceptedPaymentMethods"
      | "collectsTax"
      | "taxNumber"
    >
  >,
  token: string,
): Promise<Restaurant> {
  const res = await fetch(`${API_URL}/v1/restaurants/${restaurantId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error("Failed to update restaurant");
  return res.json();
}

// ─── Operating hours & exceptions ───────────────────────────────────────────

export type DayOfWeek =
  | "MONDAY"
  | "TUESDAY"
  | "WEDNESDAY"
  | "THURSDAY"
  | "FRIDAY"
  | "SATURDAY"
  | "SUNDAY";

export interface OperatingHour {
  id: string;
  restaurantId: string;
  dayOfWeek: DayOfWeek;
  openTime: string;
  closeTime: string;
  isDelivery: boolean;
  isPickup: boolean;
  isDineIn: boolean;
}

export interface OperatingHourInput {
  dayOfWeek: DayOfWeek;
  openTime: string;
  closeTime: string;
  isDelivery?: boolean;
  isPickup?: boolean;
  isDineIn?: boolean;
}

export interface OperatingException {
  id: string;
  restaurantId: string;
  date: string;
  isClosed: boolean;
  openTime: string | null;
  closeTime: string | null;
  reason: string | null;
  createdAt: string;
}

export interface ExceptionDraft {
  draftId: string;
  organizationId: string;
  restaurantId: string;
  date: string;
  isClosed: boolean;
  openTime: string | null;
  closeTime: string | null;
  reason: string | null;
  summary: string;
}

export type ComposeExceptionResult =
  | { ok: true; draft: ExceptionDraft }
  | { ok: false; error: string; suggestions: string[] };

export async function fetchOperatingHours(
  restaurantId: string,
  token: string,
): Promise<OperatingHour[]> {
  const res = await fetch(
    `${API_URL}/v1/restaurants/${restaurantId}/operating-hours`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!res.ok) throw new Error("Failed to fetch operating hours");
  return res.json();
}

export async function setOperatingHours(
  restaurantId: string,
  hours: OperatingHourInput[],
  token: string,
): Promise<OperatingHour[]> {
  const res = await fetch(
    `${API_URL}/v1/restaurants/${restaurantId}/operating-hours`,
    {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ hours }),
    },
  );
  if (!res.ok) {
    const body = await res.text().catch(() => "Failed to save hours");
    throw new Error(body || "Failed to save hours");
  }
  return res.json();
}

export async function fetchOperatingExceptions(
  restaurantId: string,
  token: string,
  range?: { from?: string; to?: string },
): Promise<OperatingException[]> {
  const qs = new URLSearchParams();
  if (range?.from) qs.set("from", range.from);
  if (range?.to) qs.set("to", range.to);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  const res = await fetch(
    `${API_URL}/v1/restaurants/${restaurantId}/operating-exceptions${suffix}`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!res.ok) throw new Error("Failed to fetch exceptions");
  return res.json();
}

export async function deleteOperatingException(
  restaurantId: string,
  exceptionId: string,
  token: string,
): Promise<void> {
  const res = await fetch(
    `${API_URL}/v1/restaurants/${restaurantId}/operating-exceptions/${exceptionId}`,
    {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    },
  );
  if (!res.ok) throw new Error("Failed to delete exception");
}

/**
 * Magic composer for operating-hour exceptions: one plain-English sentence
 * ("Canada Day closed", "Closing 5pm Friday for a private event") → one
 * structured draft. The dashboard surfaces the draft as a card; the operator
 * clicks Activate to call confirmExceptionDraft.
 */
export async function composeException(
  restaurantId: string,
  prompt: string,
  token: string,
  priorDraftId?: string,
): Promise<ComposeExceptionResult> {
  const res = await fetch(`${API_URL}/v1/operating-exceptions/compose`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ restaurantId, prompt, priorDraftId }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "Failed to compose exception");
    throw new Error(body || "Failed to compose exception");
  }
  return res.json();
}

export async function confirmExceptionDraft(
  draftId: string,
  token: string,
): Promise<OperatingException> {
  const res = await fetch(`${API_URL}/v1/operating-exceptions/confirm`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ draftId }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "Failed to confirm exception");
    throw new Error(body || "Failed to confirm exception");
  }
  return res.json();
}

export interface IsOpenResult {
  isOpen: boolean;
  opensAt?: string;
  closesAt?: string;
  reason?: string;
}

export async function fetchRestaurantIsOpen(
  restaurantId: string,
): Promise<IsOpenResult> {
  const res = await fetch(
    `${API_URL}/v1/restaurants/public/${restaurantId}/is-open`,
  );
  if (!res.ok) throw new Error("Failed to fetch open status");
  return res.json();
}

// ─── Power Portal ──────────────────────────────────────────────────────────

export interface Me {
  id: string;
  tags: string[];
  organizationId: string;
  role: string;
  plan: string;
}

export interface PowerOrganization {
  id: string;
  brandProfile: Record<string, unknown> | null;
  assets: Record<string, unknown> | null;
  agentRules: string | null;
  stripeCustomerId: string | null;
  stripeConnectAccountId: string | null;
  stripeConnectOnboardedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateRestaurantInput {
  name: string;
  slug: string;
  address: string;
  address2?: string;
  city: string;
  province: string;
  postalCode: string;
  country?: string;
  lat: number;
  lng: number;
  phone: string;
  email?: string;
  timezone?: string;
  deliveryEnabled?: boolean;
  maxDeliveryRadiusKm?: number;
  deliveryOffsetMode?: DeliveryOffsetMode;
  deliveryOffsetAmountInCents?: number;
}

export async function fetchMe(token: string): Promise<Me> {
  const res = await fetch(`${API_URL}/v1/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to fetch user");
  return res.json();
}

export async function fetchAllOrgs(
  token: string,
): Promise<{ data: PowerOrganization[]; rowCount: number }> {
  const res = await fetch(`${API_URL}/v1/organizations?take=100`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to fetch organizations");
  return res.json();
}

export async function fetchOrg(
  token: string,
  id: string,
): Promise<PowerOrganization> {
  const res = await fetch(`${API_URL}/v1/organizations/${id}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Organization not found");
  return res.json();
}

export async function fetchOrgRestaurants(
  token: string,
  orgId: string,
): Promise<Restaurant[]> {
  const res = await fetch(`${API_URL}/v1/organizations/${orgId}/restaurants`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to fetch restaurants");
  return res.json();
}

export async function createOrgRestaurant(
  token: string,
  orgId: string,
  input: CreateRestaurantInput,
): Promise<Restaurant> {
  const res = await fetch(`${API_URL}/v1/organizations/${orgId}/restaurants`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(body || "Failed to create restaurant");
  }
  return res.json();
}

// ─── Payments / Stripe Connect ─────────────────────────────────────────────

export interface ConnectStatus {
  connected: boolean;
  onboardingComplete: boolean;
  chargesEnabled: boolean;
  payoutsEnabled: boolean;
  detailsSubmitted: boolean;
  requirements?: string[];
}

/** Fetch Stripe Connect onboarding status for the current org (authenticated) */
export async function fetchConnectStatus(
  token: string,
): Promise<ConnectStatus> {
  const res = await fetch(`${API_URL}/v1/payments/connect/status`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to fetch payment status");
  return res.json();
}

/** Start (or resume) Stripe Connect onboarding — returns a hosted URL to redirect to */
export async function startConnectOnboarding(
  token: string,
  refreshUrl: string,
  returnUrl: string,
): Promise<{ url: string }> {
  const res = await fetch(`${API_URL}/v1/payments/connect/onboarding`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ refreshUrl, returnUrl }),
  });
  if (!res.ok) throw new Error("Failed to start Stripe onboarding");
  return res.json();
}

// ─── Billing / Subscriptions ───────────────────────────────────────────────

export type PlanTier = "BASE" | "PRO";
export type BillingInterval = "MONTH" | "YEAR";
export type SubscriptionStatus =
  | "TRIALING"
  | "ACTIVE"
  | "PAST_DUE"
  | "CANCELED"
  | "UNPAID"
  | "INCOMPLETE"
  | "INCOMPLETE_EXPIRED"
  | "PAUSED";

export interface Subscription {
  id: string;
  organizationId: string;
  stripeSubscriptionId: string;
  stripeCustomerId: string;
  stripePriceId: string;
  planTier: PlanTier;
  interval: BillingInterval;
  status: SubscriptionStatus;
  currentPeriodEnd: string;
  trialEnd: string | null;
  cancelAtPeriodEnd: boolean;
  createdAt: string;
  updatedAt: string;
}

export type CheckoutLookupKey = "pilot";

export async function fetchBillingSubscription(
  token: string,
): Promise<Subscription | null> {
  const res = await fetch(`${API_URL}/v1/billing/subscription`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to fetch subscription");
  const data = await res.json();
  return data.subscription;
}

export async function createBillingCheckout(
  token: string,
  args: { lookupKey: CheckoutLookupKey; successUrl: string; cancelUrl: string },
): Promise<{ url: string }> {
  const res = await fetch(`${API_URL}/v1/billing/checkout`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(args),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(body || "Failed to start checkout");
  }
  return res.json();
}

export async function createBillingPortal(
  token: string,
  returnUrl: string,
): Promise<{ url: string }> {
  const res = await fetch(`${API_URL}/v1/billing/portal`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ returnUrl }),
  });
  if (!res.ok) throw new Error("Failed to open billing portal");
  return res.json();
}

/** Toggle menu item stock status (authenticated) */
export async function updateMenuItemStatus(
  itemId: string,
  status: "ACTIVE" | "OUT_OF_STOCK",
  token: string,
): Promise<void> {
  const res = await fetch(
    `${API_URL}/v1/restaurants/menu-items/${itemId}/status`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status }),
    },
  );
  if (!res.ok) throw new Error("Failed to update item status");
}

// ─── Shopper Account ───────────────────────────────────────────────────────

export interface ShopperProfile {
  id: string;
  email: string | null;
  firstName: string | null;
  lastName: string | null;
  imageUrl: string | null;
  loyalty: ShopperLoyalty[];
}

export interface ShopperLoyalty {
  customerId: string;
  organizationId: string;
  restaurants: Array<{ id: string; name: string; slug: string }>;
  loyaltyPoints: number;
  totalOrders: number;
  totalSpentInCents: number;
}

export interface ShopperOrder extends Order {
  restaurant: { id: string; name: string; slug: string };
}

export async function fetchShopperMe(token: string): Promise<ShopperProfile> {
  const res = await fetch(`${API_URL}/v1/shopper/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to fetch shopper profile");
  return res.json();
}

export async function fetchShopperOrders(
  token: string,
): Promise<ShopperOrder[]> {
  const res = await fetch(`${API_URL}/v1/shopper/orders`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to fetch shopper orders");
  return res.json();
}

export async function fetchShopperLoyalty(
  token: string,
): Promise<ShopperLoyalty[]> {
  const res = await fetch(`${API_URL}/v1/shopper/loyalty`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to fetch loyalty");
  return res.json();
}

// ─── Coupons / Promos ───────────────────────────────────────────────────────

export type DiscountType = "PERCENTAGE" | "FIXED_AMOUNT" | "BOGO";

export interface CouponItemRestrictions {
  menuItemIds?: string[];
  categoryIds?: string[];
}

export interface CouponFreeItem {
  menuItemId: string;
  quantity: number;
}

export interface CouponCustomerEligibility {
  requireMember?: boolean;
  firstOrderOnly?: boolean;
  minLifetimeOrders?: number;
  minLoyaltyPoints?: number;
}

export interface Coupon {
  id: string;
  organizationId: string;
  code: string;
  description: string | null;
  discountType: DiscountType;
  discountValue: number;
  minOrderInCents: number | null;
  maxUsages: number | null;
  usageCount: number;
  perCustomerLimit: number | null;
  itemRestrictions: CouponItemRestrictions | null;
  freeItem: CouponFreeItem | null;
  customerEligibility: CouponCustomerEligibility | null;
  startsAt: string | null;
  expiresAt: string | null;
  isActive: boolean;
  createdAt: string;
}

/**
 * The shape produced by both the magic composer (POST /v1/coupons/compose)
 * and the agent's CreateCouponDraft / UpdateCouponDraft tools. The dashboard
 * renders this as a confirm card — the operator clicks Activate (which calls
 * /confirm with just the draftId) to commit. Server-side risk flags surface
 * as chips and cannot be suppressed by the LLM.
 */
export interface CouponDraft {
  draftId: string;
  organizationId: string;
  updateOfCouponId?: string;
  code: string;
  description: string | null;
  discountType: DiscountType;
  discountValue: number;
  minOrderInCents: number | null;
  maxUsages: number | null;
  perCustomerLimit: number | null;
  itemRestrictions: CouponItemRestrictions | null;
  freeItem: CouponFreeItem | null;
  customerEligibility: CouponCustomerEligibility | null;
  startsAt: string | null;
  expiresAt: string | null;
  summary: string;
  riskFlags: string[];
}

export type ComposeCouponResult =
  | { ok: true; draft: CouponDraft }
  | { ok: false; error: string; suggestions: string[] };

/** GET /v1/brand — the org's brand profile and uploaded assets (logos). */
export interface Brand {
  brandProfile: { colors?: Array<{ name: string; hex: string }>; [k: string]: unknown } | null;
  assets: { logos?: Record<string, string>; logoUrl?: string; [k: string]: unknown } | null;
}

export async function fetchBrand(token: string): Promise<Brand> {
  const res = await fetch(`${API_URL}/v1/brand`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to fetch brand");
  return res.json();
}

export async function fetchCoupons(token: string): Promise<Coupon[]> {
  const res = await fetch(`${API_URL}/v1/coupons`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to fetch coupons");
  return res.json();
}

export async function toggleCoupon(id: string, token: string): Promise<Coupon> {
  const res = await fetch(`${API_URL}/v1/coupons/${id}/toggle`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to toggle coupon");
  return res.json();
}

export async function deleteCoupon(id: string, token: string): Promise<Coupon> {
  const res = await fetch(`${API_URL}/v1/coupons/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to delete coupon");
  return res.json();
}

/**
 * Snapshot an existing coupon into an editable draft (server sets
 * updateOfCouponId). Feed the returned draft to the composer as the current
 * draft; the operator then describes a change and confirms an in-place update.
 */
export async function seedCouponDraft(
  couponId: string,
  token: string,
): Promise<CouponDraft> {
  const res = await fetch(`${API_URL}/v1/coupons/${couponId}/draft`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const body = await res
      .text()
      .catch(() => "Failed to load coupon for editing");
    throw new Error(body || "Failed to load coupon for editing");
  }
  return res.json();
}

export async function confirmCouponDraft(
  draftId: string,
  token: string,
): Promise<Coupon> {
  const res = await fetch(`${API_URL}/v1/coupons/confirm`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ draftId }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "Failed to confirm coupon");
    throw new Error(body || "Failed to confirm coupon");
  }
  return res.json();
}

/**
 * Magic composer: single LLM call → finished draft. The dashboard's
 * PromoComposer surfaces the returned draft as a card; the operator clicks
 * Activate to call confirmCouponDraft with the draftId.
 *
 * On failure (ambiguous prompt, gibberish, unresolvable item), returns
 * { ok: false, error, suggestions } — the composer renders the error and
 * suggestions inline without throwing.
 */
export async function composeCoupon(
  prompt: string,
  token: string,
  priorDraftId?: string,
): Promise<ComposeCouponResult> {
  const res = await fetch(`${API_URL}/v1/coupons/compose`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ prompt, priorDraftId }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "Failed to compose coupon");
    throw new Error(body || "Failed to compose coupon");
  }
  return res.json();
}

// ─── Loyalty ────────────────────────────────────────────────────────────────

export type LoyaltyEarnMode = "PER_DOLLAR" | "PER_ORDER";

export interface LoyaltyProgram {
  id: string;
  organizationId: string;
  name: string;
  isActive: boolean;
  earnMode: LoyaltyEarnMode;
  earnRatePointsPerDollar: number;
  earnPointsPerOrder: number;
  updatedAt: string;
  createdAt: string;
}

export interface LoyaltyReward {
  id: string;
  programId: string;
  name: string;
  menuItemId: string | null;
  pointCost: number;
  isActive: boolean;
  sortOrder: number;
  updatedAt: string;
  createdAt: string;
}

export interface UpdateLoyaltyProgramInput {
  name?: string;
  isActive?: boolean;
  earnMode?: LoyaltyEarnMode;
  earnRatePointsPerDollar?: number;
  earnPointsPerOrder?: number;
}

export interface UpdateLoyaltyRewardInput {
  name?: string;
  pointCost?: number;
  isActive?: boolean;
  sortOrder?: number;
}

export async function fetchLoyaltyProgram(
  token: string,
): Promise<LoyaltyProgram> {
  const res = await fetch(`${API_URL}/v1/loyalty/program`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to fetch loyalty program");
  return res.json();
}

export async function updateLoyaltyProgram(
  input: UpdateLoyaltyProgramInput,
  token: string,
): Promise<LoyaltyProgram> {
  const res = await fetch(`${API_URL}/v1/loyalty/program`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const body = await res
      .text()
      .catch(() => "Failed to update loyalty program");
    throw new Error(body || "Failed to update loyalty program");
  }
  return res.json();
}

export async function fetchLoyaltyRewards(
  token: string,
): Promise<LoyaltyReward[]> {
  const res = await fetch(`${API_URL}/v1/loyalty/rewards`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to fetch loyalty rewards");
  return res.json();
}

export async function updateLoyaltyReward(
  rewardId: string,
  input: UpdateLoyaltyRewardInput,
  token: string,
): Promise<LoyaltyReward> {
  const res = await fetch(`${API_URL}/v1/loyalty/rewards/${rewardId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "Failed to update reward");
    throw new Error(body || "Failed to update reward");
  }
  return res.json();
}

export async function deleteLoyaltyReward(
  rewardId: string,
  token: string,
): Promise<void> {
  const res = await fetch(`${API_URL}/v1/loyalty/rewards/${rewardId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "Failed to delete reward");
    throw new Error(body || "Failed to delete reward");
  }
}

export interface LoyaltyDraftReward {
  name: string;
  menuItemId: string;
  pointCost: number;
}

export interface LoyaltyDraft {
  draftId: string;
  organizationId: string;
  name: string;
  isActive: boolean;
  earnMode: LoyaltyEarnMode;
  earnRatePointsPerDollar: number;
  earnPointsPerOrder: number;
  rewards: LoyaltyDraftReward[];
  riskFlags: string[];
  summary: string;
}

export type ComposeLoyaltyResult =
  | { ok: true; draft: LoyaltyDraft }
  | { ok: false; error: string; suggestions: string[] };

export async function composeLoyaltyProgram(
  prompt: string,
  token: string,
  priorDraftId?: string,
): Promise<ComposeLoyaltyResult> {
  const res = await fetch(`${API_URL}/v1/loyalty/compose`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ prompt, priorDraftId }),
  });
  if (!res.ok) {
    const body = await res
      .text()
      .catch(() => "Failed to compose loyalty program");
    throw new Error(body || "Failed to compose loyalty program");
  }
  return res.json();
}

export async function confirmLoyaltyDraft(
  draftId: string,
  token: string,
): Promise<LoyaltyProgram> {
  const res = await fetch(`${API_URL}/v1/loyalty/confirm`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ draftId }),
  });
  if (!res.ok) {
    const body = await res
      .text()
      .catch(() => "Failed to confirm loyalty draft");
    throw new Error(body || "Failed to confirm loyalty draft");
  }
  return res.json();
}

// ─── Helpers ────────────────────────────────────────────────────────────────

export function formatPrice(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

/** Generate a unique cart key for an item + its selected modifiers */
export function cartKey(
  menuItemId: string,
  modifiers: SelectedModifier[],
): string {
  const modKey = modifiers
    .map((m) => m.modifierId)
    .sort()
    .join(",");
  return `${menuItemId}:${modKey}`;
}

/** Calculate the total price of a cart item including modifiers */
export function cartItemTotal(item: CartItem): number {
  const modifierTotal = item.modifiers.reduce(
    (sum, m) => sum + m.priceInCents * m.quantity,
    0,
  );
  return (item.unitPriceInCents + modifierTotal) * item.qty;
}

// ─── Reservations ───────────────────────────────────────────────────────────

export type ReservationStatus =
  | "CONFIRMED"
  | "CANCELLED"
  | "NO_SHOW"
  | "SEATED";
export type ReservationSource = "STAFF" | "STOREFRONT";

export interface ReservationBucket {
  id: string;
  restaurantId: string;
  label: string;
  minPartySize: number;
  maxPartySize: number;
  capacityPerWindow: number;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface ReservationSettings {
  reservationWindowMinutes: number;
  defaultTurnTimeMinutes: number;
  acceptsReservations: boolean;
}

export interface Reservation {
  id: string;
  organizationId: string;
  restaurantId: string;
  customerId: string | null;
  partySize: number;
  reservedAt: string;
  durationMinutes: number;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  notes: string | null;
  status: ReservationStatus;
  source: ReservationSource;
  cancelledAt: string | null;
  cancellationReason: string | null;
  seatedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AvailabilitySlot {
  time: string;
  available: boolean;
}

export interface AvailabilityResult {
  slots: AvailabilitySlot[];
  partySizeUnsupported: boolean;
  closed: boolean;
}

// Operator endpoints (Clerk JWT)

export async function fetchReservations(
  restaurantId: string,
  token: string,
  opts: { from?: string; to?: string; status?: ReservationStatus } = {},
): Promise<Reservation[]> {
  const params = new URLSearchParams();
  if (opts.from) params.set("from", opts.from);
  if (opts.to) params.set("to", opts.to);
  if (opts.status) params.set("status", opts.status);
  const qs = params.toString() ? `?${params}` : "";
  const res = await fetch(
    `${API_URL}/v1/restaurants/${restaurantId}/reservations${qs}`,
    {
      headers: { Authorization: `Bearer ${token}` },
    },
  );
  if (!res.ok) throw new Error("Failed to fetch reservations");
  return res.json();
}

export interface CreateReservationInput {
  partySize: number;
  reservedAt: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  notes?: string;
  durationMinutes?: number;
}

export async function createReservation(
  restaurantId: string,
  token: string,
  dto: CreateReservationInput,
): Promise<Reservation> {
  const res = await fetch(
    `${API_URL}/v1/restaurants/${restaurantId}/reservations`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(dto),
    },
  );
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? "Failed to create reservation");
  }
  return res.json();
}

export async function updateReservation(
  id: string,
  token: string,
  dto: Partial<{
    status: ReservationStatus;
    notes: string;
    cancellationReason: string;
    reservedAt: string;
    partySize: number;
    durationMinutes: number;
  }>,
): Promise<Reservation> {
  const res = await fetch(`${API_URL}/v1/reservations/${id}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(dto),
  });
  if (!res.ok) throw new Error("Failed to update reservation");
  return res.json();
}

export async function cancelReservation(
  id: string,
  token: string,
  reason?: string,
): Promise<Reservation> {
  const res = await fetch(`${API_URL}/v1/reservations/${id}`, {
    method: "DELETE",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(reason ? { reason } : {}),
  });
  if (!res.ok) throw new Error("Failed to cancel reservation");
  return res.json();
}

// Reservation buckets + settings (operator-only)

export async function fetchReservationBuckets(
  restaurantId: string,
  token: string,
): Promise<ReservationBucket[]> {
  const res = await fetch(
    `${API_URL}/v1/restaurants/${restaurantId}/reservation-buckets`,
    {
      headers: { Authorization: `Bearer ${token}` },
    },
  );
  if (!res.ok) throw new Error("Failed to fetch reservation buckets");
  return res.json();
}

export interface BucketInput {
  label: string;
  minPartySize: number;
  maxPartySize: number;
  capacityPerWindow: number;
  sortOrder?: number;
}

export async function replaceReservationBuckets(
  restaurantId: string,
  token: string,
  buckets: BucketInput[],
): Promise<ReservationBucket[]> {
  const res = await fetch(
    `${API_URL}/v1/restaurants/${restaurantId}/reservation-buckets`,
    {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ buckets }),
    },
  );
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? "Failed to save buckets");
  }
  return res.json();
}

export async function updateReservationSettings(
  restaurantId: string,
  token: string,
  dto: Partial<{
    reservationWindowMinutes: number;
    defaultTurnTimeMinutes: number;
    acceptsReservations: boolean;
  }>,
): Promise<ReservationSettings> {
  const res = await fetch(
    `${API_URL}/v1/restaurants/${restaurantId}/reservation-settings`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(dto),
    },
  );
  if (!res.ok) throw new Error("Failed to update reservation settings");
  return res.json();
}

export interface ReservationSettingsProposal {
  reservationWindowMinutes: number;
  defaultTurnTimeMinutes: number;
  buckets: BucketInput[];
}

export type ComposeReservationResult =
  | { ok: true; proposal: ReservationSettingsProposal }
  | { ok: false; error: string; suggestions: string[] };

export async function composeReservationSettings(
  restaurantId: string,
  token: string,
  prompt: string,
): Promise<ComposeReservationResult> {
  const res = await fetch(
    `${API_URL}/v1/restaurants/${restaurantId}/reservation-settings/compose`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ prompt }),
    },
  );
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? "Failed to compose settings");
  }
  return res.json();
}

// Public storefront booking (slug-based, no auth)

export async function fetchAvailability(
  slug: string,
  date: string,
  partySize: number,
): Promise<AvailabilityResult> {
  const params = new URLSearchParams({ date, partySize: String(partySize) });
  const res = await fetch(
    `${API_URL}/v1/storefront/${slug}/availability?${params}`,
  );
  if (!res.ok) throw new Error("Failed to fetch availability");
  return res.json();
}

export async function bookReservation(
  slug: string,
  dto: CreateReservationInput,
): Promise<Reservation> {
  const res = await fetch(`${API_URL}/v1/storefront/${slug}/reservations`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(dto),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? "Failed to book reservation");
  }
  return res.json();
}

// ─── Newsletters ────────────────────────────────────────────────────────────

export interface NewsletterDraft {
  draftId: string;
  organizationId: string;
  subject: string;
  bodyText: string;
  bodyHtml: string;
  promptUsed: string;
}

export type ComposeNewsletterResult =
  | { ok: true; draft: NewsletterDraft }
  | { ok: false; error: string; suggestions: string[] };

export interface NewsletterListItem {
  id: string;
  subject: string;
  status: "SENDING" | "SENT" | "FAILED";
  recipientCount: number;
  sentCount: number;
  bouncedCount: number;
  sentAt: string | null;
  createdAt: string;
}

export async function composeNewsletter(
  prompt: string,
  token: string,
  priorDraftId?: string,
): Promise<ComposeNewsletterResult> {
  const res = await fetch(`${API_URL}/v1/newsletters/compose`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ prompt, priorDraftId }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "Failed to compose newsletter");
    throw new Error(body || "Failed to compose newsletter");
  }
  return res.json();
}

export async function sendNewsletter(
  draftId: string,
  token: string,
): Promise<{ newsletterId: string; recipientCount: number }> {
  const res = await fetch(`${API_URL}/v1/newsletters/send`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ draftId }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "Failed to send newsletter");
    throw new Error(body || "Failed to send newsletter");
  }
  return res.json();
}

export async function getNewsletterAudienceCount(
  token: string,
): Promise<{ count: number }> {
  const res = await fetch(`${API_URL}/v1/newsletters/audience-count`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to fetch audience count");
  return res.json();
}

export async function listNewsletters(
  token: string,
): Promise<NewsletterListItem[]> {
  const res = await fetch(`${API_URL}/v1/newsletters`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to list newsletters");
  return res.json();
}

// ─── Content engine (power cockpit) ─────────────────────────────────────────

export interface ContentCycleRow {
  id: string;
  organizationId: string;
  restaurantName: string;
  status: string;
  templateId: string;
  angle: string | null;
  caption: string | null;
  hashtags: string[];
  askMessage: string | null;
  textParams: Record<string, string> | null;
  finalVideoUrl: string | null;
  postedPlatform: string | null;
  postedUrl: string | null;
  viewsDay7: number | null;
  createdAt: string;
}

export interface ContentClipRow {
  id: string;
  url: string;
  tags: string[];
  durationSeconds: number | null;
  timesUsed: number;
}

export interface ContentCycleDetail extends ContentCycleRow {
  clips: ContentClipRow[];
  requests: Array<{
    id: string;
    slotId: string;
    description: string;
    targetSeconds: number;
    fulfilledByClipId: string | null;
  }>;
  decision: {
    candidates: Array<{ angle: string; score: number; reason: string }> | null;
    rejectionReason: string | null;
  } | null;
}

async function contentFetch<T>(
  path: string,
  token: string,
  init?: RequestInit,
): Promise<T> {
  const res = await fetch(`${API_URL}/v1/content/admin${path}`, {
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    ...init,
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(body || `Request failed (${res.status})`);
  }
  return res.json();
}

export const fetchContentCycles = (token: string, status?: string) =>
  contentFetch<ContentCycleRow[]>(
    `/cycles${status ? `?status=${status}` : ""}`,
    token,
  );
export const fetchContentCycleDetail = (token: string, id: string) =>
  contentFetch<ContentCycleDetail>(`/cycles/${id}/detail`, token);
export const approveContentCycle = (token: string, id: string) =>
  contentFetch<{ status: string; uploadUrl?: string; askMessage?: string }>(
    `/cycles/${id}/approve`,
    token,
    { method: "POST" },
  );
export const skipContentCycle = (token: string, id: string, reason: string) =>
  contentFetch(`/cycles/${id}/skip`, token, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
export const regenerateContentCycle = (token: string, id: string) =>
  contentFetch<{ ok: boolean; cycleId?: string; reason?: string }>(
    `/cycles/${id}/regenerate`,
    token,
    { method: "POST" },
  );
export const updateContentCycleText = (
  token: string,
  id: string,
  body: { caption?: string; textParams?: Record<string, string> },
) =>
  contentFetch(`/cycles/${id}/text`, token, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
export const rerenderContentCycle = (token: string, id: string) =>
  contentFetch(`/cycles/${id}/rerender`, token, { method: "POST" });
export const markContentCyclePosted = (
  token: string,
  id: string,
  body: { platform: string; url?: string },
) =>
  contentFetch(`/cycles/${id}/mark-posted`, token, {
    method: "POST",
    body: JSON.stringify(body),
  });
export const setContentCycleViews = (
  token: string,
  id: string,
  viewsDay7: number,
) =>
  contentFetch(`/cycles/${id}/views`, token, {
    method: "PATCH",
    body: JSON.stringify({ viewsDay7 }),
  });
export const updateContentClipTags = (
  token: string,
  clipId: string,
  tags: string[],
) =>
  contentFetch(`/clips/${clipId}/tags`, token, {
    method: "PATCH",
    body: JSON.stringify({ tags }),
  });
export const triggerContentTick = (token: string) =>
  contentFetch(`/tick`, token, { method: "POST" });
