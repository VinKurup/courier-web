import { describe, it, expect, vi } from "vitest";
import {
  resolveBrandLogo,
  resolvePrimaryColor,
  storefrontUrl,
  storefrontHost,
  qrLink,
  defaultOfferLine,
  codeFontPx,
  backgroundOptions,
  foregroundFor,
} from "./promo-card";
import type { Coupon } from "./api";

const coupon = (over: Partial<Coupon>): Coupon => ({
  id: "c1", organizationId: "o1", code: "TACO20", description: null,
  discountType: "PERCENTAGE", discountValue: 20, minOrderInCents: null,
  maxUsages: null, usageCount: 0, perCustomerLimit: null, itemRestrictions: null,
  freeItem: null, customerEligibility: null, startsAt: null, expiresAt: null,
  isActive: true, createdAt: "2026-01-01T00:00:00Z", ...over,
});

describe("resolvePrimaryColor", () => {
  it("prefers a color named primary", () => {
    expect(resolvePrimaryColor([
      { name: "Accent", hex: "#aaa" }, { name: "Primary Green", hex: "#0f3d2e" },
    ])).toBe("#0f3d2e");
  });
  it("falls back to brand, then first, then default", () => {
    expect(resolvePrimaryColor([{ name: "Brand", hex: "#123456" }])).toBe("#123456");
    expect(resolvePrimaryColor([{ name: "X", hex: "#222" }])).toBe("#222");
    expect(resolvePrimaryColor([])).toBe("#1A1A1A");
    expect(resolvePrimaryColor(null)).toBe("#1A1A1A");
  });
  it("rejects invalid hex", () => {
    expect(resolvePrimaryColor([{ name: "Primary", hex: "notahex" }])).toBe("#1A1A1A");
  });
});

describe("resolveBrandLogo", () => {
  it("prefers the variant matching the background mode", () => {
    const logos = { "default-dark": "d.png", "default-light": "l.png" };
    expect(resolveBrandLogo({ logos }, "dark")).toBe("d.png");
    expect(resolveBrandLogo({ logos }, "light")).toBe("l.png");
  });
  it("falls back to default, then any, then legacy logoUrl, then null", () => {
    expect(resolveBrandLogo({ logos: { default: "x.png" } }, "dark")).toBe("x.png");
    expect(resolveBrandLogo({ logos: { "square-dark": "only.png" } }, "light")).toBe("only.png");
    expect(resolveBrandLogo({ logoUrl: "legacy.png" }, "dark")).toBe("legacy.png");
    expect(resolveBrandLogo(null, "dark")).toBeNull();
  });
});

describe("storefront url/host", () => {
  it("uses custom domain when present", () => {
    expect(storefrontUrl({ subdomain: "joes", customDomain: "joestacos.ca" })).toBe("https://joestacos.ca");
    expect(storefrontHost({ subdomain: "joes", customDomain: "joestacos.ca" })).toBe("joestacos.ca");
  });
  it("falls back to subdomain", () => {
    expect(storefrontUrl({ subdomain: "joes" })).toBe("https://joes.runyourtable.com");
    expect(storefrontHost({ subdomain: "joes" })).toBe("joes.runyourtable.com");
  });
  it("uses VITE_STOREFRONT_BASE_DOMAIN, without stray whitespace", async () => {
    vi.stubEnv("VITE_STOREFRONT_BASE_DOMAIN", "example.test\n");
    vi.resetModules();
    const { storefrontUrl: url } = await import("./promo-card");
    expect(url({ subdomain: "joes" })).toBe("https://joes.example.test");
    vi.unstubAllEnvs();
  });
  it("returns null when neither is set", () => {
    expect(storefrontUrl(null)).toBeNull();
    expect(storefrontUrl({ subdomain: "" })).toBeNull();
  });
});

describe("qrLink", () => {
  it("appends the code, url-encoded", () => {
    expect(qrLink("https://joestacos.ca", "TACO 20")).toBe("https://joestacos.ca?code=TACO%2020");
  });
  it("returns null without a base url", () => {
    expect(qrLink(null, "TACO20")).toBeNull();
  });
});

describe("defaultOfferLine", () => {
  it("uses the coupon description when present", () => {
    expect(defaultOfferLine(coupon({ description: "  20% off first order " }))).toBe("20% off first order");
  });
  it("derives from percentage", () => {
    expect(defaultOfferLine(coupon({ discountType: "PERCENTAGE", discountValue: 20 }))).toBe("20% off");
  });
  it("derives from fixed amount", () => {
    expect(defaultOfferLine(coupon({ discountType: "FIXED_AMOUNT", discountValue: 500 }))).toBe("$5.00 off");
  });
  it("derives BOGO", () => {
    expect(defaultOfferLine(coupon({ discountType: "BOGO", discountValue: 100 }))).toBe("Buy one, get one free");
    expect(defaultOfferLine(coupon({ discountType: "BOGO", discountValue: 50 }))).toBe("Buy one, get one 50% off");
  });
});

describe("codeFontPx", () => {
  it("shrinks as the code gets longer", () => {
    expect(codeFontPx("TACO20")).toBe(26);
    expect(codeFontPx("SUMMERDEAL")).toBe(20);
    expect(codeFontPx("SUMMERWEEKEND26")).toBe(15);
    expect(codeFontPx("THISISAVERYLONGPROMOCODE")).toBe(12);
  });
});

describe("backgroundOptions", () => {
  it("leads with the brand color and includes dark + light, deduped", () => {
    expect(backgroundOptions("#0f3d2e")).toEqual(["#0f3d2e", "#1A1A1A", "#F5F0E6"]);
    expect(backgroundOptions("#1A1A1A")).toEqual(["#1A1A1A", "#F5F0E6"]);
  });
});

describe("foregroundFor", () => {
  it("is white on dark backgrounds, near-black on light", () => {
    expect(foregroundFor("#0f3d2e")).toBe("#FFFFFF");
    expect(foregroundFor("#1A1A1A")).toBe("#FFFFFF");
    expect(foregroundFor("#F5F0E6")).toBe("#1A1A1A");
  });
});
