<script setup lang="ts">
import gsap from 'gsap'
import { purchaseDiscount, type LineItem, type PurchaseType } from '~/composables/useDb'

/** Full-page purchase invoice / supplier return. `/purchases/new` creates, `/purchases/:id` edits. */
definePageMeta({ permission: 'purchases_manage' })

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const { purchases, suppliers, products, savePurchase, supplierStats, findByCode } = useDb()
const { money, num } = useFormat()
const { can } = useAuth()
const { printPurchase } = useReceipt()

const isNew = computed(() => route.params.id === 'new')
const editing = computed(() => (isNew.value ? undefined : purchases.get(String(route.params.id))))

const form = reactive<{
  type: PurchaseType
  supplierId: string
  date: string
  items: LineItem[]
  discountType: 'amount' | 'percent'
  discountValue: number | null
  paid: number | null
  notes: string
}>({
  type: 'purchase',
  supplierId: '',
  date: todayISO(),
  items: [],
  discountType: 'amount',
  discountValue: null,
  paid: null,
  notes: '',
})

function reset() {
  const inv = editing.value
  Object.assign(
    form,
    inv
      ? {
          type: inv.type,
          supplierId: inv.supplierId,
          date: inv.date,
          items: inv.items.map((i) => ({ ...i })),
          discountType: inv.discountType ?? 'amount',
          discountValue: inv.discountValue ?? null,
          paid: inv.paid,
          notes: inv.notes ?? '',
        }
      : {
          type: route.query.type === 'return' ? 'return' : 'purchase',
          supplierId: String(route.query.supplier || ''),
          date: todayISO(),
          items: [],
          discountType: 'amount',
          discountValue: null,
          paid: null,
          notes: '',
        },
  )
  error.value = ''
  saved.value = ''
}

const error = ref('')
const saved = ref('')
const supplier = computed(() => suppliers.get(form.supplierId))
const supplierBalance = computed(() => (form.supplierId ? supplierStats(form.supplierId).balance : 0))
const subtotal = computed(() => form.items.reduce((s, l) => s + l.qty * l.price, 0))
const discount = computed(() => purchaseDiscount(subtotal.value, form.discountType, form.discountValue ?? 0))
const total = computed(() => +(subtotal.value - discount.value).toFixed(2))
const paid = computed(() => Math.min(total.value, Math.max(0, form.paid ?? 0)))
const remaining = computed(() => total.value - paid.value)
const itemsCount = computed(() => form.items.reduce((s, l) => s + l.qty, 0))
const isReturn = computed(() => form.type === 'return')

/* ------------------------------------------------ product search (code or name) */
const query = ref('')
const active = ref(0)
const searchInput = ref<HTMLInputElement>()
const results = computed(() => {
  const s = query.value.trim().toLowerCase()
  if (!s) return []
  return products.items.value.filter((p) => p.name.toLowerCase().includes(s) || p.code.toLowerCase().includes(s)).slice(0, 8)
})
watch(query, () => (active.value = 0))

function add(productId: string) {
  const p = products.get(productId)
  if (!p) return
  error.value = ''
  const line = form.items.find((l) => l.productId === p.id)
  if (line) line.qty++
  else form.items.unshift({ productId: p.id, qty: 1, price: p.purchasePrice })
  query.value = ''
  nextTick(() => {
    const qty = document.querySelector<HTMLInputElement>(`[data-qty="${p.id}"]`)
    qty?.focus()
    qty?.select()
    const row = document.querySelector(`[data-line="${p.id}"]`)
    if (row) gsap.fromTo(row, { backgroundColor: 'rgba(32,125,255,0.14)' }, { backgroundColor: 'rgba(32,125,255,0)', duration: 0.9 })
  })
}
function onEnter() {
  const exact = findByCode(query.value)
  if (exact) return add(exact.id)
  const pick = results.value[active.value]
  if (pick) return add(pick.id)
  if (query.value.trim()) error.value = t('sales.codeNotFound', { code: query.value.trim() })
}
const move = (step: number) => results.value.length && (active.value = (active.value + step + results.value.length) % results.value.length)
function onCameraScan(code: string) {
  query.value = code
  onEnter()
}
const refocus = () => nextTick(() => searchInput.value?.focus())

