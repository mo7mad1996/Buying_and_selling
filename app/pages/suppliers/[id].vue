<script setup lang="ts">
import gsap from 'gsap'

definePageMeta({ permission: 'suppliers_manage' })

const { t } = useI18n()
const route = useRoute()
const { can, user } = useAuth()
const { suppliers, products, supplierStats, paySupplier, users } = useDb()
const { money, num, date } = useFormat()

const supplier = computed(() => suppliers.get(String(route.params.id)))
const stats = computed(() => (supplier.value ? supplierStats(supplier.value.id) : null))
const supplied = computed(() => (stats.value ? stats.value.productIds.map((id) => products.get(id)).filter(Boolean) : []))
const tab = ref<'invoices' | 'payments' | 'products'>('invoices')

/* ------------------------------------------------ pay the supplier in cash from my drawer */
const drawer = computed(() => (user.value ? users.get(user.value.id)?.treasury ?? 0 : 0))
const maxPay = computed(() => Math.max(0, Math.min(stats.value?.balance ?? 0, drawer.value)))
const paying = ref(false)
const pay = reactive({ amount: null as number | null, note: '' })
const payError = ref('')
const payOk = ref('')
const amountInput = ref<HTMLInputElement>()
const payPanel = ref<HTMLElement>()

function togglePay() {
  paying.value = !paying.value
  Object.assign(pay, { amount: null, note: '' })
  payError.value = ''
  payOk.value = ''
  if (paying.value)
    nextTick(() => {
      if (payPanel.value) gsap.fromTo(payPanel.value, { height: 0, opacity: 0 }, { height: 'auto', opacity: 1, duration: 0.3, ease: 'power2.out' })
      amountInput.value?.focus()
    })
}

async function submitPay() {
  if (!supplier.value || !user.value) return
  const res = await paySupplier({ supplierId: supplier.value.id, amount: pay.amount ?? 0, userId: user.value.id, note: pay.note.trim() || undefined })
  if (res === 'too-much') return (payError.value = t('suppliers.payTooMuch', { n: money(stats.value?.balance ?? 0) }))
  if (res === 'insufficient') return (payError.value = t('users.moveTooMuch', { n: money(drawer.value) }))
  if (res !== 'ok') return (payError.value = t('users.moveInvalid'))
  payOk.value = t('suppliers.payDone', { n: money(pay.amount ?? 0) })
  paying.value = false
  tab.value = 'payments'
}

/* Renders a page at a time; ListSentinel loads the next when it scrolls into view. */
const invoicesPaged = usePaged(() => stats.value?.invoices ?? [], [() => route.params.id, tab])
const paymentsPaged = usePaged(() => stats.value?.payments ?? [], [() => route.params.id, tab])
const suppliedPaged = usePaged(supplied, [() => route.params.id, tab])
</script>

