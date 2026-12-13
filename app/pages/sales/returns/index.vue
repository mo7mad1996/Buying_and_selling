<script setup lang="ts">
import { WALK_IN_ID } from '~/composables/useDb'

definePageMeta({ permission: 'returns_manage' })

const { t } = useI18n()
const route = useRoute()
const { user } = useAuth()
const { sales, saleReturns, products, customers, users, returnedQty, createSaleReturn, findByCode } = useDb()
const { money, dateTime } = useFormat()

const customerLabel = (id: string) => (id === WALK_IN_ID ? t('sales.walkIn') : customers.get(id)?.name ?? '-')

/* new return */
const open = ref(false)
const saleNumber = ref('')
const saleId = ref('')
const qty = reactive<Record<string, number>>({})
const reason = ref('')
const error = ref('')

const sale = computed(() => sales.get(saleId.value))
const lines = computed(() =>
  (sale.value?.items ?? []).map((l) => ({ ...l, returned: returnedQty(sale.value!.id, l.productId), name: products.get(l.productId)?.name ?? '?' })),
)
const refund = computed(() => {
  const s = sale.value
  if (!s) return 0
  const ratio = s.subtotal ? s.total / s.subtotal : 1
  return lines.value.reduce((a, l) => a + (qty[l.productId] || 0) * l.price, 0) * ratio
})

function openForm(id = '') {
  saleId.value = id
  saleNumber.value = ''
  matches.value = []
  reason.value = ''
  error.value = ''
  Object.keys(qty).forEach((k) => delete qty[k])
  open.value = true
}

/* One field takes a product code or an invoice number. */
const matches = ref<{ id: string; productId: string }[]>([])

function openSale(id: string, productId?: string) {
  saleId.value = id
  saleNumber.value = ''
  matches.value = []
  Object.keys(qty).forEach((k) => delete qty[k])
  if (productId) qty[productId] = 1
  error.value = ''
}

function findSale() {
  const term = saleNumber.value.trim()
  if (!term) return
  error.value = ''
  const product = findByCode(term)

  // Invoice already open: scanning one of its items adds one more to return.
  if (product && sale.value) {
    const line = lines.value.find((l) => l.productId === product.id)
    if (!line) return (error.value = t('returns.notInSale', { name: product.name }))
    const left = line.qty - line.returned
    if ((qty[product.id] || 0) >= left) return (error.value = t('returns.allReturned', { name: product.name }))
    qty[product.id] = (qty[product.id] || 0) + 1
    saleNumber.value = ''
    return
  }

  // Product code: list the invoices that still have this item to return, newest first.
  if (product) {
    matches.value = sales.items.value
      .filter((x) => x.items.some((i) => i.productId === product.id) && x.items.filter((i) => i.productId === product.id).reduce((a, i) => a + i.qty, 0) > returnedQty(x.id, product.id))
      .map((x) => ({ id: x.id, productId: product.id }))
    if (matches.value.length === 1) return openSale(matches.value[0]!.id, product.id)
    if (!matches.value.length) error.value = t('returns.noSalesForProduct', { name: product.name })
    return
  }

  const found = sales.items.value.find((x) => String(x.number) === term)
  if (found) return openSale(found.id)
  error.value = t('returns.saleNotFound')
}

onMounted(() => route.query.sale && openForm(String(route.query.sale)))

async function save() {
  const items = lines.value
    .filter((l) => (qty[l.productId] || 0) > 0)
    .map((l) => ({ productId: l.productId, qty: Math.min(qty[l.productId]!, l.qty - l.returned), price: l.price }))
  if (!items.length) return (error.value = t('returns.nothing'))
  const done = await createSaleReturn({ saleId: saleId.value, items, reason: reason.value })
  if (done) open.value = false
}

/* Renders a page at a time; ListSentinel loads the next when it scrolls into view. */
const paged = usePaged(saleReturns.items, [])
</script>

