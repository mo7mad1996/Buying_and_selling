import type { Customer } from './useDb'

// The library's option interface isn't exported, so take it from its worker's set().
type Html2PdfOptions = Parameters<InstanceType<(typeof import('html2pdf.js'))['default']['Worker']>['set']>[0]

/**
 * Customer account statement (كشف حساب) exported as a real PDF file.
 * The page is rendered from HTML by html2pdf.js, so Arabic shaping and the Cairo
 * font come out exactly as on screen. The library is loaded only when needed.
 */
export function useCustomerStatement() {
  const { t, locale } = useI18n()
  const { money, date } = useFormat()
  const { pharmacy } = usePharmacy()
  const { customerStats, saleReturns, saleDue, users } = useDb()

  const esc = (v: unknown = '') =>
    String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

  interface Entry { date: string; label: string; debit: number; credit: number }

  /** Every movement on the account in date order, with a running balance. */
  function ledger(c: Customer) {
    const stats = customerStats(c.id)
    const entries: Entry[] = []
    for (const s of stats.invoices) {
      const paidAtTill = s.paymentMethod === 'credit' ? s.paid ?? 0 : s.total
      entries.push({ date: s.date, label: `${t('sales.invoice')} #${s.number} · ${t(`sales.methods.${s.paymentMethod}`)}`, debit: s.total, credit: paidAtTill })
      if (s.paymentMethod === 'credit') {
        for (const r of saleReturns.items.value.filter((x) => x.saleId === s.id))
          entries.push({ date: r.date, label: `${t('nav.returns')} #${r.number} (${t('sales.invoice')} #${s.number})`, debit: 0, credit: r.total })
      }
    }
    for (const p of stats.payments)
      entries.push({ date: p.date, label: `${t('customers.payment')}${p.note ? ` · ${p.note}` : ''}`, debit: 0, credit: p.amount })
    entries.sort((a, b) => a.date.localeCompare(b.date))

    let running = c.openingBalance || 0
    const rows = entries.map((e) => ({ ...e, balance: (running = +(running + e.debit - e.credit).toFixed(2)) }))
    return { stats, rows }
  }

  function html(c: Customer, logo: string) {
    const p = pharmacy.value
    const dir = locale.value === 'ar' ? 'rtl' : 'ltr'
    const { stats, rows } = ledger(c)
    const td = (v: string, n = false) => `<td${n ? ' class="n"' : ''}>${esc(v)}</td>`

    const ledgerRows = [
      `<tr class="muted-row"><td>-</td><td>${esc(t('customers.openingBalance'))}</td><td class="n">-</td><td class="n">-</td><td class="n">${esc(money(c.openingBalance || 0))}</td></tr>`,
      ...rows.map((r) => `<tr>${td(date(r.date))}${td(r.label)}${td(r.debit ? money(r.debit) : '-', true)}${td(r.credit ? money(r.credit) : '-', true)}${td(money(r.balance), true)}</tr>`),
    ].join('')

    const invoiceRows = stats.invoices
      .map((s) => {
        const paid = s.paymentMethod === 'credit' ? s.paid ?? 0 : s.total
        return `<tr>${td(`#${s.number}`)}${td(date(s.date))}${td(t(`sales.methods.${s.paymentMethod}`))}${td(money(s.total), true)}${td(money(paid), true)}${td(money(saleDue(s)), true)}</tr>`
      })
      .join('')

    const paymentRows = stats.payments
      .map((x) => `<tr>${td(date(x.date))}${td(money(x.amount), true)}${td(users.get(x.userId)?.name ?? '-')}${td(x.note || '-')}</tr>`)
      .join('')

    const empty = (cols: number) => `<tr><td colspan="${cols}" class="empty">${esc(t('common.noData'))}</td></tr>`

    return `<div dir="${dir}" lang="${locale.value}" class="st">
<style>
  .st { width: 190mm; color: #2e2e2e; font: 11px/1.55 Cairo, Inter, Tahoma, Arial, sans-serif; background: #fff }
  .st header { display: flex; justify-content: space-between; align-items: flex-start; gap: 18px; padding-bottom: 14px; border-bottom: 2px solid #2e2e2e }
  .st .brand { display: flex; gap: 12px; align-items: center }
  .st .brand img { width: 52px; height: 52px; object-fit: contain }
  .st h1 { margin: 0; font-size: 18px }
  .st h2 { margin: 22px 0 8px; font-size: 13px }
  .st .muted { color: #6a6972 }
  .st .doc { text-align: end }
  .st .doc strong { display: block; font-size: 20px }
  .st .who { display: flex; justify-content: space-between; gap: 16px; margin-top: 14px }
  .st .cards { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-top: 14px }
  .st .cards div { background: #f7f5f2; border-radius: 8px; padding: 9px 11px }
  .st .cards span { display: block; color: #6a6972; font-size: 10px }
  .st .cards b { font-size: 14px }
  .st .cards .due { background: #2e2e2e; color: #fdfcfb }
  .st .cards .due span { color: #cfcdc8 }
  .st table { width: 100%; border-collapse: collapse }
  .st th { text-align: start; background: #f0f0ea; padding: 6px 8px; font-weight: 600 }
  .st td { padding: 6px 8px; border-bottom: 1px solid #e4ded3 }
  .st tr { page-break-inside: avoid }
  .st .n { text-align: end; white-space: nowrap }
  .st .muted-row td { color: #6a6972 }
  .st .empty { text-align: center; color: #6a6972; padding: 14px }
  .st footer { margin-top: 20px; color: #6a6972; font-size: 10px; text-align: center }
</style>
<header>
  <div class="brand">
    ${logo ? `<img src="${esc(logo)}" crossorigin="anonymous" alt="">` : ''}
    <div><h1>${esc(p?.name ?? '')}</h1>
      ${p?.phone ? `<div class="muted" dir="ltr">${esc(p.phone)}</div>` : ''}
      ${p?.address ? `<div class="muted">${esc(p.address)}</div>` : ''}</div>
  </div>
  <div class="doc"><strong>${esc(t('customers.statement'))}</strong><span class="muted">${esc(date(new Date()))}</span></div>
</header>
<div class="who">
  <div><span class="muted">${esc(t('quotes.customer'))}:</span> <b>${esc(c.name)}</b>${c.phone ? ` · <span dir="ltr">${esc(c.phone)}</span>` : ''}</div>
  ${c.creditLimit ? `<div><span class="muted">${esc(t('customers.creditLimit'))}:</span> ${esc(money(c.creditLimit))}</div>` : ''}
</div>
<div class="cards">
  <div><span>${esc(t('customers.openingBalance'))}</span><b>${esc(money(c.openingBalance || 0))}</b></div>
  <div><span>${esc(t('customers.salesTotal'))}</span><b>${esc(money(stats.total))}</b></div>
  <div><span>${esc(t('customers.paymentsTotal'))}</span><b>${esc(money(stats.paidTotal))}</b></div>
  <div class="due"><span>${esc(t('customers.balance'))}</span><b>${esc(money(stats.balance))}</b></div>
</div>

<h2>${esc(t('customers.ledger'))}</h2>
<table><thead><tr><th>${esc(t('common.date'))}</th><th>${esc(t('customers.description'))}</th>
  <th class="n">${esc(t('customers.debit'))}</th><th class="n">${esc(t('customers.credit'))}</th><th class="n">${esc(t('customers.runningBalance'))}</th></tr></thead>
  <tbody>${ledgerRows}</tbody></table>

<h2>${esc(t('customers.invoices'))} (${stats.invoices.length})</h2>
<table><thead><tr><th>#</th><th>${esc(t('common.date'))}</th><th>${esc(t('sales.payment'))}</th>
  <th class="n">${esc(t('common.total'))}</th><th class="n">${esc(t('purchases.paid'))}</th><th class="n">${esc(t('purchases.remaining'))}</th></tr></thead>
  <tbody>${invoiceRows || empty(6)}</tbody></table>

<h2>${esc(t('customers.payments'))} (${stats.payments.length})</h2>
<table><thead><tr><th>${esc(t('common.date'))}</th><th class="n">${esc(t('users.amount'))}</th>
  <th>${esc(t('customers.receivedBy'))}</th><th>${esc(t('common.notes'))}</th></tr></thead>
  <tbody>${paymentRows || empty(4)}</tbody></table>

<footer>${esc(t('customers.statementFooter', { date: date(new Date()) }))}</footer>
</div>`
  }

  async function exportPdf(c: Customer) {
    const { default: html2pdf } = await import('html2pdf.js')
    const safeName = c.name.replace(/[\\/:*?"<>|]+/g, '').trim() || 'customer'
    // pagebreak is supported at runtime but missing from the library's bundled types.
    const options: Html2PdfOptions & { pagebreak: { mode: string[] } } = {
      margin: [10, 10, 12, 10],
      filename: `${t('customers.statement')} - ${safeName} - ${new Date().toISOString().slice(0, 10)}.pdf`,
      image: { type: 'jpeg', quality: 0.96 },
      html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff' },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
      pagebreak: { mode: ['css', 'legacy'] },
    }
    await html2pdf()
      .set(options)
      .from(html(c, await printLogo(pharmacy.value?.logo)))
      .save()
  }

  return { exportPdf, ledger }
}
