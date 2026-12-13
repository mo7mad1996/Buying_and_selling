import { WALK_IN_ID, type PurchaseInvoice, type Sale } from './useDb'

export type PaperWidth = '80' | '58' | 'a4'
export type PrintKind = 'sale' | 'purchase'
export const PAPERS: PaperWidth[] = ['80', '58', 'a4']

const AUTO_KEY = 'te:receipt-auto'
/** Each kind of document remembers its own paper: receipts default to 80 mm, purchases to A4. */
const PAPER_KEYS: Record<PrintKind, string> = { sale: 'te:receipt-width', purchase: 'te:purchase-paper' }
const PAPER_DEFAULT: Record<PrintKind, PaperWidth> = { sale: '80', purchase: 'a4' }
const readPaper = (kind: PrintKind): PaperWidth => {
  const v = localStorage.getItem(PAPER_KEYS[kind])
  return PAPERS.includes(v as PaperWidth) ? (v as PaperWidth) : PAPER_DEFAULT[kind]
}

type Pair = [label: string, value: string, strong?: boolean]
interface PrintDoc {
  title: string
  number: number | string
  meta: Pair[]
  lines: { name: string; qty: number; price: number }[]
  totals: Pair[]
  payment: Pair[]
  notes?: string
  footer?: string
}

/**
 * Receipt and invoice printing on 80 mm, 58 mm or A4 paper. Browsers cannot see which
 * printers are attached, so paper size and "print automatically" are per-device settings.
 * For silent printing (no dialog), run Chrome/Edge with --kiosk-printing (start.bat does this),
 * or use the desktop app (npm run desktop).
 */
