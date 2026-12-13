<script setup lang="ts">
import { QUOTE_STATUSES, type LineItem, type Quote, type QuoteStatus } from '~/composables/useDb'

definePageMeta({ permission: 'quotes_manage' })

const { t, locale } = useI18n()
const { can, user } = useAuth()
const { quotes, saveQuote, customers, products } = useDb()
const { pharmacy } = usePharmacy()
const { money, num, date } = useFormat()

const today = () => new Date().toISOString().slice(0, 10)
const plusDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10)

// A sent or draft quote past its validity date counts as expired.
const isExpired = (q: Quote) => (q.status === 'draft' || q.status === 'sent') && q.validUntil < today()
type Filter = '' | QuoteStatus | 'expired'
const filter = ref<Filter>('')
const q = ref('')

const list = computed(() => {
  const s = q.value.trim().toLowerCase()
  return quotes.items.value.filter((x) => {
    if (s && !String(x.number).includes(s) && !x.customerName.toLowerCase().includes(s) && !(x.phone ?? '').includes(s)) return false
    if (filter.value === 'expired') return isExpired(x)
    return !filter.value || x.status === filter.value
  })
})
const statusClass = (x: Quote) =>
  isExpired(x) ? 'red' : ({ draft: '', sent: 'blue', accepted: 'green', rejected: 'amber' } as const)[x.status]
const statusLabel = (x: Quote) => (isExpired(x) ? t('quotes.expired') : t(`quotes.status.${x.status}`))

/* ------------------------------------------------ create / edit */
const open = ref(false)
const editing = ref<Quote | null>(null)
const form = reactive({
  customerName: '',
  phone: '',
  date: today(),
  validUntil: plusDays(7),
  items: [] as LineItem[],
  discount: 0,
  status: 'draft' as QuoteStatus,
  notes: '',
})
const error = ref('')
const formSubtotal = computed(() => form.items.reduce((s, l) => s + l.qty * l.price, 0))
const formTotal = computed(() => Math.max(0, formSubtotal.value - (form.discount || 0)))

function openForm(x?: Quote) {
  editing.value = x ?? null
  Object.assign(
    form,
    x
      ? { ...x, phone: x.phone ?? '', notes: x.notes ?? '', items: x.items.map((i) => ({ ...i })) }
      : { customerName: '', phone: '', date: today(), validUntil: plusDays(7), items: [], discount: 0, status: 'draft', notes: '' },
  )
  error.value = ''
  open.value = true
}

// Picking a known customer fills in their phone.
watch(
  () => form.customerName,
  (name) => {
    const c = customers.items.value.find((x) => x.name === name)
    if (c?.phone && !form.phone) form.phone = c.phone
  },
)

async function save() {
  const items = form.items.filter((i) => i.productId && i.qty > 0)
  if (!items.length) return (error.value = t('purchases.noItems'))
  if (form.validUntil < form.date) return (error.value = t('quotes.badValidity'))
  const saved = await saveQuote(
    {
      customerName: form.customerName.trim(),
      phone: form.phone.trim() || undefined,
      date: form.date,
      validUntil: form.validUntil,
      items,
      discount: Math.min(Math.max(0, form.discount || 0), formSubtotal.value),
      status: form.status,
      notes: form.notes.trim() || undefined,
      userId: editing.value?.userId ?? user.value!.id,
      saleId: editing.value?.saleId,
    },
    editing.value?.id,
  )
  if (saved) open.value = false
}

function remove(x: Quote) {
  if (confirm(t('quotes.confirmDelete', { n: x.number }))) quotes.remove(x.id)
}

const setStatus = (x: Quote, status: QuoteStatus) => quotes.update(x.id, { status })

// Turning a quote into a sale opens the sale screen with its items already in the cart.
const toSale = (x: Quote) => navigateTo({ path: '/sales/new', query: { quote: x.id } })

/* ------------------------------------------------ print (A4) */
const esc = (v: unknown = '') => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

