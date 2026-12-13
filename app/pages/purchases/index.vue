<script setup lang="ts">
import type { PurchaseInvoice, PurchaseType } from '~/composables/useDb'

definePageMeta({ permission: 'purchases_manage' })

const { t } = useI18n()
const route = useRoute()
const { purchases, suppliers, products, deletePurchase } = useDb()
const { money, num, date } = useFormat()
const { printPurchase } = useReceipt()

/* filters */
const supplierFilter = ref(String(route.query.supplier || ''))
const productFilter = ref('')
const typeFilter = ref<'' | PurchaseType>('')
const list = computed(() =>
  purchases.items.value.filter(
    (p) =>
      (!supplierFilter.value || p.supplierId === supplierFilter.value) &&
      (!productFilter.value || p.items.some((i) => i.productId === productFilter.value)) &&
      (!typeFilter.value || p.type === typeFilter.value),
  ),
)
const totals = computed(() => ({
  bought: list.value.filter((p) => p.type === 'purchase').reduce((s, p) => s + p.total, 0),
  returned: list.value.filter((p) => p.type === 'return').reduce((s, p) => s + p.total, 0),
}))

function remove(inv: PurchaseInvoice) {
  if (confirm(t('purchases.confirmDelete', { n: inv.number }))) deletePurchase(inv.id)
}

const supplierName = (id: string) => suppliers.get(id)?.company ?? '-'

/* Renders a page at a time; ListSentinel loads the next when it scrolls into view. */
const paged = usePaged(list, [supplierFilter, productFilter, typeFilter])
</script>

<template>
  <div class="page">
    <div class="page-head">
      <div>
        <h1 class="display">{{ $t('purchases.title') }}</h1>
        <p>{{ $t('purchases.subtitle') }}</p>
      </div>
      <div class="toolbar">
        <NuxtLink :to="{ path: '/purchases/new', query: { type: 'return', supplier: supplierFilter || undefined } }" class="tool"><AppIcon name="lucide:undo-2" :size="16" />{{ $t('purchases.newReturn') }}</NuxtLink>
        <NuxtLink :to="{ path: '/purchases/new', query: { supplier: supplierFilter || undefined } }" class="btn"><AppIcon name="lucide:plus" :size="16" />{{ $t('purchases.new') }}</NuxtLink>
      </div>
    </div>

    <div class="toolbar">
      <AppSelect
        v-model="supplierFilter"
        class="select"
        searchable
        :aria-label="$t('purchases.supplier')"
        :options="[{ value: '', label: $t('purchases.allSuppliers') }, ...suppliers.items.value.map((s) => ({ value: s.id, label: s.company }))]"
      />
      <AppSelect
        v-model="productFilter"
        class="select"
        searchable
        :aria-label="$t('common.product')"
        :options="[{ value: '', label: $t('purchases.allProducts') }, ...products.items.value.map((p) => ({ value: p.id, label: p.name }))]"
      />
      <div class="segmented">
        <button :class="{ on: typeFilter === '' }" @click="typeFilter = ''">{{ $t('common.all') }}</button>
        <button :class="{ on: typeFilter === 'purchase' }" @click="typeFilter = 'purchase'">{{ $t('purchases.purchase') }}</button>
        <button :class="{ on: typeFilter === 'return' }" @click="typeFilter = 'return'">{{ $t('purchases.return') }}</button>
      </div>
      <span class="text-muted ms-auto text-[13px]">{{ $t('purchases.purchase') }}: <strong class="tabular-nums">{{ money(totals.bought) }}</strong> · {{ $t('purchases.return') }}: <strong class="tabular-nums">{{ money(totals.returned) }}</strong></span>
    </div>

    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>#</th><th>{{ $t('common.date') }}</th><th>{{ $t('purchases.type') }}</th><th>{{ $t('purchases.supplier') }}</th>
            <th>{{ $t('purchases.items') }}</th><th>{{ $t('common.total') }}</th><th>{{ $t('purchases.paid') }}</th><th />
          </tr>
        </thead>
        <tbody v-reveal.stagger>
          <tr v-for="inv in paged.rows.value" :key="inv.id">
            <td><NuxtLink :to="`/purchases/${inv.id}`" class="mono">{{ inv.number }}</NuxtLink></td>
            <td>{{ date(inv.date) }}</td>
            <td><span class="badge" :class="inv.type === 'purchase' ? 'blue' : 'amber'">{{ $t(`purchases.${inv.type}`) }}</span></td>
            <td><NuxtLink :to="`/suppliers/${inv.supplierId}`">{{ supplierName(inv.supplierId) }}</NuxtLink></td>
            <td class="max-w-70 truncate text-ink-2">{{ inv.items.map((i) => `${products.get(i.productId)?.name ?? '?'} ×${i.qty}`).join('، ') }}</td>
            <td class="tabular-nums"><strong>{{ money(inv.total) }}</strong></td>
            <td class="tabular-nums">{{ money(inv.paid) }}</td>
            <td>
              <div class="row-actions">
                <button class="icon-btn" :title="$t('common.print')" :aria-label="$t('common.print')" @click="printPurchase(inv)"><AppIcon name="lucide:printer" :size="16" /></button>
                <NuxtLink :to="`/purchases/${inv.id}`" class="icon-btn" :aria-label="$t('common.edit')"><AppIcon name="lucide:pencil" :size="16" /></NuxtLink>
                <button class="icon-btn danger" :aria-label="$t('common.delete')" @click="remove(inv)"><AppIcon name="lucide:trash-2" :size="16" /></button>
              </div>
            </td>
          </tr>
          <tr v-if="!list.length"><td colspan="8" class="empty-row">{{ $t('common.noData') }}</td></tr>
        </tbody>
      </table>
    </div>
  <ListSentinel :paged="paged" />

  </div>
</template>

