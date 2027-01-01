import { formatPrice } from "#/lib/api";
import type { Coupon } from "#/lib/api";

export const DEFAULT_PRIMARY = "#1A1A1A";
const HEX_RE = /^#[0-9a-fA-F]{3,8}$/;
// trim: a line break pasted into the setting would end up inside QR codes.
const STOREFRONT_BASE_DOMAIN = (import.meta.env.VITE_STOREFRONT_BASE_DOMAIN || "runyourtable.com").trim();

export interface PromoCardData {
  code: string;
  offerLine: string;
  restaurantName: string;
  website: string | null;
  phone: string | null;
  address: string | null;
  logoUrl: string | null;
  qrUrl: string | null;
  background: string;
  foreground: string;
  showBorder: boolean;
}

export interface BrandColor { name: string; hex: string; }
export interface OrgAssets { logos?: Record<string, string>; logoUrl?: string; [k: string]: unknown; }

/** Color precedence: name~"primary" → name~"brand" → first → default. Mirrors courier-api brand-resolver. */
export function resolvePrimaryColor(colors: BrandColor[] | null | undefined): string {
  if (!Array.isArray(colors) || colors.length === 0) return DEFAULT_PRIMARY;
  const byName = (sub: string) => colors.find((c) => c.name.toLowerCase().includes(sub));
  const candidate = byName("primary") ?? byName("brand") ?? colors[0];
  return candidate && HEX_RE.test(candidate.hex) ? candidate.hex : DEFAULT_PRIMARY;
}

/**
 * Card background color. A named brand color wins; otherwise fall back to the
 * storefront theme's primary color (what restaurants actually set when building
 * their storefront); otherwise the default. brandProfile.colors is usually empty,
 * so the storefront theme is the realistic source for most restaurants.
 */
export function resolveCardColor(
  colors: BrandColor[] | null | undefined,
  themeColor?: string | null,
): string {
  const fromBrand = resolvePrimaryColor(colors);
  if (fromBrand !== DEFAULT_PRIMARY) return fromBrand;
  if (themeColor && HEX_RE.test(themeColor)) return themeColor;
  return DEFAULT_PRIMARY;
}

/**
 * Logo variant precedence for a given background mode. "mode" is the background the
 * logo is designed to sit on: a dark card wants the "dark" variant, a light card the
 * "light" variant. Precedence: default-<mode> → default → first → legacy logoUrl → null.
 */
export function resolveBrandLogo(
  assets: OrgAssets | null | undefined,
  mode: "dark" | "light",
): string | null {
  const logos = assets?.logos;
  if (logos && typeof logos === "object") {
    const preferred = [`default-${mode}`, "default"];
    for (const key of preferred) if (logos[key]) return logos[key];
    const first = Object.values(logos).find((v) => typeof v === "string" && v);
    if (first) return first as string;
  }
  return assets?.logoUrl ?? null;
}

interface StorefrontLike { subdomain?: string | null; customDomain?: string | null; }

export function storefrontHost(sf: StorefrontLike | null | undefined): string | null {
  if (!sf) return null;
  if (sf.customDomain) return sf.customDomain;
  if (sf.subdomain) return `${sf.subdomain}.${STOREFRONT_BASE_DOMAIN}`;
  return null;
}

export function storefrontUrl(sf: StorefrontLike | null | undefined): string | null {
  const host = storefrontHost(sf);
  return host ? `https://${host}` : null;
}

export function qrLink(baseUrl: string | null, code: string): string | null {
  if (!baseUrl) return null;
  return `${baseUrl}?code=${encodeURIComponent(code)}`;
}

export function defaultOfferLine(coupon: Coupon): string {
  const desc = coupon.description?.trim();
  if (desc) return desc;
  if (coupon.discountType === "PERCENTAGE") return `${coupon.discountValue}% off`;
  if (coupon.discountType === "FIXED_AMOUNT") return `${formatPrice(coupon.discountValue)} off`;
  // BOGO
  return coupon.discountValue === 100
    ? "Buy one, get one free"
    : `Buy one, get one ${coupon.discountValue}% off`;
}

/** Font size (px) for the code chip, bucketed by length so long codes stay on one line. */
export function codeFontPx(code: string): number {
  const n = code.length;
  if (n <= 8) return 26;
  if (n <= 12) return 20;
  if (n <= 16) return 15;
  return 12;
}

/** Background swatches: brand color first, then a near-black and a cream, deduped (case-insensitive). */
export function backgroundOptions(primary: string): string[] {
  const out: string[] = [];
  for (const hex of [primary, "#1A1A1A", "#F5F0E6"]) {
    if (!out.some((h) => h.toLowerCase() === hex.toLowerCase())) out.push(hex);
  }
  return out;
}

/** WCAG-ish relative luminance pick: white text on dark, near-black on light. Accepts #rgb or #rrggbb. */
export function foregroundFor(hex: string): string {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h.slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const L = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return L > 0.5 ? "#1A1A1A" : "#FFFFFF";
}
