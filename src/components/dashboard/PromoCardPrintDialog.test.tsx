import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { PromoCardPrintDialog } from "./PromoCardPrintDialog";
import type { Coupon, Brand, Restaurant, Storefront } from "#/lib/api";
import * as printer from "#/lib/print-promo-cards";

const coupon: Coupon = {
  id: "c1", organizationId: "o1", code: "TACO20", description: "20% off first order",
  discountType: "PERCENTAGE", discountValue: 20, minOrderInCents: null, maxUsages: null,
  usageCount: 0, perCustomerLimit: null, itemRestrictions: null, freeItem: null,
  customerEligibility: null, startsAt: null, expiresAt: null, isActive: true,
  createdAt: "2026-01-01T00:00:00Z",
};
const brand: Brand = { brandProfile: { colors: [{ name: "Primary", hex: "#0f3d2e" }] }, assets: { logos: {} } };
const restaurant = {
  name: "Joe's Tacos", phone: "(780) 555-0199", address: "123 Main St",
  city: "Edmonton", province: "AB",
} as unknown as Restaurant;
const storefront = { subdomain: "joes" } as unknown as Storefront;

const props = {
  coupons: [coupon], initialCouponId: "c1", brand, restaurant, storefront,
  onClose: vi.fn(),
};

beforeEach(() => vi.restoreAllMocks());

describe("PromoCardPrintDialog", () => {
  it("renders a live preview containing the code and offer", () => {
    render(<PromoCardPrintDialog {...props} />);
    expect(screen.getByTestId("promo-card-preview").innerHTML).toContain("TACO20");
    expect(screen.getByTestId("promo-card-preview").innerHTML).toContain("20% off first order");
  });

  it("updates the preview when the offer line is edited", () => {
    render(<PromoCardPrintDialog {...props} />);
    fireEvent.change(screen.getByLabelText("Offer line"), { target: { value: "Half off tacos!" } });
    expect(screen.getByTestId("promo-card-preview").innerHTML).toContain("Half off tacos!");
  });

  it("prints a sheet when Print is clicked", () => {
    const spy = vi.spyOn(printer, "printPromoCards").mockImplementation(() => {});
    render(<PromoCardPrintDialog {...props} />);
    fireEvent.click(screen.getByRole("button", { name: /print sheet/i }));
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0].code).toBe("TACO20");
  });
});
