import { useMemo, useState } from "react";
import type { Brand, Coupon, Restaurant, Storefront } from "#/lib/api";
import {
  resolveCardColor, resolveBrandLogo, storefrontHost, storefrontUrl,
  qrLink, defaultOfferLine, backgroundOptions, foregroundFor,
} from "#/lib/promo-card";
import type { PromoCardData } from "#/lib/promo-card";
import { promoCardCss, promoCardMarkup } from "#/lib/promo-card-html";
import { printPromoCards } from "#/lib/print-promo-cards";

interface Props {
  coupons: Coupon[];
  initialCouponId: string;
  brand: Brand | undefined;
  restaurant: Restaurant | undefined;
  storefront: Storefront | undefined;
  onClose: () => void;
}

// Street only — these cards are handed out locally, so city/province are
// redundant and a long footer just gets clipped. The website/QR carry the rest.
function addressLine(r: Restaurant | undefined): string | null {
  return r?.address?.trim() || null;
}

export function PromoCardPrintDialog({
  coupons, initialCouponId, brand, restaurant, storefront, onClose,
}: Props) {
  const [couponId, setCouponId] = useState(initialCouponId);
  const coupon = coupons.find((c) => c.id === couponId) ?? coupons[0];

  const primary = resolveCardColor(
    brand?.brandProfile?.colors,
    storefront?.theme?.primaryColor,
  );
  const bgOptions = useMemo(() => backgroundOptions(primary), [primary]);

  const [offerLine, setOfferLine] = useState(() => defaultOfferLine(coupon));
  const [background, setBackground] = useState(primary);
  const [showBorder, setShowBorder] = useState(true);

  // When the operator switches promo, reset the offer line to that promo's default.
  const [lastCoupon, setLastCoupon] = useState(couponId);
  if (couponId !== lastCoupon) {
    setLastCoupon(couponId);
    setOfferLine(defaultOfferLine(coupon));
  }

  const foreground = foregroundFor(background);
  const mode = foreground === "#1A1A1A" ? "light" : "dark";

  const data: PromoCardData = {
    code: coupon.code,
    offerLine,
    restaurantName: restaurant?.name ?? "",
    website: storefrontHost(storefront),
    phone: restaurant?.phone ?? null,
    address: addressLine(restaurant),
    logoUrl: resolveBrandLogo(brand?.assets, mode) ?? storefront?.header?.logoUrl ?? null,
    qrUrl: qrLink(storefrontUrl(storefront), coupon.code),
    background,
    foreground,
    showBorder,
  };

  const previewHtml = promoCardMarkup(data);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true">
      <style dangerouslySetInnerHTML={{ __html: promoCardCss() }} />
      <div className="flex w-full max-w-3xl flex-col gap-5 rounded-2xl bg-white p-6 shadow-xl sm:flex-row">
        {/* Controls */}
        <div className="w-full shrink-0 space-y-4 sm:w-64">
          <h2 className="font-serif text-lg font-bold text-[var(--color-primary)]">Print promo cards</h2>

          <label className="block">
            <span className="text-xs font-medium uppercase tracking-wide text-[var(--color-muted)]">Promo</span>
            <select
              value={couponId}
              onChange={(e) => setCouponId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm"
            >
              {coupons.map((c) => (
                <option key={c.id} value={c.id}>{c.code} — {defaultOfferLine(c)}</option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-xs font-medium uppercase tracking-wide text-[var(--color-muted)]">Offer line</span>
            <input
              aria-label="Offer line"
              value={offerLine}
              maxLength={60}
              onChange={(e) => setOfferLine(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm"
            />
          </label>

          <div>
            <span className="text-xs font-medium uppercase tracking-wide text-[var(--color-muted)]">Background</span>
            <div className="mt-1 flex gap-2">
              {bgOptions.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Background ${hex}`}
                  onClick={() => setBackground(hex)}
                  className={`h-8 w-8 rounded-lg border-2 ${background.toLowerCase() === hex.toLowerCase() ? "border-[var(--color-primary)]" : "border-transparent"}`}
                  style={{ background: hex }}
                />
              ))}
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={showBorder} onChange={(e) => setShowBorder(e.target.checked)} />
            Show border
          </label>
        </div>

        {/* Preview + actions */}
        <div className="flex flex-1 flex-col items-center justify-center gap-4">
          <div className="text-xs text-[var(--color-muted)]">Live preview — one card</div>
          <div data-testid="promo-card-preview" dangerouslySetInnerHTML={{ __html: previewHtml }} />
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => printPromoCards(data)}
              className="rounded-lg bg-[var(--color-primary)] px-5 py-2.5 text-sm font-medium text-white hover:bg-gray-800"
            >
              Print sheet · 10 cards
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-4 py-2.5 text-sm text-[var(--color-muted)] hover:text-[var(--color-primary)]"
            >
              Close
            </button>
          </div>
          <div className="text-center text-xs text-[var(--color-muted)]">
            Prints a US Letter sheet of 10 identical cards with cut guides.
          </div>
        </div>
      </div>
    </div>
  );
}
