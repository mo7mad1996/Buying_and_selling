<script setup lang="ts">
import type { LineItem } from '~/composables/useDb'

/** Editable product lines (used by quotations). Products can be added by name or code. */
const props = defineProps<{ priceField: 'purchasePrice' | 'salePrice' }>()
const items = defineModel<LineItem[]>({ required: true })
const { products } = useDb()
const { money } = useFormat()
const { t } = useI18n()

const codeError = ref('')

function addProduct(productId: string) {
  const p = products.get(productId)
  if (!p) return
  codeError.value = ''
  const i = items.value.findIndex((l) => l.productId === p.id)
  if (i >= 0) patch(i, 'qty', items.value[i]!.qty + 1)
  else items.value = [...items.value.filter((l) => l.productId), { productId: p.id, qty: 1, price: p[props.priceField] }]
}

function add() {
  items.value = [...items.value, { productId: '', qty: 1, price: 0 }]
}
function pick(i: number, productId: string) {
  const p = products.get(productId)
  items.value = items.value.map((l, idx) => (idx === i ? { ...l, productId, price: p ? p[props.priceField] : 0 } : l))
}
function patch(i: number, key: 'qty' | 'price', v: number) {
  items.value = items.value.map((l, idx) => (idx === i ? { ...l, [key]: Math.max(0, v) } : l))
}
function drop(i: number) {
  items.value = items.value.filter((_, idx) => idx !== i)
}
const total = computed(() => items.value.reduce((s, l) => s + l.qty * l.price, 0))
</script>

<template>
  <div class="flex flex-col gap-3">
    <ProductSearch
      size="sm"
      add-button
      :price="priceField"
      :count="(id) => items.find((l) => l.productId === id)?.qty ?? 0"
      @pick="addProduct"
      @missing="(code) => (codeError = t('sales.codeNotFound', { code }))"
    />
    <p v-if="codeError" class="error-box m-0">{{ codeError }}</p>
    <div class="table-wrap">
      <table class="data-table compact">
        <thead>
          <tr>
            <th>{{ $t('common.product') }}</th>
            <th class="w-[110px]">{{ $t('common.qty') }}</th>
            <th class="w-35">{{ $t('common.price') }}</th>
            <th class="w-30">{{ $t('common.total') }}</th>
            <th class="w-11" />
          </tr>
        </thead>
        <tbody>
          <tr v-for="(l, i) in items" :key="i">
            <td>
              <AppSelect
                class="select"
                :model-value="l.productId"
                required
                searchable
                :placeholder="$t('purchases.selectProduct')"
                :aria-label="$t('common.product')"
                :options="products.items.value.map((p) => ({ value: p.id, label: `${p.name} (${p.stock})` }))"
                @change="(v) => pick(i, v)"
              />
            </td>
            <td><AppNumber class="input tabular-nums" min="1" step="1" :model-value="l.qty" required @input="patch(i, 'qty', +($event.target as HTMLInputElement).value)" /></td>
            <td><AppNumber class="input tabular-nums" min="0" step="0.01" :model-value="l.price" required @input="patch(i, 'price', +($event.target as HTMLInputElement).value)" /></td>
            <td class="tabular-nums">{{ money(l.qty * l.price) }}</td>
            <td><button type="button" class="icon-btn danger" :aria-label="$t('common.remove')" @click="drop(i)"><AppIcon name="lucide:trash-2" :size="16" /></button></td>
          </tr>
          <tr v-if="!items.length"><td colspan="5" class="empty-row">{{ $t('purchases.noItems') }}</td></tr>
        </tbody>
      </table>
    </div>
    <div class="flex items-center gap-2 justify-between">
      <button type="button" class="tool" @click="add"><AppIcon name="lucide:plus" :size="16" />{{ $t('purchases.addItem') }}</button>
      <strong class="tabular-nums">{{ $t('common.total') }}: {{ money(total) }}</strong>
    </div>
  </div>
</template>