const setQty = (l: LineItem, v: number) => (l.qty = Math.max(1, Math.floor(v) || 1))
const setPrice = (l: LineItem, v: number) => (l.price = Math.max(0, +v || 0))
function removeLine(id: string) {
  form.items = form.items.filter((l) => l.productId !== id)
  refocus()
}

const onResultsEnter = (el: Element, done: () => void) =>
  gsap.fromTo(el, { height: 0, opacity: 0 }, { height: 'auto', opacity: 1, duration: 0.25, ease: 'power2.out', onComplete: done })
const onResultsLeave = (el: Element, done: () => void) => gsap.to(el, { height: 0, opacity: 0, duration: 0.15, onComplete: done })

/* ------------------------------------------------ save */
function validate() {
  if (!form.supplierId) return t('purchases.selectSupplier')
  const items = form.items.filter((i) => i.productId && i.qty > 0)
  if (!items.length) return t('purchases.noItems')
  // A supplier return can't take out more than is on the shelf (after undoing this invoice's previous effect).
  if (isReturn.value) {
    for (const l of items) {
      const p = products.get(l.productId)!
      const prev = editing.value?.items.filter((i) => i.productId === l.productId).reduce((s, i) => s + i.qty, 0) ?? 0
      const available = p.stock + (editing.value ? (editing.value.type === 'return' ? prev : -prev) : 0)
      if (l.qty > available) return t('purchases.insufficientStock', { name: p.name, n: available })
    }
  }
  return ''
}

const busy = ref(false)
async function save(andNew = false) {
  if (busy.value) return
  error.value = validate()
  if (error.value) return
  busy.value = true
  const inv = await savePurchase(
    {
      type: form.type,
      supplierId: form.supplierId,
      date: form.date,
      items: form.items.map((i) => ({ ...i })),
      discountType: form.discountType,
      discountValue: Math.max(0, form.discountValue ?? 0),
      paid: paid.value,
      notes: form.notes.trim(),
    },
    editing.value?.id,
  )
  busy.value = false
  if (!inv) return
  if (andNew) {
    const keepSupplier = form.supplierId
    if (!isNew.value) return navigateTo({ path: '/purchases/new', query: { supplier: keepSupplier } })
    reset()
    form.supplierId = keepSupplier
    saved.value = t('purchases.savedNumber', { n: inv?.number ?? '' })
    refocus()
    return
  }
  navigateTo('/purchases')
}

// Ctrl+S / Cmd+S saves from anywhere on the page.
function onKey(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault()
    save()
  }
}

onMounted(() => {
  reset()
  window.addEventListener('keydown', onKey)
  setTimeout(refocus, 450)
})
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
watch(() => route.fullPath, reset)

const title = computed(() =>
  editing.value
    ? t('purchases.edit', { n: editing.value.number })
    : isReturn.value
      ? t('purchases.newReturn')
      : t('purchases.new'),
)
</script>