async function print(x: Quote) {
  const p = pharmacy.value
  const logo = await printLogo(p?.logo)
  const dir = locale.value === 'ar' ? 'rtl' : 'ltr'
  const rows = x.items
    .map(
      (l, i) => `<tr><td>${i + 1}</td><td>${esc(products.get(l.productId)?.name ?? '?')}</td>
        <td class="n">${num(l.qty)}</td><td class="n">${esc(money(l.price))}</td><td class="n">${esc(money(l.qty * l.price))}</td></tr>`,
    )
    .join('')
  const html = `<!doctype html><html dir="${dir}" lang="${locale.value}"><head><meta charset="utf-8"><title>${esc(t('quotes.single'))} #${x.number}</title>
<style>
  @page { size: A4; margin: 16mm }
  body { margin: 0; color: #2e2e2e; font: 13px/1.55 Tahoma, Arial, sans-serif }
  header { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; padding-bottom: 18px; border-bottom: 2px solid #2e2e2e }
  .brand { display: flex; gap: 14px; align-items: center }
  .brand img { width: 64px; height: 64px; object-fit: contain }
  h1 { margin: 0; font-size: 22px }
  .muted { color: #6a6972 }
  .doc { text-align: end }
  .doc h2 { margin: 0; font-size: 26px; letter-spacing: -.5px }
  .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 24px; margin: 22px 0 }
  .meta b { display: inline-block; min-width: 90px; color: #6a6972; font-weight: normal }
  table { width: 100%; border-collapse: collapse; margin-top: 8px }
  th { text-align: start; background: #f0f0ea; padding: 9px 10px; font-weight: 600 }
  td { padding: 9px 10px; border-bottom: 1px solid #e4ded3 }
  .n { text-align: end; white-space: nowrap; font-variant-numeric: tabular-nums }
  .totals { margin-inline-start: auto; width: 280px; margin-top: 16px }
  .totals div { display: flex; justify-content: space-between; padding: 5px 0 }
  .totals .grand { border-top: 2px solid #2e2e2e; margin-top: 6px; padding-top: 10px; font-size: 18px; font-weight: bold }
  .notes { margin-top: 28px; padding: 14px 16px; background: #f7f7f7; border-radius: 8px }
  footer { margin-top: 36px; color: #6a6972; font-size: 12px; text-align: center }
</style></head><body>
<header>
  <div class="brand">
    ${logo ? `<img src="${esc(logo)}" alt="">` : ''}
    <div><h1>${esc(p?.name ?? '')}</h1>
      ${p?.address ? `<div class="muted">${esc(p.address)}</div>` : ''}
      ${p?.phone ? `<div class="muted" dir="ltr">${esc(p.phone)}</div>` : ''}
      ${p?.cr ? `<div class="muted">${esc(t('settings.fields.cr'))}: ${esc(p.cr)}</div>` : ''}</div>
  </div>
  <div class="doc"><h2>${esc(t('quotes.single'))}</h2><div class="muted">#${x.number}</div></div>
</header>
<div class="meta">
  <div><b>${esc(t('quotes.customer'))}</b> ${esc(x.customerName)}</div>
  <div><b>${esc(t('common.date'))}</b> ${esc(date(x.date))}</div>
  <div>${x.phone ? `<b>${esc(t('common.phone'))}</b> <span dir="ltr">${esc(x.phone)}</span>` : ''}</div>
  <div><b>${esc(t('quotes.validUntil'))}</b> ${esc(date(x.validUntil))}</div>
</div>
<table><thead><tr><th>#</th><th>${esc(t('common.product'))}</th><th class="n">${esc(t('common.qty'))}</th>
  <th class="n">${esc(t('common.price'))}</th><th class="n">${esc(t('common.total'))}</th></tr></thead><tbody>${rows}</tbody></table>
<div class="totals">
  <div><span>${esc(t('sales.subtotal'))}</span><span>${esc(money(x.subtotal))}</span></div>
  ${x.discount ? `<div><span>${esc(t('sales.discount'))}</span><span>- ${esc(money(x.discount))}</span></div>` : ''}
  <div class="grand"><span>${esc(t('common.total'))}</span><span>${esc(money(x.total))}</span></div>
</div>
${x.notes ? `<div class="notes">${esc(x.notes)}</div>` : ''}
<footer>${esc(t('quotes.validityNote', { date: date(x.validUntil) }))}</footer>
</body></html>`

  const frame = document.createElement('iframe')
  frame.setAttribute('aria-hidden', 'true')
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;opacity:0;pointer-events:none'
  frame.srcdoc = html
  frame.onload = async () => {
    await imagesReady(frame.contentDocument)
    frame.contentWindow?.focus()
    frame.contentWindow?.print()
    setTimeout(() => frame.remove(), 1500)
  }
  document.body.appendChild(frame)
  if (x.status === 'draft') setStatus(x, 'sent')
}

/* Renders a page at a time; ListSentinel loads the next when it scrolls into view. */
const paged = usePaged(list, [q, filter])
</script>

