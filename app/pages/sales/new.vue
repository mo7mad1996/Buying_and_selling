<script setup lang="ts">
import gsap from 'gsap'
import { PAYMENT_METHODS, WALK_IN_ID, type LineItem, type PaymentMethod, type Quote, type Sale } from '~/composables/useDb'

definePageMeta({ permission: 'sales_create' })

const { t } = useI18n()
const { user, can } = useAuth()
const { products, customers, createSale, findByCode, quotes } = useDb()
const { money, num } = useFormat()
const { autoPrint, printReceipt } = useReceipt()

const customerId = ref(WALK_IN_ID)
const paymentMethod = ref<PaymentMethod>('cash')
const discount = ref(0)
const cart = ref<LineItem[]>([])
const query = ref('')
const error = ref('')
// The last saved invoice, shown briefly in a toast while the next one starts.
const lastSale = ref<Sale | null>(null)
let toastTimer: number | undefined
const searchInput = ref<HTMLInputElement>()

/* ------------------------------------------------ search: nothing shows until the user types */
const active = ref(0)
const results = computed(() => {
  const s = query.value.trim().toLowerCase()
  if (!s) return []
  return products.items.value.filter((p) => p.name.toLowerCase().includes(s) || p.code.toLowerCase().includes(s)).slice(0, 8)
})
watch(query, () => (active.value = 0))

const inCart = (id: string) => cart.value.find((l) => l.productId === id)?.qty ?? 0

function add(productId: string) {
  const p = products.get(productId)
  if (!p) return
  error.value = ''
  const line = cart.value.find((l) => l.productId === p.id)
  if (line) line.qty++
  else cart.value.unshift({ productId: p.id, qty: 1, price: p.salePrice })
  query.value = ''
  focusQty(p.id)
  nextTick(() => {
    const row = document.querySelector(`[data-line="${p.id}"]`)
    if (row) gsap.fromTo(row, { backgroundColor: 'rgba(32,125,255,0.14)' }, { backgroundColor: 'rgba(32,125,255,0)', duration: 0.9 })
  })
}

// Enter: an exact code (scanner) adds straight away; otherwise the highlighted result.
function onEnter() {
  const exact = findByCode(query.value)
  if (exact) return add(exact.id)
  const pick = results.value[active.value]
  if (pick) return add(pick.id)
  if (query.value.trim()) error.value = t('sales.codeNotFound', { code: query.value.trim() })
}

// Phone camera: a scanned code behaves exactly like a code typed by a scanner.
function onCameraScan(code: string) {
  query.value = code
  onEnter()
}
function move(step: number) {
  if (!results.value.length) return
  active.value = (active.value + step + results.value.length) % results.value.length
}

// "/" focuses the search from anywhere on the page, like most command bars.
// F5 completes the sale, and confirms the payment on the next press.
// On this screen it replaces the browser's reload so a sale in progress is never lost.
const isCheckoutKey = (e: KeyboardEvent) => e.key === 'F5'

function onGlobalKey(e: KeyboardEvent) {
  if (isCheckoutKey(e) && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault()
    if (paying.value) return confirmPayment()
    if (cart.value.length) checkout()
    return
  }
  const typing = (e.target as HTMLElement)?.closest('input, textarea, select')
  if (e.key === '/' && !typing) {
    e.preventDefault()
    searchInput.value?.focus()
  }
}
// Keep the cursor in the search so a QR/barcode scanner can type into it at any time.
// The page transition runs first, so focus once it has settled.
const refocus = () => nextTick(() => searchInput.value?.focus({ preventScroll: true }))
// Opened from a quotation (?quote=id): start with its items and agreed prices.
const route = useRoute()
const router = useRouter()
const fromQuote = ref<Quote | null>(null)
function loadQuote(id: string) {
  const q = quotes.get(id)
  if (!q) return
  fromQuote.value = q
  cart.value = q.items.map((l) => ({ ...l }))
  discount.value = q.discount
}
function dropQuote() {
  fromQuote.value = null
  cart.value = []
  discount.value = 0
  refocus()
}

onMounted(() => {
  window.addEventListener('keydown', onGlobalKey)
  if (route.query.quote) {
    loadQuote(String(route.query.quote))
    router.replace({ query: {} })
  }
  setTimeout(refocus, 450)
})
onBeforeUnmount(() => window.removeEventListener('keydown', onGlobalKey))

