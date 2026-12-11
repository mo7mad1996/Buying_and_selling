<script setup lang="ts">
import { Autocomplete, AutocompleteContent, AutocompleteEmpty, AutocompleteInput, AutocompleteItem, AutocompleteList } from '@ui-sdk/vue/autocomplete'
import type { AutocompleteValueChangeDetails } from '@ui-sdk/core/autocomplete'
import type { Product } from '~/composables/useDb'

const props = withDefaults(
  defineProps<{
    price?: 'salePrice' | 'purchasePrice'
    supplierId?: string
    count?: (id: string) => number
    showStock?: boolean
    size?: 'lg' | 'sm'
    autofocus?: boolean
    addButton?: boolean
  }>(),
  { price: 'salePrice', size: 'lg' },
)
const emit = defineEmits<{ pick: [id: string]; missing: [code: string] }>()

const { products, findByCode, supplierStats, suppliers } = useDb()
const { money, num } = useFormat()

const query = ref('')
const open = ref(false)
const input = ref<HTMLInputElement>()

const supplierIds = computed(() => new Set(props.supplierId ? supplierStats(props.supplierId).productIds : []))
const supplierName = computed(() => (props.supplierId ? suppliers.get(props.supplierId)?.company : ''))
const fromSupplier = (p: Product) => supplierIds.value.has(p.id)

// Typing searches every product, the supplier's first. An empty field lists the supplier's products.
const results = computed(() => {
  const s = query.value.trim().toLowerCase()
  if (!s) {
    if (!props.supplierId) return []
    return products.items.value.filter(fromSupplier).sort((a, b) => a.name.localeCompare(b.name))
  }
  return products.items.value
    .filter((p) => p.name.toLowerCase().includes(s) || p.code.toLowerCase().includes(s))
    .sort((a, b) => +fromSupplier(b) - +fromSupplier(a))
    .slice(0, 8)
})
const browsing = computed(() => !query.value.trim() && results.value.length > 0)

function pick(id: string) {
  query.value = ''
  open.value = false
  emit('pick', id)
}

// Enter with nothing highlighted: an exact code (scanner) adds straight away, anything else is missing.
function submit(code = query.value) {
  const exact = findByCode(code)
  if (exact) return pick(exact.id)
  if (code.trim()) emit('missing', code.trim())
}

// Suggestion values are product ids, so choosing one adds it instead of writing the id into the field.
// A scanner types the whole code then Enter, so an exact code wins over whatever is highlighted.
function onValueChange(value: string, details: AutocompleteValueChangeDetails) {
  if (details.reason === 'item-press') {
    details.cancel()
    return pick(findByCode(query.value)?.id ?? details.item?.value ?? value)
  }
  if (details.reason === 'list-navigation') return details.cancel()
  query.value = value
}

function onOpenChange(next: boolean, details: { cancel: () => void }) {
  if (next && !query.value.trim() && !results.value.length) return details.cancel()
  open.value = next
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'ArrowDown' && !open.value && browsing.value) {
    e.preventDefault()
    open.value = true
  } else if (e.key === 'Escape' && !open.value) query.value = ''
}

defineExpose({
  focus: (opts?: FocusOptions) => input.value?.focus(opts),
  clear: () => (query.value = ''),
})
</script>

<template>
  <Autocomplete
    v-model:open="open"
    :value="query"
    :filter="false"
    auto-highlight
    loop
    :modal="false"
    @value-change="onValueChange"
    @open-change="onOpenChange"
    @submit="(_v: string, d: { event?: Event }) => { d.event?.preventDefault(); submit() }"
  >
    <div class="product-search" :data-size="size">
      <AppIcon name="lucide:search" :size="size === 'lg' ? 20 : 16" class="shrink-0 text-muted" />
      <AutocompleteInput
        :ref="(c: any) => (input = c?.$el ?? c)"
        class="product-search-input"
        :placeholder="$t('sales.searchHint')"
        :aria-label="$t('sales.searchHint')"
        autocomplete="off"
        :autofocus="autofocus"
        @keydown="onKeydown"
      />
      <ScanButton @scan="submit" />
      <kbd v-if="!query && supplierId && supplierIds.size" class="product-search-kbd" :title="$t('products.supplierItems', { name: supplierName })">↓</kbd>
      <kbd v-else-if="!query && size === 'lg'" class="product-search-kbd">/</kbd>
      <button v-else-if="query" type="button" class="icon-btn shrink-0" :aria-label="$t('common.close')" @click="query = ''; input?.focus()">
        <AppIcon name="lucide:x" :size="16" />
      </button>
      <button v-if="addButton" type="button" class="tool shrink-0" @click="submit()">{{ $t('common.add') }}</button>
    </div>

    <AutocompleteContent class="sale-results">
      <p v-if="browsing" class="m-0 flex items-center gap-1.5 px-3 pt-1.5 pb-2 text-xs text-muted">
        <AppIcon name="lucide:truck" :size="13" />{{ $t('products.supplierItems', { name: supplierName }) }}
      </p>
      <AutocompleteEmpty class="px-4 py-5 text-center text-muted">{{ $t('sales.noResults', { q: query.trim() }) }}</AutocompleteEmpty>
      <AutocompleteList>
        <AutocompleteItem v-for="p in results" :key="p.id" :value="p.id" :label="p.name" class="sale-result">
          <span class="grid size-9 shrink-0 place-items-center rounded-lg bg-paper text-muted">
            <AppIcon :name="p.codeType === 'qr' ? 'lucide:qr-code' : 'lucide:barcode'" :size="16" />
          </span>
          <span class="min-w-0 flex-1">
            <span class="block truncate font-medium text-ink">{{ p.name }}</span>
            <span class="mono block truncate text-xs! text-muted">{{ p.code }}</span>
          </span>
          <AppIcon v-if="supplierId && !browsing && fromSupplier(p)" name="lucide:truck" :size="14" class="shrink-0 text-accent" :aria-label="supplierName" />
          <span v-if="count?.(p.id)" class="badge blue tabular-nums">× {{ num(count(p.id)) }}</span>
          <span class="flex shrink-0 flex-col items-end gap-0.5 text-xs text-muted">
            <strong class="text-sm text-ink tabular-nums">{{ money(p[price]) }}</strong>
            <span v-if="showStock" class="tabular-nums">{{ $t('products.stock') }}: {{ num(p.stock) }}</span>
          </span>
        </AutocompleteItem>
      </AutocompleteList>
    </AutocompleteContent>
  </Autocomplete>
</template>
