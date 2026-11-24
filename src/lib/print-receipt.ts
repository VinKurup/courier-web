import { formatPrice, rewardItemId, type Order, type Restaurant } from '#/lib/api'

// The pilot printer (Epson TM-T88VII) and virtually every kitchen thermal
// printer use an 80mm roll. Nothing here is model-specific: we render an HTML
// receipt sized for the paper and let the OS print driver rasterize it, so any
// printer the restaurant installs as a normal system printer works. Flip this
// to 58 for the smaller roll printers and the layout still holds.
const PAPER_WIDTH_MM = 80

const ORDER_TYPE_LABEL: Record<Order['type'], string> = {
  PICKUP: 'PICKUP',
  DELIVERY: 'DELIVERY',
  DINE_IN: 'DINE-IN',
}

// Customer/operator-entered strings (names, notes, addresses) land in markup —
// escape them so a stray "<" or "&" can't break or inject into the document.
function esc(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  )
}

function formatWhen(iso: string, timezone: string): string {
  return new Date(iso).toLocaleString('en-CA', {
    timeZone: timezone,
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

function itemRows(order: Order): string {
  const rewardLineId = rewardItemId(order)
  return order.items
    .map((item) => {
      const tag = item.id === rewardLineId ? ' <span class="reward">★ REWARD</span>' : ''
      const main = `<tr><td class="qty">${item.quantity}×</td><td>${esc(item.name)}${tag}</td><td class="r">${formatPrice(
        item.totalInCents,
      )}</td></tr>`
      const mods = (item.modifiers ?? [])
        .map(
          (mod) =>
            `<tr><td></td><td class="note" colspan="2">+ ${
              mod.quantity > 1 ? `${mod.quantity}× ` : ''
            }${esc(mod.name)}</td></tr>`,
        )
        .join('')
      const note = item.notes
        ? `<tr><td></td><td class="note" colspan="2">${esc(item.notes)}</td></tr>`
        : ''
      return main + mods + note
    })
    .join('')
}

function totalRow(label: string, amount: string, opts?: { strong?: boolean }): string {
  const cls = opts?.strong ? ' class="big"' : ''
  return `<tr${cls}><td>${label}</td><td class="r">${amount}</td></tr>`
}

function totalsRows(order: Order): string {
  const rows = [totalRow('Subtotal', formatPrice(order.subtotalInCents))]
  if (order.taxInCents > 0) rows.push(totalRow('Tax', formatPrice(order.taxInCents)))
  if (order.deliveryFeeInCents > 0)
    rows.push(totalRow('Delivery', formatPrice(order.deliveryFeeInCents)))
  if (order.tipInCents > 0) rows.push(totalRow('Tip', formatPrice(order.tipInCents)))
  if (order.discountInCents > 0) {
    const code = order.couponUsages?.[0]?.coupon?.code
    rows.push(totalRow(code ? `Discount (${esc(code)})` : 'Discount', `–${formatPrice(order.discountInCents)}`))
  }
  // Loyalty redemption rides as a $0 line, so it doesn't move the dollar total —
  // this row tells the prep station why an item shows $0.
  if (order.loyaltyPointsSpent && order.loyaltyPointsSpent > 0) {
    rows.push(totalRow('Reward', `★ ${order.loyaltyPointsSpent} pts`))
  }
  rows.push(totalRow('TOTAL', formatPrice(order.totalInCents), { strong: true }))
  if (order.refundedInCents > 0)
    rows.push(totalRow('Refunded', `–${formatPrice(order.refundedInCents)}`))
  return rows.join('')
}

/** Build the standalone HTML document for one receipt. */
function receiptDocument(order: Order, restaurant: Restaurant): string {
  const addressLine2 = restaurant.address2 ? `, ${esc(restaurant.address2)}` : ''
  const cityLine = `${esc(restaurant.city)}, ${esc(restaurant.province)} ${esc(restaurant.postalCode)}`

  const deliveryBlock =
    order.type === 'DELIVERY' && order.deliveryAddress
      ? `<div class="hr"></div><div><strong>Deliver to:</strong><br>${esc(order.deliveryAddress)}${
          order.deliveryNotes ? `<br><span class="note">${esc(order.deliveryNotes)}</span>` : ''
        }</div>`
      : ''

  const pickupBlock = order.scheduledFor
    ? `<div class="hr"></div><div><strong>PICKUP AT ${esc(
        new Date(order.scheduledFor).toLocaleTimeString([], {
          timeZone: restaurant.timezone,
          hour: 'numeric',
          minute: '2-digit',
        }),
      )}</strong></div>`
    : ''

  const orderNote = order.notes
    ? `<div class="hr"></div><div><strong>Pickup instructions:</strong> ${esc(order.notes)}</div>`
    : ''

  const taxLine =
    restaurant.collectsTax && restaurant.taxNumber
      ? `<div>GST/HST: ${esc(restaurant.taxNumber)}</div>`
      : ''

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>Receipt #${order.orderNumber}</title>
<style>
  @page { size: ${PAPER_WIDTH_MM}mm auto; margin: 0; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: ${PAPER_WIDTH_MM}mm; }
  body {
    /* Sans-serif only: thermal heads (203dpi) smear serifs and thin strokes,
       so a clean heavy sans rasterizes far more legibly than Courier. Columns
       are laid out with tables, so we don't need a monospace font — tabular-nums
       keeps the price digits aligned. */
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Helvetica Neue", Arial, sans-serif;
    font-size: 12px; line-height: 1.4; font-weight: 500; color: #000;
    font-variant-numeric: tabular-nums;
    /* 80mm paper only has a ~72mm printable strip — the head can't reach the
       edges. 6mm side padding keeps content (~68mm) inside it so prices and
       leading letters don't clip off both edges. */
    padding: 4mm 6mm;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  .center { text-align: center; }
  .name { font-size: 16px; font-weight: 700; letter-spacing: .02em; }
  .small { font-size: 11px; }
  .hr { border-top: 1px dashed #000; margin: 6px 0; }
  table { width: 100%; border-collapse: collapse; }
  td { vertical-align: top; padding: 1px 0; }
  td.r { text-align: right; white-space: nowrap; padding-left: 6px; font-variant-numeric: tabular-nums; }
  td.qty { white-space: nowrap; padding-right: 6px; }
  td.note { font-style: italic; padding-bottom: 2px; }
  .reward { font-weight: 700; white-space: nowrap; }
  tr.big td { font-size: 14px; font-weight: 700; padding-top: 3px; }
  .foot { margin-top: 10px; text-align: center; }
  .cut { height: 14mm; }
</style>
</head>
<body>
  <div class="center">
    <div class="name">${esc(restaurant.name)}</div>
    <div class="small">${esc(restaurant.address)}${addressLine2}</div>
    <div class="small">${cityLine}</div>
    ${restaurant.phone ? `<div class="small">${esc(restaurant.phone)}</div>` : ''}
  </div>

  <div class="hr"></div>

  <div class="center name">${ORDER_TYPE_LABEL[order.type]} · #${order.orderNumber}</div>
  <div class="center small">${formatWhen(order.createdAt, restaurant.timezone)}</div>

  <div class="hr"></div>

  <div>${esc(order.customerName)}</div>
  ${order.customerPhone ? `<div class="small">${esc(order.customerPhone)}</div>` : ''}
  ${deliveryBlock}
  ${pickupBlock}

  <div class="hr"></div>

  <table>${itemRows(order)}</table>

  <div class="hr"></div>

  <table>${totalsRows(order)}</table>
  ${taxLine}
  ${orderNote}

  <div class="foot small">Thank you!</div>
  <div class="cut"></div>
</body>
</html>`
}

// One hidden iframe, reused across prints. Rendering into an iframe (rather than
// the page) keeps the receipt's print CSS completely isolated from the Tailwind
// app — no "@media print, hide everything else" fragility — and means the live
// dashboard never flickers or reflows when a receipt prints.
let printFrame: HTMLIFrameElement | null = null

function ensureFrame(): HTMLIFrameElement {
  if (printFrame) return printFrame
  const frame = document.createElement('iframe')
  frame.setAttribute('aria-hidden', 'true')
  frame.title = 'Receipt print surface'
  frame.style.cssText =
    'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;'
  document.body.appendChild(frame)
  printFrame = frame
  return frame
}

/**
 * Render an order as an 80mm receipt and open the browser print dialog (or
 * print silently if the restaurant has configured kiosk/silent printing on
 * their machine). Safe to call repeatedly — reprints reuse the same iframe.
 */
export function printReceipt(order: Order, restaurant: Restaurant): void {
  const frame = ensureFrame()
  const win = frame.contentWindow
  const doc = win?.document
  if (!win || !doc) return

  doc.open()
  doc.write(receiptDocument(order, restaurant))
  doc.close()

  // Give the iframe a tick to lay out before printing. onload covers the
  // normal path; the readyState fallback covers browsers that fire load before
  // the listener attaches after a synchronous document.write.
  const fire = () => {
    win.focus()
    win.print()
  }
  if (doc.readyState === 'complete') {
    setTimeout(fire, 60)
  } else {
    win.onload = () => setTimeout(fire, 60)
  }
}