<template>
  <div class="page">
    <div v-if="!isNew && !editing" class="card empty-row">
      {{ $t('common.notFound') }} · <NuxtLink to="/purchases">{{ $t('common.back') }}</NuxtLink>
    </div>

    <template v-else>
      <div class="page-head">
        <div>
          <NuxtLink to="/purchases" class="mb-1.5 inline-flex items-center gap-1 text-[13px] text-muted">
            <AppIcon name="lucide:chevron-right" :size="14" class="flip-ltr" />{{ $t('nav.purchases') }}
          </NuxtLink>
          <h1 class="display">{{ title }}</h1>
        </div>
        <div class="toolbar">
          <PrintButton v-if="editing" kind="purchase" :primary="false" @print="(p) => printPurchase(editing!, p)" />
          <div class="segmented" role="radiogroup" :aria-label="$t('purchases.type')">
            <button type="button" role="radio" :aria-checked="!isReturn" :class="{ on: !isReturn }" @click="form.type = 'purchase'">
              {{ $t('purchases.purchase') }}
            </button>
            <button type="button" role="radio" :aria-checked="isReturn" :class="{ on: isReturn }" @click="form.type = 'return'">
              {{ $t('purchases.return') }}
            </button>
          </div>
        </div>
      </div>

      <p v-if="saved" class="ok-box m-0" role="status">{{ saved }}</p>

      <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <!-- ============ Left: supplier, search, lines ============ -->
        <section class="flex min-w-0 flex-col gap-4">
          <!-- Supplier -->
          <div v-reveal class="card flex flex-wrap items-end gap-4 p-5!">
            <label class="field min-w-60 flex-1">
              <span>{{ $t('purchases.supplier') }}</span>
              <select v-model="form.supplierId" class="select" required>
                <option value="" disabled>{{ $t('purchases.selectSupplier') }}</option>
                <option v-for="s in suppliers.items.value" :key="s.id" :value="s.id">{{ s.company }}</option>
              </select>
              <small v-if="!suppliers.items.value.length">
                <NuxtLink v-if="can('suppliers_manage')" to="/suppliers">{{ $t('purchases.addSupplierFirst') }}</NuxtLink>
              </small>
            </label>
            <div v-if="supplier" class="flex items-center gap-6 text-[13px]">
              <div v-if="supplier.phone">
                <div class="text-muted">{{ $t('common.phone') }}</div>
                <div class="mono">{{ supplier.phone }}</div>
              </div>
              <div>
                <div class="text-muted">{{ $t('suppliers.balance') }}</div>
                <NuxtLink :to="`/suppliers/${supplier.id}`" class="font-semibold tabular-nums">{{ money(supplierBalance) }}</NuxtLink>
              </div>
            </div>
          </div>

          <!-- Command bar -->
          <div class="overflow-hidden rounded-2xl border border-line bg-card shadow-float transition focus-within:border-accent/50 focus-within:ring-4 focus-within:ring-accent/10">
            <div class="flex items-center gap-3 px-4">
              <AppIcon name="lucide:search" :size="20" class="shrink-0 text-muted" />
              <input
                ref="searchInput"
                v-model="query"
                class="min-w-0 flex-1 border-0 bg-transparent py-4 text-[16px] text-ink outline-none placeholder:text-faint"
                :placeholder="$t('sales.searchHint')"
                autocomplete="off"
                role="combobox"
                aria-autocomplete="list"
                :aria-expanded="results.length > 0"
                aria-controls="purchase-results"
                @keydown.enter.prevent="onEnter"
                @keydown.down.prevent="move(1)"
                @keydown.up.prevent="move(-1)"
                @keydown.esc="query = ''"
              />
              <ScanButton @scan="onCameraScan" />
              <button v-if="query" type="button" class="icon-btn shrink-0" :aria-label="$t('common.close')" @click="query = ''; refocus()"><AppIcon name="lucide:x" :size="16" /></button>
            </div>
            <Transition :css="false" @enter="onResultsEnter" @leave="onResultsLeave">
              <div v-if="query.trim()" class="overflow-hidden border-t border-line">
                <ul v-if="results.length" id="purchase-results" role="listbox" class="m-0 list-none p-1.5">
                  <li v-for="(p, i) in results" :key="p.id" role="option" :aria-selected="i === active">
                    <button
                      type="button"
                      class="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-start transition-colors"
                      :class="i === active ? 'bg-surface' : 'hover:bg-surface'"
                      @mouseenter="active = i"
                      @click="add(p.id)"
                    >
                      <span class="grid size-9 shrink-0 place-items-center rounded-lg bg-paper text-muted"><AppIcon :name="p.codeType === 'qr' ? 'lucide:qr-code' : 'lucide:barcode'" :size="16" /></span>
                      <span class="min-w-0 flex-1">
                        <span class="block truncate font-medium text-ink">{{ p.name }}</span>
                        <span class="mono block truncate text-xs! text-muted">{{ p.code }}</span>
                      </span>
                      <span class="flex flex-col items-end gap-0.5 text-xs text-muted">
                        <strong class="text-sm text-ink tabular-nums">{{ money(p.purchasePrice) }}</strong>
                        <span class="tabular-nums">{{ $t('products.stock') }}: {{ num(p.stock) }}</span>
                      </span>
                    </button>
                  </li>
                </ul>
                <p v-else class="m-0 px-4 py-5 text-center text-muted">{{ $t('sales.noResults', { q: query.trim() }) }}</p>
              </div>
            </Transition>
          </div>

          <p v-if="error" class="error-box m-0" role="alert">{{ error }}</p>

          <!-- Lines -->
          <div class="rounded-2xl border border-line bg-card">
            <div class="flex items-center justify-between border-b border-line px-5 py-3.5">
              <h2 class="card-heading text-base!">{{ $t('sales.items') }}</h2>
              <span class="badge tabular-nums">{{ num(itemsCount) }}</span>
            </div>

            <div v-if="!form.items.length" class="flex flex-col items-center gap-3 px-6 py-16 text-center">
              <span class="grid size-14 place-items-center rounded-2xl bg-paper text-muted"><AppIcon name="lucide:package" :size="26" /></span>
              <p class="m-0 text-[15px] font-medium">{{ $t('purchases.emptyTitle') }}</p>
              <p class="m-0 max-w-sm text-[13px] text-muted">{{ $t('purchases.emptyHint') }}</p>
            </div>

            <TransitionGroup
              v-else
              tag="ul"
              class="m-0 list-none p-0"
              enter-active-class="transition duration-300 ease-out"
              enter-from-class="opacity-0 -translate-y-1"
              leave-active-class="transition duration-200"
              leave-to-class="opacity-0"
            >
              <li
                v-for="l in form.items"
                :key="l.productId"
                :data-line="l.productId"
                class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 border-b border-line px-5 py-4 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_auto_8.5rem_7rem_auto]"
              >
                <div class="min-w-0">
                  <div class="truncate font-medium">{{ products.get(l.productId)?.name }}</div>
                  <div class="text-xs text-muted tabular-nums">
                    {{ $t('products.stock') }}: {{ num(products.get(l.productId)?.stock ?? 0) }}
                    <template v-if="products.get(l.productId)?.purchasePrice !== l.price">
                      · {{ $t('purchases.lastCost') }} {{ money(products.get(l.productId)?.purchasePrice ?? 0) }}
                    </template>
                  </div>
                </div>

                <!-- Quantity stepper -->
                <div class="flex items-center rounded-lg border border-tool bg-canvas">
                  <button type="button" class="grid size-8 place-items-center text-muted hover:text-ink disabled:opacity-40" :disabled="l.qty <= 1" :aria-label="$t('sales.less')" @click="setQty(l, l.qty - 1)">−</button>
                  <input
                    :data-qty="l.productId"
                    class="w-12 rounded-md border-0 bg-transparent text-center tabular-nums outline-none focus:bg-accent/10 focus:text-accent"
                    type="number"
                    min="1"
                    inputmode="numeric"
                    :value="l.qty"
                    :aria-label="$t('common.qty')"
                    @change="setQty(l, +($event.target as HTMLInputElement).value)"
                    @keydown.enter.prevent="setQty(l, +($event.target as HTMLInputElement).value); refocus()"
                  />
                  <button type="button" class="grid size-8 place-items-center text-muted hover:text-ink" :aria-label="$t('sales.more')" @click="setQty(l, l.qty + 1)">+</button>
                </div>

                <!-- Unit cost -->
                <label class="col-span-1 flex items-center gap-2 sm:col-span-1">
                  <span class="text-xs text-muted sm:sr-only">{{ $t('purchases.cost') }}</span>
                  <input
                    class="input py-1.5! text-end tabular-nums"
                    type="number"
                    min="0"
                    step="0.01"
                    :value="l.price"
                    :aria-label="$t('purchases.cost')"
                    @change="setPrice(l, +($event.target as HTMLInputElement).value)"
                  />
                </label>

                <strong class="text-end tabular-nums">{{ money(l.qty * l.price) }}</strong>
                <button class="icon-btn danger justify-self-end" :aria-label="$t('common.remove')" @click="removeLine(l.productId)"><AppIcon name="lucide:trash-2" :size="15" /></button>
              </li>
            </TransitionGroup>
          </div>
        </section>

        <!-- ============ Right: summary ============ -->
        <aside class="sticky top-21 flex flex-col overflow-hidden rounded-2xl border border-line bg-card">
          <div class="flex flex-col gap-4 p-5">
            <label class="field">
              <span>{{ $t('common.date') }}</span>
              <input v-model="form.date" class="input" type="date" required />
            </label>
            <label class="field">
              <span>{{ $t('common.notes') }}</span>
              <textarea v-model="form.notes" class="input" rows="2" />
            </label>
          </div>

          <div class="mx-5 border-t border-dashed border-tool" aria-hidden="true" />

          <div class="flex flex-col gap-3 p-5">
            <div class="flex items-center justify-between gap-2">
              <span class="text-muted">{{ $t('sales.subtotal') }}</span>
              <span class="tabular-nums">{{ money(subtotal) }}</span>
            </div>

            <!-- Supplier discount: a fixed amount or a percentage -->
            <div class="field">
              <span class="flex items-center justify-between gap-2">
                {{ $t('purchases.supplierDiscount') }}
                <span v-if="discount" class="text-xs font-normal text-success tabular-nums">− {{ money(discount) }}</span>
              </span>
              <div class="flex items-stretch gap-2">
                <input
                  v-model.number="form.discountValue"
                  class="input tabular-nums"
                  type="number"
                  min="0"
                  step="0.01"
                  :max="form.discountType === 'percent' ? 100 : subtotal"
                  placeholder="0"
                  :aria-label="$t('purchases.supplierDiscount')"
                />
                <div class="segmented shrink-0" role="radiogroup" :aria-label="$t('purchases.discountType')">
                  <button type="button" role="radio" :aria-checked="form.discountType === 'amount'" :class="{ on: form.discountType === 'amount' }" @click="form.discountType = 'amount'">
                    {{ $t('purchases.discountAmount') }}
                  </button>
                  <button type="button" role="radio" :aria-checked="form.discountType === 'percent'" :class="{ on: form.discountType === 'percent' }" @click="form.discountType = 'percent'">
                    %
                  </button>
                </div>
              </div>
            </div>

            <div class="flex items-end justify-between gap-2 border-t border-line pt-3">
              <span class="text-muted">{{ $t('common.total') }}</span>
              <strong class="text-[30px] leading-none font-medium tracking-[-0.6px] tabular-nums">{{ money(total) }}</strong>
            </div>

            <label class="field">
              <span>{{ isReturn ? $t('purchases.refunded') : $t('purchases.paid') }}</span>
              <div class="flex items-center gap-2">
                <input v-model.number="form.paid" class="input tabular-nums" type="number" min="0" step="0.01" :max="total" placeholder="0" />
                <button type="button" class="tool shrink-0" @click="form.paid = total">{{ $t('common.all') }}</button>
              </div>
            </label>

            <div
              class="flex items-center justify-between rounded-xl px-4 py-3"
              :class="remaining > 0 ? 'bg-warning/10 text-warning' : 'bg-success/10 text-success'"
            >
              <span class="text-[13px] font-medium">{{ $t('purchases.remaining') }}</span>
              <strong class="text-xl tabular-nums">{{ money(remaining) }}</strong>
            </div>

            <button class="btn mt-2 w-full py-3!" :disabled="!form.items.length || !form.supplierId" aria-keyshortcuts="Control+S" @click="save()">
              {{ $t('common.save') }}
              <kbd class="rounded border border-btn-fg/30 px-1.5 font-mono text-xs leading-5 opacity-80">Ctrl S</kbd>
            </button>
            <button class="tool justify-center" :disabled="!form.items.length || !form.supplierId" @click="save(true)">
              <AppIcon name="lucide:plus" :size="16" />{{ $t('purchases.saveAndNew') }}
            </button>
          </div>
        </aside>
      </div>
    </template>
  </div>
</template>
