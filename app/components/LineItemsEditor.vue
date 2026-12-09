<script setup lang="ts">
import type { LineItem } from '~/composables/useDb'

/** Editable product lines (used by quotations). Products can be added by name or code. */
const props = defineProps<{ priceField: 'purchasePrice' | 'salePrice' }>()
const items = defineModel<LineItem[]>({ required: true })
const { products, findByCode } = useDb()
const { money } = useFormat()
const { t } = useI18n()

/* search by product name or code (a scanner types the exact code) */
const code = ref('')
const codeError = ref('')
const active = ref(0)
const results = computed(() => {
  const s = code.value.trim().toLowerCase()
  if (!s) return []
  return products.items.value.filter((p) => p.name.toLowerCase().includes(s) || p.code.toLowerCase().includes(s)).slice(0, 8)
})
watch(code, () => {
  active.value = 0
  codeError.value = ''
})

function addProduct(productId: string) {
  const p = products.get(productId)
  if (!p) return
  codeError.value = ''
  const i = items.value.findIndex((l) => l.productId === p.id)
  if (i >= 0) patch(i, 'qty', items.value[i]!.qty + 1)
  else items.value = [...items.value.filter((l) => l.productId), { productId: p.id, qty: 1, price: p[props.priceField] }]
  code.value = ''
}

// Enter: an exact code adds straight away, otherwise the highlighted result.
function addByCode() {
  const exact = findByCode(code.value)
  if (exact) return addProduct(exact.id)
  const pick = results.value[active.value]
  if (pick) return addProduct(pick.id)
  if (code.value.trim()) codeError.value = t('sales.codeNotFound', { code: code.value.trim() })
}
const move = (step: number) => results.value.length && (active.value = (active.value + step + results.value.length) % results.value.length)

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
    <div class="overflow-hidden rounded-xl border border-line bg-surface transition focus-within:border-accent/50 focus-within:ring-3 focus-within:ring-accent/15">
      <div class="flex items-center gap-2 py-1.5 ps-3.5 pe-1.5">
        <AppIcon name="lucide:search" class="shrink-0 text-faint" />
        <input
          v-model="code"
          class="min-w-0 flex-1 border-0 bg-transparent py-1.5 leading-5 text-ink outline-none placeholder:text-faint"
          :placeholder="$t('sales.searchHint')"
          autocomplete="off"
          role="combobox"
          aria-autocomplete="list"
          :aria-expanded="results.length > 0"
          @keydown.enter.prevent="addByCode"
          @keydown.down.prevent="move(1)"
          @keydown.up.prevent="move(-1)"
          @keydown.esc.prevent="code = ''"
        />
        <ScanButton @scan="(c) => { code = c; addByCode() }" />
        <button type="button" class="tool shrink-0" @click="addByCode">{{ $t('common.add') }}</button>
      </div>
      <ul v-if="code.trim() && results.length" role="listbox" class="m-0 list-none border-t border-line bg-card p-1.5">
        <li v-for="(p, i) in results" :key="p.id" role="option" :aria-selected="i === active">
          <button
            type="button"
            class="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-start transition-colors"
            :class="i === active ? 'bg-surface' : 'hover:bg-surface'"
            @mouseenter="active = i"
            @click="addProduct(p.id)"
          >
            <span class="min-w-0 flex-1">
              <span class="block truncate font-medium text-ink">{{ p.name }}</span>
              <span class="mono block truncate text-xs! text-muted">{{ p.code }}</span>
            </span>
            <strong class="shrink-0 tabular-nums">{{ money(p[priceField]) }}</strong>
          </button>
        </li>
      </ul>
      <p v-else-if="code.trim()" class="m-0 border-t border-line bg-card px-4 py-3 text-center text-[13px] text-muted">{{ $t('sales.noResults', { q: code.trim() }) }}</p>
    </div>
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