export function useReceipt() {
  const { t, locale } = useI18n()
  const { money, dateTime, date } = useFormat()
  const { pharmacy } = usePharmacy()
  const { products, customers, users, suppliers } = useDb()

  const autoPrint = useState<boolean>('receipt:auto', () => localStorage.getItem(AUTO_KEY) === '1')
  const papers = useState<Record<PrintKind, PaperWidth>>('receipt:papers', () => ({ sale: readPaper('sale'), purchase: readPaper('purchase') }))
  const paperWidth = computed(() => papers.value.sale)

  function setAutoPrint(v: boolean) {
    autoPrint.value = v
    localStorage.setItem(AUTO_KEY, v ? '1' : '0')
  }
  function setPaper(kind: PrintKind, v: PaperWidth) {
    papers.value = { ...papers.value, [kind]: v }
    localStorage.setItem(PAPER_KEYS[kind], v)
  }
  const setPaperWidth = (v: PaperWidth) => setPaper('sale', v)

  const esc = (v: unknown = '') =>
    String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

  /* logo embedded as a data URL, fetched ahead so receipts never print without it */
  const logo = ref('')
  watch(() => pharmacy.value?.logo, (url) => { if (url) printLogo(url) }, { immediate: true })

  function header() {
    const p = pharmacy.value
    return {
      logo: logo.value ? `<img class="logo" src="${esc(logo.value)}" alt="">` : '',
      name: esc(p?.name ?? ''),
      info: [
        p?.address ? `<div>${esc(p.address)}</div>` : '',
        p?.phone ? `<div dir="ltr">${esc(p.phone)}</div>` : '',
        p?.cr ? `<div>${esc(t('settings.fields.cr'))}: ${esc(p.cr)}</div>` : '',
      ].join(''),
    }
  }

  /* -------------------------------------------------- thermal roll */
  function thermalHtml(doc: PrintDoc, width: '80' | '58') {
    const h = header()
    const row = ([label, value, strong]: Pair) =>
      `<div class="row${strong ? ' strong' : ''}"><span>${esc(label)}</span><span>${esc(value)}</span></div>`
    const lines = doc.lines
      .map(
        (l) => `<div class="item"><div class="name">${esc(l.name)}</div>
          <div class="row"><span>${l.qty} × ${esc(money(l.price))}</span><span>${esc(money(l.qty * l.price))}</span></div></div>`,
      )
      .join('')

    return `
<style>
  @page { size: ${width}mm auto; margin: 0 }
  body { width: ${width}mm; padding: 4mm 3mm 6mm; font: ${width === '58' ? 11 : 12}px/1.45 Tahoma, Arial, sans-serif }
  .center { text-align: center }
  .logo { display: block; margin: 0 auto 2mm; max-width: 22mm; max-height: 18mm; object-fit: contain; filter: grayscale(1) contrast(1.15) }
  h1 { margin: 0; font-size: 1.35em }
  h2 { margin: 1mm 0 0; font-size: 1em; font-weight: normal }
  .info { font-size: .9em }
  hr { border: 0; border-top: 1px dashed #000; margin: 2.5mm 0 }
  .row { display: flex; justify-content: space-between; gap: 2mm }
  .row span:last-child { white-space: nowrap; font-variant-numeric: tabular-nums }
  .item { margin-bottom: 1.5mm }
  .name { font-weight: bold }
  .strong { font-weight: bold; font-size: 1.3em; margin-top: 1mm }
</style>
<div class="center">${h.logo}<h1>${h.name}</h1><div class="info">${h.info}</div><h2>${esc(doc.title)}</h2></div>
<hr>
${row([t('sales.invoice'), `#${doc.number}`])}
${doc.meta.map(row).join('')}
<hr>${lines}<hr>
${doc.totals.map(row).join('')}
${doc.payment.length ? `<hr>${doc.payment.map(row).join('')}` : ''}
${doc.notes ? `<hr><div>${esc(doc.notes)}</div>` : ''}
${doc.footer ? `<hr><div class="center">${esc(doc.footer)}</div>` : ''}`
  }

  /* -------------------------------------------------- A4 sheet */
  function a4Html(doc: PrintDoc) {
    const h = header()
    const pair = ([label, value, strong]: Pair) =>
      `<div class="pair${strong ? ' strong' : ''}"><span>${esc(label)}</span><span>${esc(value)}</span></div>`
    const rows = doc.lines
      .map(
        (l, i) => `<tr><td class="n">${i + 1}</td><td>${esc(l.name)}</td><td class="num">${l.qty}</td>
          <td class="num">${esc(money(l.price))}</td><td class="num">${esc(money(l.qty * l.price))}</td></tr>`,
      )
      .join('')

    return `
<style>
  @page { size: A4; margin: 14mm 14mm 16mm }
  body { font: 12.5px/1.55 Tahoma, Arial, sans-serif }
  header { display: flex; justify-content: space-between; align-items: flex-start; gap: 10mm; padding-bottom: 6mm; border-bottom: 2px solid #111 }
  .brand { display: flex; align-items: center; gap: 4mm }
  .logo { width: 20mm; height: 20mm; object-fit: contain }
  h1 { margin: 0 0 1mm; font-size: 20px }
  .info { color: #444; font-size: 11.5px }
  .doc { text-align: end }
  .doc h2 { margin: 0; font-size: 22px; letter-spacing: -.3px }
  .doc .no { margin-top: 1mm; font: 600 15px/1.3 monospace; color: #333 }
  .meta { display: grid; grid-template-columns: repeat(2, 1fr); gap: 1.5mm 10mm; margin: 6mm 0 }
  .pair { display: flex; justify-content: space-between; gap: 4mm; padding: 1.2mm 0; border-bottom: 1px solid #e4e4e4 }
  .pair span:first-child { color: #555 }
  .pair span:last-child { font-variant-numeric: tabular-nums; text-align: end }
  table { width: 100%; border-collapse: collapse }
  thead th { background: #f1f1f1; font-weight: 600; text-align: start; padding: 2.4mm 3mm; border-bottom: 1px solid #bbb }
  tbody td { padding: 2.2mm 3mm; border-bottom: 1px solid #e4e4e4; vertical-align: top }
  tbody tr { break-inside: avoid }
  .n { width: 8mm; color: #777 }
  th.num, .num { text-align: end; white-space: nowrap; font-variant-numeric: tabular-nums }
  .bottom { display: flex; justify-content: space-between; align-items: flex-start; gap: 10mm; margin-top: 6mm; break-inside: avoid }
  .notes { flex: 1; color: #444 }
  .notes b { display: block; color: #111; margin-bottom: 1mm }
  .sums { width: 80mm }
  .sums .strong { font-size: 16px; font-weight: 700; border-bottom: 2px solid #111 }
  .sums .strong span:first-child { color: #111 }
  footer { margin-top: 12mm; text-align: center; color: #666; font-size: 11.5px }
</style>
<header>
  <div class="brand">${h.logo}<div><h1>${h.name}</h1><div class="info">${h.info}</div></div></div>
  <div class="doc"><h2>${esc(doc.title)}</h2><div class="no">#${esc(doc.number)}</div></div>
</header>
<section class="meta">${doc.meta.map(pair).join('')}</section>
<table>
  <thead><tr><th class="n">#</th><th>${esc(t('common.product'))}</th><th class="num">${esc(t('common.qty'))}</th>
    <th class="num">${esc(t('common.price'))}</th><th class="num">${esc(t('common.total'))}</th></tr></thead>
  <tbody>${rows}</tbody>
</table>
<div class="bottom">
  <div class="notes">${doc.notes ? `<b>${esc(t('common.notes'))}</b>${esc(doc.notes)}` : ''}</div>
  <div class="sums">${[...doc.totals, ...doc.payment].map(pair).join('')}</div>
</div>
${doc.footer ? `<footer>${esc(doc.footer)}</footer>` : ''}`
  }

  function render(doc: PrintDoc, paper: PaperWidth) {
    const dir = locale.value === 'ar' ? 'rtl' : 'ltr'
    return `<!doctype html><html dir="${dir}" lang="${locale.value}"><head><meta charset="utf-8"><title>${esc(doc.title)} #${esc(doc.number)}</title>
<style>* { box-sizing: border-box } body { margin: 0; color: #000 }</style></head><body>
${paper === 'a4' ? a4Html(doc) : thermalHtml(doc, paper)}
</body></html>`
  }

  /** Prints through a hidden frame so the page never changes. onDone runs after the dialog closes. */
  async function printDoc(doc: PrintDoc, paper: PaperWidth, onDone?: () => void) {
    logo.value = await printLogo(pharmacy.value?.logo)
    // Desktop app (electron/): it prints the document itself, straight to the default printer when
    // automatic printing is on, the same as the --kiosk-printing browser.
    const desktop = (window as { trueemitDesktop?: { print: (html: string, silent: boolean) => Promise<unknown> } }).trueemitDesktop
    if (desktop) {
      await desktop.print(render(doc, paper), autoPrint.value).catch((err) => console.error('[print]', err))
      onDone?.()
      return
    }
    const frame = document.createElement('iframe')
    frame.setAttribute('aria-hidden', 'true')
    frame.style.cssText = 'position:fixed;width:0;height:0;border:0;opacity:0;pointer-events:none'
    frame.srcdoc = render(doc, paper)
    frame.onload = async () => {
      await imagesReady(frame.contentDocument)
      frame.contentWindow?.focus()
      frame.contentWindow?.print() // blocks until the dialog closes (or returns at once with --kiosk-printing)
      window.focus()
      onDone?.()
      setTimeout(() => frame.remove(), 1500)
    }
    document.body.appendChild(frame)
  }

  const lineName = (id: string) => products.get(id)?.name ?? '?'

  function printReceipt(sale: Sale, onDone?: () => void, paper: PaperWidth = papers.value.sale) {
    const customer = sale.customerId === WALK_IN_ID ? t('sales.walkIn') : customers.get(sale.customerId)?.name ?? '-'
    const credit = sale.paymentMethod === 'credit'
    printDoc(
      {
        title: t('print.saleTitle'),
        number: sale.number,
        meta: [
          [t('common.date'), dateTime(sale.date)],
          [t('sales.cashier'), users.get(sale.userId)?.name ?? '-'],
          [t('sales.customer'), customer],
        ],
        lines: sale.items.map((l) => ({ name: lineName(l.productId), qty: l.qty, price: l.price })),
        totals: [
          [t('sales.subtotal'), money(sale.subtotal)],
          ...(sale.discount ? [[t('sales.discount'), `- ${money(sale.discount)}`] as Pair] : []),
          [t('common.total'), money(sale.total), true],
        ],
        payment: [
          [t('sales.payment'), t(`sales.methods.${sale.paymentMethod}`)],
          ...(sale.received !== undefined
            ? ([[t('sales.received'), money(sale.received)], [t('sales.change'), money(sale.change ?? 0)]] as Pair[])
            : []),
          ...(credit
            ? ([[t('sales.paidNow'), money(sale.paid ?? 0)], [t('purchases.remaining'), money(Math.max(0, sale.total - (sale.paid ?? 0))), true]] as Pair[])
            : []),
        ],
        footer: t('sales.thanks'),
      },
      paper,
      onDone,
    )
  }

  function printPurchase(inv: PurchaseInvoice, paper: PaperWidth = papers.value.purchase) {
    const isReturn = inv.type === 'return'
    const subtotal = inv.subtotal ?? inv.items.reduce((s, l) => s + l.qty * l.price, 0)
    const supplier = suppliers.get(inv.supplierId)
    const pct = inv.discountType === 'percent' && inv.discountValue ? ` (${inv.discountValue}%)` : ''
    printDoc(
      {
        title: isReturn ? t('print.purchaseReturnTitle') : t('print.purchaseTitle'),
        number: inv.number,
        meta: [
          [t('common.date'), date(inv.date)],
          [t('purchases.supplier'), supplier?.company ?? '-'],
          ...(supplier?.phone ? [[t('common.phone'), supplier.phone] as Pair] : []),
        ],
        lines: inv.items.map((l) => ({ name: lineName(l.productId), qty: l.qty, price: l.price })),
        totals: [
          [t('sales.subtotal'), money(subtotal)],
          ...(inv.discount ? [[t('purchases.supplierDiscount') + pct, `- ${money(inv.discount)}`] as Pair] : []),
          [t('common.total'), money(inv.total), true],
        ],
        payment: [
          [isReturn ? t('purchases.refunded') : t('purchases.paid'), money(inv.paid)],
          [t('purchases.remaining'), money(Math.max(0, inv.total - inv.paid)), true],
        ],
        notes: inv.notes,
      },
      paper,
    )
  }

  return { autoPrint, papers, paperWidth, setAutoPrint, setPaper, setPaperWidth, printReceipt, printPurchase }
}
