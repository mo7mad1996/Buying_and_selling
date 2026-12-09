<script setup lang="ts">
definePageMeta({ permission: 'products_manage' })

const { t } = useI18n()
const route = useRoute()
const { products, suppliers, purchases, sales } = useDb()
const { money, num, date } = useFormat()
const { categoriesOf, labelOf } = useCategories()

const product = computed(() => products.get(String(route.params.id)))
const supplier = computed(() => suppliers.get(product.value?.supplierId))
const margin = computed(() => (product.value ? product.value.salePrice - product.value.purchasePrice : 0))
// Stock status and a level bar measured against three times the low-stock alert.
const minStock = computed(() => product.value?.minStock ?? 5)
const stockState = computed(() => {
  const n = product.value?.stock ?? 0
  return n <= 0 ? 'out' : n <= minStock.value ? 'low' : 'ok'
})
const stockLevel = computed(() => Math.min(100, ((product.value?.stock ?? 0) / Math.max(1, minStock.value * 3)) * 100))
const marginPct = computed(() => (product.value?.purchasePrice ? (margin.value / product.value.purchasePrice) * 100 : 0))

const sold = computed(() =>
  sales.items.value.reduce((s, x) => s + x.items.filter((i) => i.productId === product.value?.id).reduce((a, i) => a + i.qty, 0), 0),
)
const history = computed(() => purchases.items.value.filter((p) => p.items.some((i) => i.productId === product.value?.id)).slice(0, 10))

const codeRef = ref<{ download: () => void; print: () => Promise<void> }>()
const open = ref(false)

// Prices start hidden (someone may be looking over the counter); the choice is remembered.
const PRICES_KEY = 'te:show-product-prices'
const showPrices = ref(localStorage.getItem(PRICES_KEY) === '1')
watch(showPrices, (v) => localStorage.setItem(PRICES_KEY, v ? '1' : '0'))
const price = (n: number) => (showPrices.value ? money(n) : '••••')


function remove() {
  if (product.value && confirm(t('common.confirmDelete', { name: product.value.name }))) {
    products.remove(product.value.id)
    navigateTo('/products')
  }
}
</script>