const onResultsEnter = (el: Element, done: () => void) =>
  gsap.fromTo(el, { height: 0, opacity: 0 }, { height: 'auto', opacity: 1, duration: 0.25, ease: 'power2.out', onComplete: done })
const onResultsLeave = (el: Element, done: () => void) => gsap.to(el, { height: 0, opacity: 0, duration: 0.15, onComplete: done })

/* ------------------------------------------------ cart */
const subtotal = computed(() => cart.value.reduce((s, l) => s + l.qty * l.price, 0))
const total = computed(() => Math.max(0, subtotal.value - (discount.value || 0)))
const itemsCount = computed(() => cart.value.reduce((s, l) => s + l.qty, 0))

// Any quantity can be sold, even beyond what is in stock (stock may go negative).
function setQty(l: LineItem, qty: number) {
  l.qty = Math.max(1, Math.floor(qty) || 1)
}
// After choosing a product the cursor goes to its quantity, already selected, ready to type over.
function focusQty(id: string) {
  nextTick(() => {
    const input = document.querySelector<HTMLInputElement>(`[data-qty="${id}"]`)
    if (!input) return refocus()
    input.focus({ preventScroll: false })
    input.select()
  })
}

// Enter in a quantity saves it and hands the cursor back to the search for the next item.
function confirmQty(l: LineItem, e: Event) {
  setQty(l, +(e.target as HTMLInputElement).value)
  refocus()
}

function removeLine(id: string) {
  cart.value = cart.value.filter((l) => l.productId !== id)
  refocus()
}

/* ------------------------------------------------ payment step */
const paying = ref(false)
const received = ref<number | null>(null)
const receivedInput = ref<HTMLInputElement>()
const isCash = computed(() => paymentMethod.value === 'cash')
const change = computed(() => Math.max(0, (received.value ?? 0) - total.value))
const short = computed(() => isCash.value && (received.value ?? 0) < total.value)

// Credit sale to a registered customer: they may pay part now; the rest goes on their balance.
const paidNow = ref<number | null>(null)
const paidNowClamped = computed(() => Math.min(total.value, Math.max(0, paidNow.value ?? 0)))
const onAccount = computed(() => total.value - paidNowClamped.value)

function checkout() {
  error.value = ''
  if (!cart.value.length) return (error.value = t('sales.emptyCart'))
  received.value = null
  paidNow.value = null
  paying.value = true
  if (isCash.value) setTimeout(() => receivedInput.value?.focus(), 380)
}

// Only credit sales ask for a customer; every other sale goes to the walk-in customer.
const creditCustomers = computed(() => customers.items.value.filter((c) => c.id !== WALK_IN_ID))
const customerSelect = ref<HTMLSelectElement>()
const creditBlocked = computed(() => paymentMethod.value === 'credit' && (!customerId.value || customerId.value === WALK_IN_ID))
const canConfirm = computed(() => !short.value && !creditBlocked.value)

function pickMethod(m: PaymentMethod) {
  paymentMethod.value = m
  if (m === 'credit') {
    customerId.value = ''
    nextTick(() => customerSelect.value?.focus())
  } else {
    customerId.value = WALK_IN_ID
    if (m === 'cash') nextTick(() => receivedInput.value?.focus())
  }
}

// One sale at a time: a double F5 or double click must not sell twice.
const submitting = ref(false)
async function confirmPayment() {
  if (!canConfirm.value || submitting.value) return
  submitting.value = true
  const sale = await createSale({
    customerId: customerId.value,
    paymentMethod: paymentMethod.value,
    items: cart.value.map((l) => ({ ...l })),
    discount: Math.min(discount.value || 0, subtotal.value),
    ...(isCash.value ? { received: received.value ?? total.value, change: change.value } : {}),
    ...(paymentMethod.value === 'credit' ? { paid: paidNowClamped.value } : {}),
    // The server marks the quotation as accepted and links it to this sale.
    quoteId: fromQuote.value?.id,
  })
  submitting.value = false
  if (!sale) return
  fromQuote.value = null
  paying.value = false
  // Straight on to a fresh invoice: no confirmation screen to dismiss.
  cart.value = []
  discount.value = 0
  received.value = null
  customerId.value = WALK_IN_ID
  paymentMethod.value = 'cash'
  error.value = ''
  setTimeout(refocus, 250)

  lastSale.value = sale
  // Receipt printer on this device: print the invoice straight away.
  if (autoPrint.value) printReceipt(sale, () => setTimeout(refocus, 50))
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => (lastSale.value = null), 4000)
}
onBeforeUnmount(() => window.clearTimeout(toastTimer))