<template>
  <div class="page">
    <div class="page-head">
      <div>
        <h1 class="display">{{ $t('quotes.title') }}</h1>
        <p>{{ $t('quotes.subtitle') }}</p>
      </div>
      <button class="btn" @click="openForm()"><AppIcon name="lucide:plus" :size="16" />{{ $t('quotes.new') }}</button>
    </div>

    <div class="toolbar">
      <input v-model="q" class="input" :placeholder="$t('quotes.searchPlaceholder')" />
      <div class="segmented flex-wrap">
        <button :class="{ on: filter === '' }" @click="filter = ''">{{ $t('common.all') }}</button>
        <button v-for="s in QUOTE_STATUSES" :key="s" :class="{ on: filter === s }" @click="filter = s">{{ $t(`quotes.status.${s}`) }}</button>
        <button :class="{ on: filter === 'expired' }" @click="filter = 'expired'">{{ $t('quotes.expired') }}</button>
      </div>
    </div>

    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>#</th>
            <th>{{ $t('common.date') }}</th>
            <th>{{ $t('quotes.customer') }}</th>
            <th>{{ $t('quotes.validUntil') }}</th>
            <th>{{ $t('purchases.items') }}</th>
            <th>{{ $t('common.total') }}</th>
            <th>{{ $t('common.status') }}</th>
            <th />
          </tr>
        </thead>
        <tbody v-reveal.stagger>
          <tr v-for="x in paged.rows.value" :key="x.id">
            <td class="mono">{{ x.number }}</td>
            <td>{{ date(x.date) }}</td>
            <td>
              <strong>{{ x.customerName }}</strong>
              <div v-if="x.phone" class="mono text-xs! text-muted">{{ x.phone }}</div>
            </td>
            <td :class="{ 'text-danger': isExpired(x) }">{{ date(x.validUntil) }}</td>
            <td class="tabular-nums">{{ num(x.items.length) }}</td>
            <td class="tabular-nums"><strong>{{ money(x.total) }}</strong></td>
            <td>
              <AppSelect
                class="badge h-auto! min-w-0! cursor-pointer bg-transparent! pe-1.5"
                :class="statusClass(x)"
                :model-value="x.status"
                :aria-label="$t('common.status')"
                :options="QUOTE_STATUSES.map((s) => ({ value: s, label: $t(`quotes.status.${s}`) }))"
                @change="(v) => setStatus(x, v as QuoteStatus)"
              />
              <span v-if="isExpired(x)" class="badge red ms-1">{{ $t('quotes.expired') }}</span>
            </td>
            <td>
              <div class="row-actions">
                <button
                  v-if="can('sales_create') && x.status !== 'accepted' && !isExpired(x)"
                  class="icon-btn"
                  :title="$t('quotes.toSale')"
                  :aria-label="$t('quotes.toSale')"
                  @click="toSale(x)"
                >
                  <AppIcon name="lucide:shopping-cart" :size="16" />
                </button>
                <button class="icon-btn" :title="$t('common.print')" :aria-label="$t('common.print')" @click="print(x)"><AppIcon name="lucide:printer" :size="16" /></button>
                <button class="icon-btn" :aria-label="$t('common.edit')" @click="openForm(x)"><AppIcon name="lucide:pencil" :size="16" /></button>
                <button class="icon-btn danger" :aria-label="$t('common.delete')" @click="remove(x)"><AppIcon name="lucide:trash-2" :size="16" /></button>
              </div>
            </td>
          </tr>
          <tr v-if="!list.length"><td colspan="8" class="empty-row">{{ $t('common.noData') }}</td></tr>
        </tbody>
      </table>
    </div>
    <ListSentinel :paged="paged" />

    <UiModal v-model="open" :title="editing ? $t('quotes.edit', { n: editing.number }) : $t('quotes.new')" width="820px">
      <form id="quote-form" class="form-grid" @submit.prevent="save">
        <label class="field">
          <span>{{ $t('quotes.customer') }}</span>
          <input v-model="form.customerName" class="input" list="quote-customers" required />
          <datalist id="quote-customers">
            <option v-for="c in customers.items.value.filter((c) => !c.system)" :key="c.id" :value="c.name" />
          </datalist>
        </label>
        <label class="field"><span>{{ $t('common.phone') }}</span><input v-model="form.phone" class="input" dir="ltr" /></label>
        <div class="field"><span>{{ $t('common.date') }}</span><AppDatePicker v-model="form.date" required :aria-label="$t('common.date')" /></div>
        <div class="field"><span>{{ $t('quotes.validUntil') }}</span><AppDatePicker v-model="form.validUntil" :min="form.date" required :aria-label="$t('quotes.validUntil')" /></div>

        <div class="full"><LineItemsEditor v-model="form.items" price-field="salePrice" /></div>

        <label class="field">
          <span>{{ $t('sales.discount') }}</span>
          <AppNumber v-model="form.discount" class="input tabular-nums" min="0" step="0.01" :max="formSubtotal" />
        </label>
        <div class="field">
          <span>{{ $t('common.total') }}</span>
          <div class="input bg-surface! text-lg font-semibold tabular-nums">{{ money(formTotal) }}</div>
        </div>
        <label class="field">
          <span>{{ $t('common.status') }}</span>
          <AppSelect
            v-model="form.status"
            class="select"
            :options="QUOTE_STATUSES.map((s) => ({ value: s, label: $t(`quotes.status.${s}`) }))"
          />
        </label>
        <label class="field full"><span>{{ $t('common.notes') }}</span><textarea v-model="form.notes" class="input" rows="2" :placeholder="$t('quotes.notesHint')" /></label>
        <div v-if="error" class="error-box full">{{ error }}</div>
      </form>
      <template #footer="{ close }">
        <button class="tool" type="button" @click="close">{{ $t('common.cancel') }}</button>
        <button class="btn" type="submit" form="quote-form">{{ $t('common.save') }}</button>
      </template>
    </UiModal>
  </div>
</template>