<template>
  <div class="page">
    <div v-if="!product" class="card empty-row">
      {{ $t('common.notFound') }} · <NuxtLink to="/products">{{ $t('common.back') }}</NuxtLink>
    </div>

    <template v-else>
      <div class="page-head">
        <div>
          <NuxtLink to="/products" class="text-muted mb-1.5 inline-flex items-center gap-1 text-[13px]"><AppIcon name="lucide:chevron-right" :size="14" class="flip-ltr" />{{ $t('nav.products') }}</NuxtLink>
          <h1 class="display">{{ product.name }}</h1>
        </div>
        <div class="toolbar">
          <button class="tool" @click="open = true"><AppIcon name="lucide:pencil" :size="16" />{{ $t('common.edit') }}</button>
          <button class="tool danger" @click="remove"><AppIcon name="lucide:trash-2" :size="16" />{{ $t('common.delete') }}</button>
        </div>
      </div>

      <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div class="flex flex-col gap-4">
          <!-- Stock: the number that matters most, shown big -->
          <section v-reveal class="card relative overflow-hidden">
            <div class="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div class="stat-label">{{ $t('products.stock') }}</div>
                <div
                  class="mt-2 font-display text-[72px] leading-none font-medium tracking-[-2.5px] tabular-nums sm:text-[96px] rtl:tracking-normal"
                  :class="{ 'text-danger': stockState === 'out', 'text-warning': stockState === 'low' }"
                >
                  {{ num(product.stock) }}
                </div>
              </div>
              <span class="badge" :class="{ red: stockState === 'out', amber: stockState === 'low', green: stockState === 'ok' }">
                {{ $t(`products.state.${stockState}`) }}
              </span>
            </div>

            <div class="mt-6 h-1.5 overflow-hidden rounded-full bg-surface" role="meter" :aria-valuenow="product.stock" aria-valuemin="0" :aria-valuemax="minStock * 3" :aria-label="$t('products.stock')">
              <div
                class="h-full rounded-full transition-[width] duration-700 ease-out"
                :class="stockState === 'out' ? 'bg-danger' : stockState === 'low' ? 'bg-warning' : 'bg-success'"
                :style="{ width: `${stockLevel}%` }"
              />
            </div>
            <div class="mt-3 flex flex-wrap justify-between gap-2 text-[13px] text-muted">
              <span>{{ $t('products.alertAt', { n: num(minStock) }) }}</span>
              <span>{{ $t('products.sold') }}: <strong class="text-ink tabular-nums">{{ num(sold) }}</strong></span>
            </div>
          </section>

          <!-- Prices grid -->
          <section v-reveal class="card p-0!">
            <div class="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
              <h2 class="card-heading text-base!">{{ $t('products.prices') }}</h2>
              <button class="tool py-1! text-[13px]" :aria-pressed="showPrices" @click="showPrices = !showPrices">
                <AppIcon :name="showPrices ? 'lucide:lock' : 'lucide:eye'" :size="15" />{{ showPrices ? $t('products.hidePrices') : $t('products.showPrices') }}
              </button>
            </div>
            <div class="grid grid-cols-1 divide-y divide-line sm:grid-cols-3 sm:divide-x sm:divide-y-0 rtl:sm:divide-x-reverse">
              <div class="p-5">
                <div class="stat-label">{{ $t('products.salePrice') }}</div>
                <div class="stat-value tabular-nums">{{ price(product.salePrice) }}</div>
              </div>
              <div class="p-5">
                <div class="stat-label">{{ $t('products.purchasePrice') }}</div>
                <div class="stat-value tabular-nums">{{ price(product.purchasePrice) }}</div>
              </div>
              <div class="p-5">
                <div class="stat-label">{{ $t('products.margin') }}</div>
                <div class="stat-value tabular-nums" :class="!showPrices ? '' : margin < 0 ? 'text-danger' : 'text-success'">{{ price(margin) }}</div>
                <div class="text-[13px] text-muted tabular-nums">{{ showPrices ? `${marginPct.toFixed(1)}%` : '••' }}</div>
              </div>
            </div>
          </section>

          <section class="card">
            <dl class="m-0 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2.5 [&_dd]:m-0 [&_dt]:text-muted">
              <dt>{{ $t('products.category') }}</dt>
              <dd class="flex flex-wrap gap-1"><NuxtLink v-for="id in categoriesOf(product)" :key="id" :to="{ path: '/products', query: { category: id } }" class="badge">{{ labelOf(id) }}</NuxtLink></dd>
              <dt>{{ $t('products.supplier') }}</dt>
              <dd><NuxtLink v-if="supplier" :to="`/suppliers/${supplier.id}`">{{ supplier.company }}</NuxtLink><span v-else>-</span></dd>
              <dt>{{ $t('common.createdAt') }}</dt><dd>{{ product.createdAt ? date(product.createdAt) : '-' }}</dd>
            </dl>
          </section>

          <section class="card">
            <h2 class="card-heading mb-3">{{ $t('products.purchaseHistory') }}</h2>
            <div v-if="!history.length" class="text-muted">{{ $t('common.noData') }}</div>
            <table v-else class="data-table">
              <thead><tr><th>#</th><th>{{ $t('common.date') }}</th><th>{{ $t('purchases.type') }}</th><th>{{ $t('common.qty') }}</th><th>{{ $t('common.price') }}</th></tr></thead>
              <tbody>
                <tr v-for="inv in history" :key="inv.id">
                  <td class="mono">{{ inv.number }}</td>
                  <td>{{ date(inv.date) }}</td>
                  <td><span class="badge" :class="inv.type === 'purchase' ? 'blue' : 'amber'">{{ $t(`purchases.${inv.type}`) }}</span></td>
                  <td class="tabular-nums">{{ inv.items.filter((i) => i.productId === product!.id).reduce((a, i) => a + i.qty, 0) }}</td>
                  <td class="tabular-nums">{{ price(inv.items.find((i) => i.productId === product!.id)?.price ?? 0) }}</td>
                </tr>
              </tbody>
            </table>
          </section>
        </div>

        <aside v-reveal class="board sticky top-21 flex flex-col items-center gap-3.5 px-4 py-6">
          <ProductCode ref="codeRef" :code="product.code" :type="product.codeType" :label="product.name" :size="240" />
          <div class="mono text-center text-xs! break-all text-muted">{{ product.code }}</div>
          <div class="flex items-center gap-2 flex-wrap justify-center">
            <button class="tool" @click="codeRef?.print()"><AppIcon name="lucide:printer" :size="16" />{{ $t('common.print') }}</button>
            <button class="tool" @click="codeRef?.download()"><AppIcon name="lucide:download" :size="16" />{{ $t('common.download') }}</button>
            <button class="tool" @click="products.update(product.id, { codeType: product.codeType === 'qr' ? 'barcode' : 'qr' })">
              <AppIcon :name="product.codeType === 'qr' ? 'lucide:barcode' : 'lucide:qr-code'" :size="16" />{{ product.codeType === 'qr' ? $t('products.barcode') : $t('products.qr') }}
            </button>
          </div>
        </aside>
      </div>

      <UiModal v-model="open" :title="$t('products.edit')" width="640px">
        <ProductForm :product="product" @saved="open = false" />
        <template #footer="{ close }">
          <button class="tool" type="button" @click="close">{{ $t('common.cancel') }}</button>
          <button class="btn" type="submit" form="product-form">{{ $t('common.save') }}</button>
        </template>
      </UiModal>
    </template>
  </div>
</template>