<template>
  <div class="page">
    <div class="page-head">
      <div>
        <h1 class="display">{{ $t('returns.title') }}</h1>
        <p>{{ $t('returns.subtitle') }}</p>
      </div>
      <button class="btn" @click="openForm()"><AppIcon name="lucide:plus" :size="16" />{{ $t('returns.new') }}</button>
    </div>

    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>#</th><th>{{ $t('common.date') }}</th><th>{{ $t('returns.sale') }}</th><th>{{ $t('sales.customer') }}</th>
            <th>{{ $t('purchases.items') }}</th><th>{{ $t('returns.reason') }}</th><th>{{ $t('sales.cashier') }}</th><th>{{ $t('returns.refund') }}</th><th />
          </tr>
        </thead>
        <tbody v-reveal.stagger>
          <tr v-for="r in paged.rows.value" :key="r.id" class="cursor-pointer" @click="navigateTo(`/sales/returns/${r.id}`)">
            <td><NuxtLink :to="`/sales/returns/${r.id}`" class="mono" @click.stop>{{ r.number }}</NuxtLink></td>
            <td>{{ dateTime(r.date) }}</td>
            <td class="mono">#{{ sales.get(r.saleId)?.number ?? '?' }}</td>
            <td>{{ customerLabel(sales.get(r.saleId)?.customerId ?? '') }}</td>
            <td>{{ r.items.map((i) => `${products.get(i.productId)?.name ?? '?'} ×${i.qty}`).join('، ') }}</td>
            <td class="text-muted">{{ r.reason || '-' }}</td>
            <td>{{ users.get(r.userId)?.name ?? '-' }}</td>
            <td class="tabular-nums"><strong>{{ money(r.total) }}</strong></td>
            <td>
              <div class="row-actions">
                <NuxtLink :to="`/sales/returns/${r.id}`" class="icon-btn" :title="$t('returns.open')" :aria-label="$t('returns.open')" @click.stop><AppIcon name="lucide:eye" :size="16" /></NuxtLink>
              </div>
            </td>
          </tr>
          <tr v-if="!saleReturns.items.value.length"><td colspan="9" class="empty-row">{{ $t('common.noData') }}</td></tr>
        </tbody>
      </table>
    </div>
    <ListSentinel :paged="paged" />

    <UiModal v-model="open" :title="$t('returns.new')" width="640px">
      <form id="return-form" class="flex flex-col gap-4" @submit.prevent="save">
        <div class="flex items-center gap-2 rounded-xl border border-line bg-surface py-1.5 ps-3.5 pe-1.5">
          <AppIcon name="lucide:qr-code" class="shrink-0 text-faint" />
          <input
            v-model="saleNumber"
            class="mono min-w-0 flex-1 border-0 bg-transparent py-1.5 leading-5 text-ink outline-none"
            :placeholder="sale ? $t('sales.scanPlaceholder') : $t('returns.searchPlaceholder')"
            autocomplete="off"
            dir="ltr"
            autofocus
            @keydown.enter.prevent="findSale"
          />
          <ScanButton @scan="(c) => { saleNumber = c; findSale() }" />
          <button type="button" class="tool shrink-0" @click="findSale"><AppIcon name="lucide:search" :size="16" />{{ sale ? $t('common.add') : $t('common.search') }}</button>
        </div>

        <!-- Several invoices sold this product: pick one -->
        <div v-if="matches.length > 1" class="flex flex-col gap-2">
          <p class="m-0 text-[13px] text-muted">{{ $t('returns.pickSale', { name: products.get(matches[0]!.productId)?.name }) }}</p>
          <ul class="m-0 flex list-none flex-col gap-1.5 p-0">
            <li v-for="m in matches" :key="m.id">
              <button type="button" class="flex w-full items-center justify-between gap-3 rounded-lg border border-line bg-card px-3 py-2.5 text-start transition-colors hover:border-tool hover:bg-surface" @click="openSale(m.id, m.productId)">
                <span><strong class="mono">#{{ sales.get(m.id)?.number }}</strong> <span class="text-muted">· {{ customerLabel(sales.get(m.id)?.customerId ?? '') }} · {{ dateTime(sales.get(m.id)?.date ?? '') }}</span></span>
                <span class="tabular-nums">{{ money(sales.get(m.id)?.total ?? 0) }}</span>
              </button>
            </li>
          </ul>
        </div>

        <template v-if="sale">
          <div class="paper text-xs">
            #{{ sale.number }} · {{ dateTime(sale.date) }} · {{ customerLabel(sale.customerId) }} · {{ $t(`sales.methods.${sale.paymentMethod}`) }} · {{ money(sale.total) }}
          </div>
          <table class="data-table">
            <thead><tr><th>{{ $t('common.product') }}</th><th>{{ $t('returns.sold') }}</th><th>{{ $t('returns.returned') }}</th><th>{{ $t('returns.returnQty') }}</th></tr></thead>
            <tbody>
              <tr v-for="l in lines" :key="l.productId">
                <td>{{ l.name }}</td>
                <td class="tabular-nums">{{ l.qty }}</td>
                <td class="tabular-nums">{{ l.returned }}</td>
                <td>
                  <AppNumber v-model="qty[l.productId]" min="0" :max="l.qty - l.returned" :disabled="l.qty - l.returned <= 0" class="input w-[90px] tabular-nums" />
                </td>
              </tr>
            </tbody>
          </table>
          <label class="field"><span>{{ $t('returns.reason') }}</span><input v-model="reason" class="input" /></label>
          <div class="flex items-center gap-2 justify-between"><span class="text-muted">{{ $t('returns.refund') }}</span><strong class="tabular-nums">{{ money(refund) }}</strong></div>
          <small v-if="sale.paymentMethod === 'credit'" class="text-muted">{{ $t('returns.creditNote') }}</small>
        </template>
        <div v-if="error" class="error-box">{{ error }}</div>
      </form>
      <template #footer="{ close }">
        <button class="tool" type="button" @click="close">{{ $t('common.cancel') }}</button>
        <button class="btn" type="submit" form="return-form" :disabled="!sale">{{ $t('common.save') }}</button>
      </template>
    </UiModal>
  </div>
</template>

