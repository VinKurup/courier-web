import { esc, promoCardCss, promoCardMarkup } from "#/lib/promo-card-html";
import type { PromoCardData } from "#/lib/promo-card";

export const CARDS_PER_SHEET = 10; // 2 columns × 5 rows on US Letter

/** Build the standalone print document: 10 identical cards on a Letter sheet with cut guides. */
export function promoSheetDocument(data: PromoCardData): string {
  const card = promoCardMarkup(data);
  const cells = Array.from(
    { length: CARDS_PER_SHEET },
    () => `<div class="ryt-cell">${card}</div>`,
  ).join("");
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>Promo cards — ${esc(data.code)}</title>
<style>
  /* 0.75in side margins → 7in of cards; 0.5in top/bottom → 10in of cards. */
  @page { size: letter; margin: 0.5in 0.75in; }
  * { margin:0; padding:0; box-sizing:border-box; }
  body { -webkit-print-color-adjust:exact; print-color-adjust:exact; }
  .ryt-sheet { display:grid; grid-template-columns: repeat(2, 3.5in);
    grid-auto-rows: 2in; justify-content:center; gap:0; }
  /* Thin cut guide around each card cell. */
  .ryt-cell { outline:1px dashed #bbb; }
  ${promoCardCss()}
</style>
</head>
<body>
  <div class="ryt-sheet">
    ${cells}
  </div>
</body>
</html>`;
}

// One hidden iframe, reused across prints — same isolation rationale as print-receipt.ts.
let printFrame: HTMLIFrameElement | null = null;
function ensureFrame(): HTMLIFrameElement {
  if (printFrame) return printFrame;
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.title = "Promo card print surface";
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;";
  document.body.appendChild(frame);
  printFrame = frame;
  return frame;
}

/** Render a sheet of promo cards and open the browser print dialog. */
export function printPromoCards(data: PromoCardData): void {
  const frame = ensureFrame();
  const win = frame.contentWindow;
  const doc = win?.document;
  if (!win || !doc) return;
  doc.open();
  doc.write(promoSheetDocument(data));
  doc.close();
  const fire = () => { win.focus(); win.print(); };
  if (doc.readyState === "complete") setTimeout(fire, 60);
  else win.onload = () => setTimeout(fire, 60);
}