const customerLabel = (id: string) => (id === WALK_IN_ID ? t('sales.walkIn') : customers.get(id)?.name ?? '-')
</script>

<template>
  <div class="page">
    <div class="page-head">
      <div>
        <h1 class="display">{{ $t('sales.newTitle') }}</h1>
        <p>{{ $t('sales.newSubtitle') }}</p>
      </div>
      <span v-if="can('treasury_view')" class="badge">
        <AppIcon name="lucide:wallet" :size="13" />{{ $t('dashboard.treasury') }}: {{ money(user?.treasury ?? 0) }}
      </span>
    </div>

    <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <!-- ============ Left: search and invoice lines ============ -->
      <section class="flex min-w-0 flex-col gap-4">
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
              autofocus
              role="combobox"
              aria-autocomplete="list"
              :aria-expanded="results.length > 0"
              aria-controls="sale-results"
              @keydown.enter.prevent="onEnter"
              @keydown.down.prevent="move(1)"
              @keydown.up.prevent="move(-1)"
              @keydown.esc="query = ''"
            />
            <ScanButton @scan="onCameraScan" />
            <kbd v-if="!query" class="hidden shrink-0 rounded-md border border-line bg-surface px-1.5 py-0.5 font-mono text-xs text-muted sm:inline">/</kbd>
            <button v-else type="button" class="icon-btn shrink-0" :aria-label="$t('common.close')" @click="query = ''; refocus()"><AppIcon name="lucide:x" :size="16" /></button>
          </div>

          <Transition :css="false" @enter="onResultsEnter" @leave="onResultsLeave">
            <div v-if="query.trim()" class="overflow-hidden border-t border-line">
              <ul v-if="results.length" id="sale-results" role="listbox" class="m-0 list-none p-1.5">
                <li v-for="(p, i) in results" :key="p.id" role="option" :aria-selected="i === active">
                  <button
                    type="button"
                    class="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-start transition-colors disabled:opacity-45"
                    :class="i === active ? 'bg-surface' : 'hover:bg-surface'"
                    @mouseenter="active = i"
                    @click="add(p.id)"
                  >
                    <span class="grid size-9 shrink-0 place-items-center rounded-lg bg-paper text-muted"><AppIcon :name="p.codeType === 'qr' ? 'lucide:qr-code' : 'lucide:barcode'" :size="16" /></span>
                    <span class="min-w-0 flex-1">
                      <span class="block truncate font-medium text-ink">{{ p.name }}</span>
                      <span class="mono block truncate text-xs! text-muted">{{ p.code }}</span>
                    </span>
                    <strong class="shrink-0 tabular-nums">{{ money(p.salePrice) }}</strong>
                  </button>
                </li>
              </ul>
              <p v-else class="m-0 px-4 py-5 text-center text-muted">{{ $t('sales.noResults', { q: query.trim() }) }}</p>
            </div>
          </Transition>
        </div>

        <p v-if="error" class="error-box m-0" role="alert">{{ error }}</p>

        <div v-if="fromQuote" class="flex items-center justify-between gap-3 rounded-xl border border-accent/30 bg-accent/5 px-4 py-2.5 text-[13px]">
          <span class="flex items-center gap-2">
            <AppIcon name="lucide:file-check-2" :size="16" class="text-accent" />
            {{ $t('quotes.fromQuote', { n: fromQuote.number, name: fromQuote.customerName }) }}
          </span>
          <button type="button" class="icon-btn size-7!" :aria-label="$t('common.remove')" @click="dropQuote"><AppIcon name="lucide:x" :size="14" /></button>
        </div>

        <!-- Invoice lines -->
        <div class="rounded-2xl border border-line bg-card">
          <div class="flex items-center justify-between border-b border-line px-5 py-3.5">
            <h2 class="card-heading text-base!">{{ $t('sales.items') }}</h2>
            <span class="badge tabular-nums">{{ num(itemsCount) }}</span>
          </div>

          <!-- Empty: a calm prompt instead of a product wall -->
          <div v-if="!cart.length" class="flex flex-col items-center gap-3 px-6 py-16 text-center">
            <span class="grid size-14 place-items-center rounded-2xl bg-paper text-muted"><AppIcon name="lucide:qr-code" :size="26" /></span>
            <p class="m-0 text-[15px] font-medium">{{ $t('sales.emptyTitle') }}</p>
            <p class="m-0 max-w-sm text-[13px] text-muted">{{ $t('sales.emptyHint') }}</p>
          </div>

          <TransitionGroup v-else tag="ul" class="m-0 list-none p-0" move-class="transition-transform duration-300" enter-active-class="transition duration-300 ease-out" enter-from-class="opacity-0 -translate-y-1" leave-active-class="transition duration-200 absolute" leave-to-class="opacity-0">
            <li
              v-for="l in cart"
              :key="l.productId"
              :data-line="l.productId"
              class="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-5 py-3.5 last:border-b-0 sm:flex-nowrap"
            >
              <div class="min-w-0 flex-1 basis-full sm:basis-auto">
                <div class="truncate font-medium">{{ products.get(l.productId)?.name }}</div>
                <div class="text-xs text-muted tabular-nums">{{ money(l.price) }}</div>
              </div>
              <!-- Stepper -->
              <div class="flex items-center rounded-lg border border-tool bg-canvas">
                <button type="button" class="grid size-8 place-items-center text-muted hover:text-ink disabled:opacity-40" :disabled="l.qty <= 1" :aria-label="$t('sales.less')" @click="setQty(l, l.qty - 1); refocus()">−</button>
                <input
                  :data-qty="l.productId"
                  class="w-12 rounded-md border-0 bg-transparent text-center tabular-nums outline-none focus:bg-accent/10 focus:text-accent"
                  type="number"
                  min="1"
                  inputmode="numeric"
                  :value="l.qty"
                  :aria-label="$t('common.qty')"
                  @change="setQty(l, +($event.target as HTMLInputElement).value)"
                  @keydown.enter.prevent="confirmQty(l, $event)"
                  @keydown.esc.prevent="refocus()"
                />
                <button type="button" class="grid size-8 place-items-center text-muted hover:text-ink disabled:opacity-40" :aria-label="$t('sales.more')" @click="setQty(l, l.qty + 1); refocus()">+</button>
              </div>
              <strong class="ms-auto min-w-24 text-end tabular-nums sm:ms-0">{{ money(l.qty * l.price) }}</strong>
              <button class="icon-btn danger" :aria-label="$t('common.remove')" @click="removeLine(l.productId)"><AppIcon name="lucide:trash-2" :size="15" /></button>
            </li>
          </TransitionGroup>
        </div>
      </section>

      <!-- ============ Right: checkout ticket ============ -->
      <aside class="sticky top-21 flex flex-col overflow-hidden rounded-2xl border border-line bg-card">

        <div class="flex flex-col gap-2.5 p-5">
          <div class="flex items-center justify-between gap-2">
            <span class="text-muted">{{ $t('sales.subtotal') }}</span><span class="tabular-nums">{{ money(subtotal) }}</span>
          </div>
          <div class="flex items-center justify-between gap-2">
            <span class="text-muted">{{ $t('sales.discount') }}</span>
            <input v-model.number="discount" class="input w-30 px-2! py-1.5! text-end tabular-nums" type="number" min="0" step="0.01" :max="subtotal" />
          </div>
          <div class="mt-2 flex items-end justify-between gap-2 border-t border-line pt-4">
            <span class="text-muted">{{ $t('common.total') }}</span>
            <strong class="text-[30px] leading-none font-medium tracking-[-0.6px] tabular-nums">{{ money(total) }}</strong>
          </div>
          <button class="btn mt-3 w-full py-3!" :disabled="!cart.length" aria-keyshortcuts="F5" @click="checkout">
            {{ $t('sales.checkout') }}
            <kbd class="rounded border border-btn-fg/30 px-1.5 font-mono text-xs leading-5 opacity-80">F5</kbd>
          </button>
        </div>
      </aside>
    </div>

    <!-- Payment step -->
    <UiModal v-model="paying" :title="$t('sales.payTitle')" width="440px">
      <form id="pay-form" class="flex flex-col gap-5" @submit.prevent="confirmPayment">
        <div class="flex flex-col items-center gap-1 text-center">
          <span class="text-[13px] text-muted">{{ $t('sales.amountDue') }}</span>
          <strong class="text-[40px] leading-none font-medium tracking-[-1px] tabular-nums">{{ money(total) }}</strong>
        </div>

        <div class="field">
          <span>{{ $t('sales.payment') }}</span>
          <div class="grid grid-cols-2 gap-1.5 [&_.tool]:justify-center" role="radiogroup" :aria-label="$t('sales.payment')">
            <button
              v-for="m in PAYMENT_METHODS"
              :key="m"
              type="button"
              role="radio"
              :aria-checked="paymentMethod === m"
              class="tool"
              :class="{ on: paymentMethod === m }"
              @click="pickMethod(m)"
            >
              {{ $t(`sales.methods.${m}`) }}
            </button>
          </div>
        </div>

        <template v-if="isCash">
          <label class="field">
            <span>{{ $t('sales.received') }}</span>
            <input
              ref="receivedInput"
              v-model.number="received"
              class="input py-3! text-center text-xl! tabular-nums"
              type="number"
              inputmode="decimal"
              min="0"
              step="0.01"
              :placeholder="String(total)"
            />
          </label>
          <div class="flex items-center justify-between rounded-xl px-4 py-3.5 transition-colors" :class="short ? 'bg-danger/10 text-danger' : 'bg-success/10 text-success'">
            <span class="text-[13px] font-medium">{{ short ? $t('sales.stillDue') : $t('sales.change') }}</span>
            <strong class="text-2xl tabular-nums">{{ money(short ? total - (received ?? 0) : change) }}</strong>
          </div>
        </template>

        <template v-else-if="paymentMethod === 'credit'">
          <label class="field">
            <span>{{ $t('sales.customer') }}</span>
            <select ref="customerSelect" v-model="customerId" class="select" required>
              <option value="" disabled>{{ $t('sales.chooseCustomer') }}</option>
              <option v-for="c in creditCustomers" :key="c.id" :value="c.id">{{ c.name }}<template v-if="c.phone"> · {{ c.phone }}</template></option>
            </select>
            <small v-if="!creditCustomers.length">
              {{ $t('sales.noCreditCustomers') }}
              <NuxtLink v-if="can('customers_create')" to="/customers">{{ $t('customers.new') }}</NuxtLink>
            </small>
          </label>
          <template v-if="!creditBlocked">
            <label class="field">
              <span>{{ $t('sales.paidNow') }}</span>
              <div class="flex items-center gap-2">
                <input
                  v-model.number="paidNow"
                  class="input tabular-nums"
                  type="number"
                  inputmode="decimal"
                  min="0"
                  step="0.01"
                  :max="total"
                  placeholder="0"
                />
                <button type="button" class="tool shrink-0" @click="paidNow = total">{{ $t('common.all') }}</button>
              </div>
              <small>{{ $t('sales.paidNowHint') }}</small>
            </label>
            <div class="flex items-center justify-between rounded-xl bg-warning/10 px-4 py-3.5 text-warning">
              <span class="text-[13px] font-medium">{{ $t('sales.onAccount', { name: customerLabel(customerId) }) }}</span>
              <strong class="text-2xl tabular-nums">{{ money(onAccount) }}</strong>
            </div>
          </template>
        </template>
        <p v-else class="paper m-0 text-[13px]">{{ $t('sales.exactNote') }}</p>
      </form>
      <template #footer="{ close }">
        <button class="tool" type="button" @click="close">{{ $t('common.back') }}</button>
        <button class="btn" type="submit" form="pay-form" :disabled="!canConfirm || submitting">
          {{ $t('sales.confirmPay') }}
          <kbd class="rounded border border-btn-fg/30 px-1.5 font-mono text-xs leading-5 opacity-80">F5</kbd>
        </button>
      </template>
    </UiModal>

    <!-- Saved toast: informative only, never blocks the next sale -->
    <Transition
      enter-active-class="transition duration-300 ease-out"
      enter-from-class="translate-y-3 opacity-0"
      leave-active-class="transition duration-200 ease-in"
      leave-to-class="translate-y-2 opacity-0"
    >
      <div
        v-if="lastSale"
        role="status"
        class="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-full bg-btn py-2 ps-2 pe-4 text-btn-fg shadow-overlay"
      >
        <span class="grid size-7 place-items-center rounded-full bg-success text-white"><AppIcon name="lucide:shield" :size="14" /></span>
        <span class="text-[13px]">{{ $t('sales.saved', { n: lastSale.number }) }} · <strong class="tabular-nums">{{ money(lastSale.total) }}</strong></span>
        <span v-if="lastSale.change" class="text-[13px] opacity-80">· {{ $t('sales.change') }} <strong class="tabular-nums">{{ money(lastSale.change) }}</strong></span>
      </div>
    </Transition>
  </div>
</template>