<template>
  <div class="page">
    <div v-if="!supplier || !stats" class="card empty-row">
      {{ $t('common.notFound') }} · <NuxtLink to="/suppliers">{{ $t('common.back') }}</NuxtLink>
    </div>

    <template v-else>
      <div class="page-head">
        <div>
          <NuxtLink to="/suppliers" class="text-muted mb-1.5 inline-flex items-center gap-1 text-[13px]">{{ $t('nav.suppliers') }}</NuxtLink>
          <h1 class="display">{{ supplier.company }}</h1>
          <p>{{ supplier.contact }} <span v-if="supplier.phone" class="mono">· {{ supplier.phone }}</span></p>
        </div>
        <NuxtLink v-if="can('purchases_manage')" :to="{ path: '/purchases/new', query: { supplier: supplier.id } }" class="btn">
          <AppIcon name="lucide:plus" :size="16" />{{ $t('purchases.new') }}
        </NuxtLink>
      </div>

      <!-- Balance due: the headline number, with the cash payment right beside it -->
      <section v-reveal class="card overflow-hidden p-0!">
        <div class="flex flex-wrap items-end justify-between gap-4 p-6">
          <div>
            <div class="stat-label">{{ $t('suppliers.balance') }}</div>
            <div
              class="mt-2 font-display text-[56px] leading-none font-medium tracking-[-2px] tabular-nums sm:text-[72px] rtl:tracking-normal"
              :class="stats.balance > 0 ? 'text-ink' : 'text-success'"
            >
              {{ money(stats.balance) }}
            </div>
            <div class="mt-2 text-[13px] text-muted">{{ $t('users.availableMine', { n: money(drawer) }) }}</div>
          </div>
          <button class="btn" :disabled="maxPay <= 0" :aria-expanded="paying" @click="togglePay">
            <AppIcon :name="paying ? 'lucide:x' : 'lucide:wallet'" :size="16" />{{ paying ? $t('common.cancel') : $t('suppliers.pay') }}
          </button>
        </div>

        <div v-if="paying" ref="payPanel" class="overflow-hidden border-t border-line bg-surface">
          <form class="grid gap-3 p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end" @submit.prevent="submitPay">
            <label class="field">
              <span>{{ $t('users.amount') }}</span>
              <div class="flex items-center gap-2">
                <AppNumber ref="amountInput" v-model="pay.amount" class="input tabular-nums" min="0.01" step="0.01" :max="maxPay" required />
                <button type="button" class="tool shrink-0" @click="pay.amount = maxPay">{{ $t('common.all') }}</button>
              </div>
            </label>
            <label class="field"><span>{{ $t('common.notes') }}</span><input v-model="pay.note" class="input" /></label>
            <button class="btn" type="submit">{{ $t('suppliers.confirmPay') }}</button>
            <p class="m-0 text-xs text-muted sm:col-span-3">{{ $t('suppliers.payHint') }}</p>
            <p v-if="payError" class="error-box m-0 sm:col-span-3">{{ payError }}</p>
          </form>
        </div>
      </section>
      <p v-if="payOk" class="ok-box m-0" role="status">{{ payOk }}</p>

      <div v-reveal.stagger class="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-4">
        <div class="card tight"><div class="stat-label">{{ $t('suppliers.openingBalance') }}</div><div class="stat-value tabular-nums">{{ money(supplier.openingBalance) }}</div></div>
        <div class="card tight"><div class="stat-label">{{ $t('suppliers.invoicesTotal') }}</div><div class="stat-value tabular-nums">{{ money(stats.bought) }}</div></div>
        <div class="card tight"><div class="stat-label">{{ $t('suppliers.returnsTotal') }}</div><div class="stat-value tabular-nums">{{ money(stats.returned) }}</div></div>
        <div class="card tight"><div class="stat-label">{{ $t('suppliers.paidTotal') }}</div><div class="stat-value tabular-nums">{{ money(stats.paid) }}</div></div>
      </div>

      <div class="segmented">
        <button :class="{ on: tab === 'invoices' }" @click="tab = 'invoices'">{{ $t('suppliers.invoices') }} ({{ stats.invoices.length }})</button>
        <button :class="{ on: tab === 'payments' }" @click="tab = 'payments'">{{ $t('suppliers.payments') }} ({{ stats.payments.length }})</button>
        <button :class="{ on: tab === 'products' }" @click="tab = 'products'">{{ $t('suppliers.products') }} ({{ supplied.length }})</button>
      </div>

      <div v-if="tab === 'invoices'" class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>#</th><th>{{ $t('common.date') }}</th><th>{{ $t('purchases.type') }}</th><th>{{ $t('purchases.items') }}</th>
              <th>{{ $t('common.total') }}</th><th>{{ $t('purchases.paid') }}</th><th>{{ $t('purchases.remaining') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="inv in invoicesPaged.rows.value" :key="inv.id">
              <td class="mono">{{ inv.number }}</td>
              <td>{{ date(inv.date) }}</td>
              <td><span class="badge" :class="inv.type === 'purchase' ? 'blue' : 'amber'">{{ $t(`purchases.${inv.type}`) }}</span></td>
              <td class="tabular-nums">{{ num(inv.items.length) }}</td>
              <td class="tabular-nums">{{ money(inv.total) }}</td>
              <td class="tabular-nums">{{ money(inv.paid) }}</td>
              <td class="tabular-nums">{{ money(inv.total - inv.paid) }}</td>
            </tr>
            <tr v-if="!stats.invoices.length"><td colspan="7" class="empty-row">{{ $t('common.noData') }}</td></tr>
          </tbody>
        </table>
        <ListSentinel :paged="invoicesPaged" />
      </div>

      <div v-else-if="tab === 'payments'" class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>{{ $t('common.date') }}</th>
              <th>{{ $t('users.amount') }}</th>
              <th>{{ $t('suppliers.paidBy') }}</th>
              <th>{{ $t('common.notes') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in paymentsPaged.rows.value" :key="p.id">
              <td>{{ date(p.date) }}</td>
              <td class="tabular-nums"><strong>{{ money(p.amount) }}</strong></td>
              <td>{{ users.get(p.userId)?.name ?? '-' }}</td>
              <td class="text-muted">{{ p.note || '-' }}</td>
            </tr>
            <tr v-if="!stats.payments.length"><td colspan="4" class="empty-row">{{ $t('common.noData') }}</td></tr>
          </tbody>
        </table>
        <ListSentinel :paged="paymentsPaged" />
      </div>

      <div v-else class="table-wrap">
        <table class="data-table">
          <thead><tr><th>{{ $t('products.name') }}</th><th>{{ $t('products.stock') }}</th><th>{{ $t('products.purchasePrice') }}</th><th>{{ $t('products.salePrice') }}</th></tr></thead>
          <tbody>
            <tr v-for="p in suppliedPaged.rows.value" :key="p!.id">
              <td><NuxtLink :to="`/products/${p!.id}`">{{ p!.name }}</NuxtLink></td>
              <td class="tabular-nums">{{ num(p!.stock) }}</td>
              <td class="tabular-nums">{{ money(p!.purchasePrice) }}</td>
              <td class="tabular-nums">{{ money(p!.salePrice) }}</td>
            </tr>
            <tr v-if="!supplied.length"><td colspan="4" class="empty-row">{{ $t('common.noData') }}</td></tr>
          </tbody>
        </table>
        <ListSentinel :paged="suppliedPaged" />
      </div>
    </template>
  </div>
</template>

