import qrcode from "qrcode-generator";
import { codeFontPx } from "#/lib/promo-card";
import type { PromoCardData } from "#/lib/promo-card";

/** Escape user/operator strings before they land in markup. */
export function esc(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
}

/** SVG QR for a URL. Synchronous; cellSize keeps it crisp at ~0.7in. */
function qrSvg(url: string): string {
  const qr = qrcode(0, "M");
  qr.addData(url);
  qr.make();
  return qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
}

/**
 * All card CSS. Card is fixed at business-card size; children sized in px so the
 * React preview (1in≈96px) and the printed inches match. Class-scoped under
 * `.ryt-pc` so it never collides with the Tailwind app.
 */
export function promoCardCss(): string {
  return `
.ryt-pc { width:3.5in; height:2in; box-sizing:border-box; display:flex; overflow:hidden;
  border-radius:10px; font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif;
  -webkit-print-color-adjust:exact; print-color-adjust:exact; }
.ryt-pc .ryt-pc-body { flex:1; min-width:0; padding:16px 18px; display:flex; flex-direction:column;
  justify-content:space-between; }
.ryt-pc.ryt-pc--noqr .ryt-pc-body { text-align:center; align-items:center; }
.ryt-pc .ryt-pc-logo { font-weight:700; font-size:13px; letter-spacing:.3px;
  overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:100%; }
.ryt-pc .ryt-pc-logo img { max-height:22px; max-width:100%; object-fit:contain; display:block; }
.ryt-pc .ryt-pc-center { }
.ryt-pc.ryt-pc--noqr .ryt-pc-center { width:100%; }
.ryt-pc .ryt-pc-code { font-weight:800; letter-spacing:1.5px; border-radius:6px; padding:6px 14px;
  display:inline-block; max-width:100%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.ryt-pc .ryt-pc-offer { font-size:12px; margin-top:6px; opacity:.92; line-height:1.3;
  display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; }
.ryt-pc .ryt-pc-foot { font-size:9px; opacity:.82; line-height:1.45; }
.ryt-pc .ryt-pc-foot-row { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:100%; }
.ryt-pc .ryt-pc-rail { width:1in; flex:0 0 1in; display:flex; flex-direction:column; align-items:center;
  justify-content:center; gap:5px; }
.ryt-pc .ryt-pc-rail svg { width:0.68in; height:0.68in; background:#fff; padding:3px; border-radius:4px; }
.ryt-pc .ryt-pc-rail .ryt-pc-scan { font-size:7px; letter-spacing:.5px; text-align:center; opacity:.85; }
`.trim();
}

/** One card's inner HTML for the given data. No <style> — pair with promoCardCss(). */
export function promoCardMarkup(data: PromoCardData): string {
  const fg = esc(data.foreground);
  const bg = esc(data.background);
  const railTint = "rgba(255,255,255,0.10)";

  const clip = "overflow:hidden;text-overflow:ellipsis;white-space:nowrap";

  const logo = data.logoUrl
    ? `<span class="ryt-pc-logo"><img src="${esc(data.logoUrl)}" alt="${esc(data.restaurantName)}"></span>`
    : `<span class="ryt-pc-logo" style="${clip}">${esc(data.restaurantName)}</span>`;

  // Two deliberate footer rows so nothing breaks mid-word (e.g. a phone number
  // splitting across lines): the website gets its own line (subdomains are long),
  // and phone · address share the second line, with the address tail clipping if
  // it doesn't fit. Each row is single-line with an ellipsis.
  const footRows: string[] = [];
  if (data.website) footRows.push(esc(data.website));
  const line2 = [data.phone, data.address]
    .filter((x): x is string => !!x)
    .map((x) => esc(x))
    .join(" · ");
  if (line2) footRows.push(line2);
  const footHtml = footRows
    .map((row) => `<div class="ryt-pc-foot-row" style="${clip}">${row}</div>`)
    .join("");

  const codeStyle = `background:${fg};color:${bg};font-size:${codeFontPx(data.code)}px`;

  const center = `
    <div class="ryt-pc-center">
      <div class="ryt-pc-code" style="${codeStyle};${clip}">${esc(data.code)}</div>
      <div class="ryt-pc-offer" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(data.offerLine)}</div>
    </div>`;

  const rail = data.qrUrl
    ? `<div class="ryt-pc-rail" style="background:${railTint};border-left:1px solid ${fg}33">
         ${qrSvg(data.qrUrl)}
         <div class="ryt-pc-scan">SCAN<br>TO<br>ORDER</div>
       </div>`
    : "";

  const classes = ["ryt-pc", data.qrUrl ? "" : "ryt-pc--noqr"]
    .filter(Boolean)
    .join(" ");

  // Inset frame, not an outer border: an outer white border on a dark card is
  // invisible against white paper or the white dialog (reads as "no border").
  // An inset frame sits on the card itself, so it shows on any surface — a 2px
  // foreground line set 5px in from the edge.
  const frame = data.showBorder
    ? `box-shadow:inset 0 0 0 5px ${bg},inset 0 0 0 7px ${fg}`
    : "";

  return `<div class="${classes}" style="background:${bg};color:${fg};${frame}">
    <div class="ryt-pc-body">
      ${logo}
      ${center}
      <div class="ryt-pc-foot">${footHtml}</div>
    </div>
    ${rail}
  </div>`;
}
