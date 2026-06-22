import { describe, it, expect } from "vitest";
import { promoCardMarkup, promoCardCss } from "./promo-card-html";
import type { PromoCardData } from "./promo-card";

const base: PromoCardData = {
  code: "TACO20",
  offerLine: "20% off your first order",
  restaurantName: "Joe's Tacos",
  website: "joestacos.ca",
  phone: "(780) 555-0199",
  address: "123 Main St, Edmonton, AB",
  logoUrl: null,
  qrUrl: "https://joestacos.ca?code=TACO20",
  background: "#0f3d2e",
  foreground: "#FFFFFF",
  showBorder: true,
};

describe("promoCardCss", () => {
  it("sets fixed business-card dimensions and exact color printing", () => {
    const css = promoCardCss();
    expect(css).toContain("width:3.5in");
    expect(css).toContain("height:2in");
    expect(css).toContain("print-color-adjust:exact");
  });
});

describe("promoCardMarkup", () => {
  it("includes the code, offer line, and footer fields", () => {
    const html = promoCardMarkup(base);
    expect(html).toContain("TACO20");
    expect(html).toContain("20% off your first order");
    expect(html).toContain("joestacos.ca");
    expect(html).toContain("(780) 555-0199");
    expect(html).toContain("123 Main St, Edmonton, AB");
  });
  it("renders the QR rail when qrUrl is present", () => {
    expect(promoCardMarkup(base)).toContain("<svg");
    expect(promoCardMarkup(base)).toContain("SCAN");
  });
  it("omits the QR rail and centers when qrUrl is null", () => {
    const html = promoCardMarkup({ ...base, qrUrl: null });
    expect(html).not.toContain("<svg");
    expect(html).toContain("ryt-pc--noqr");
  });
  it("renders the logo image when logoUrl is present, else the name as text", () => {
    expect(promoCardMarkup({ ...base, logoUrl: "logo.png" })).toContain('src="logo.png"');
    expect(promoCardMarkup(base)).toContain("Joe&#39;s Tacos"); // escaped name, no <img>
    expect(promoCardMarkup(base)).not.toContain("<img");
  });
  it("clips long single-line fields with ellipsis", () => {
    const html = promoCardMarkup({ ...base, restaurantName: "A".repeat(80) });
    expect(html).toContain("text-overflow:ellipsis");
  });
  it("clamps the offer line to two lines", () => {
    expect(promoCardMarkup(base)).toContain("-webkit-line-clamp:2");
  });
  it("shrinks the code font for long codes", () => {
    expect(promoCardMarkup({ ...base, code: "THISISAVERYLONGPROMOCODE" })).toContain("font-size:12px");
    expect(promoCardMarkup(base)).toContain("font-size:26px");
  });
  it("applies the background and foreground colors", () => {
    const html = promoCardMarkup(base);
    expect(html).toContain("#0f3d2e");
    expect(html).toContain("#FFFFFF");
  });
  it("escapes HTML in user-controlled fields", () => {
    const html = promoCardMarkup({ ...base, offerLine: "<script>x</script>" });
    expect(html).not.toContain("<script>x");
    expect(html).toContain("&lt;script&gt;");
  });
  it("draws an inset frame when showBorder is true, none when false", () => {
    expect(promoCardMarkup(base)).toContain("box-shadow:inset");
    expect(promoCardMarkup({ ...base, showBorder: false })).not.toContain("box-shadow");
  });
});
