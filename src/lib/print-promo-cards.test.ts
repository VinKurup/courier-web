import { describe, it, expect } from "vitest";
import { promoSheetDocument, CARDS_PER_SHEET } from "./print-promo-cards";
import type { PromoCardData } from "./promo-card";

const data: PromoCardData = {
  code: "TACO20", offerLine: "20% off", restaurantName: "Joe's Tacos",
  website: "joestacos.ca", phone: "(780) 555-0199", address: "123 Main St, Edmonton, AB",
  logoUrl: null, qrUrl: "https://joestacos.ca?code=TACO20",
  background: "#0f3d2e", foreground: "#FFFFFF", showBorder: true,
};

describe("promoSheetDocument", () => {
  it("renders exactly CARDS_PER_SHEET cards", () => {
    const doc = promoSheetDocument(data);
    // Count the cell wrappers — always present, independent of card modifiers.
    const count = (doc.match(/class="ryt-cell"/g) || []).length;
    expect(CARDS_PER_SHEET).toBe(10);
    expect(count).toBe(10);
  });
  it("sets US Letter page size and a 2-column grid", () => {
    const doc = promoSheetDocument(data);
    expect(doc).toContain("size: letter");
    expect(doc).toContain("repeat(2, 3.5in)");
  });
  it("embeds the shared card css", () => {
    expect(promoSheetDocument(data)).toContain("width:3.5in");
  });
  it("escapes the code in the document title", () => {
    const doc = promoSheetDocument({ ...data, code: "</title><script>x</script>" });
    expect(doc).not.toContain("</title><script>");
    expect(doc).toContain("&lt;/title&gt;&lt;script&gt;");
  });
});
