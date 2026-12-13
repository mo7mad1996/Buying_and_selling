<script setup lang="ts">
import gsap from 'gsap'
import { WALK_IN_ID } from '~/composables/useDb'

definePageMeta({ permission: 'customers_view' })

const { t } = useI18n()
const route = useRoute()
const { can, user } = useAuth()
const { customers, customerStats, payCustomer, saleDue, users } = useDb()
const { money, num, date, dateTime } = useFormat()
const { printReceipt } = useReceipt()
const { exportPdf } = useCustomerStatement()

// PDF statement of invoices and payments.
const exporting = ref(false)
const exportError = ref('')
async function onExport() {
  if (!customer.value || exporting.value) return
  exporting.value = true
  exportError.value = ''
  try {
    await exportPdf(customer.value)
  } catch {
    exportError.value = t('customers.exportFailed')
  } finally {
    exporting.value = false
  }
}

const customer = computed(() => customers.get(String(route.params.id)))
const isWalkIn = computed(() => customer.value?.id === WALK_IN_ID)
const stats = computed(() => (customer.value ? customerStats(customer.value.id) : null))
const name = computed(() => (isWalkIn.value ? t('sales.walkIn') : customer.value?.name ?? ''))
const overLimit = computed(() => !!customer.value?.creditLimit && (stats.value?.balance ?? 0) > customer.value.creditLimit)

const tab = ref<'invoices' | 'payments'>('invoices')

/* ------------------------------------------------ pay an amount towards the balance */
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
  if (!customer.value || !can('customers_pay')) return
  const res = await payCustomer({ customerId: customer.value.id, amount: pay.amount ?? 0, userId: user.value!.id, note: pay.note.trim() || undefined })
  if (res === 'too-much') return (payError.value = t('customers.payTooMuch', { n: money(stats.value?.balance ?? 0) }))
  if (res !== 'ok') return (payError.value = t('users.moveInvalid'))
  payOk.value = t('customers.payDone', { n: money(pay.amount ?? 0) })
  paying.value = false
  tab.value = 'payments'
}

/* Renders a page at a time; ListSentinel loads the next when it scrolls into view. */
const invoicesPaged = usePaged(() => stats.value?.invoices ?? [], [() => route.params.id, tab])
const paymentsPaged = usePaged(() => stats.value?.payments ?? [], [() => route.params.id, tab])
</script>

<template>
  <div class="page">
    <div v-if="!customer || !stats" class="card empty-row">
      {{ $t('common.notFound') }} · <NuxtLink to="/customers">{{ $t('common.back') }}</NuxtLink>
    </div>

    <template v-else>
      <div class="page-head">
        <div>
          <NuxtLink to="/customers" class="mb-1.5 inline-flex items-center gap-1 text-[13px] text-muted">
            <AppIcon name="lucide:chevron-right" :size="14" class="flip-ltr" />{{ $t('nav.customers') }}
          </NuxtLink>
          <h1 class="display">{{ name }}</h1>
          <p class="flex flex-wrap items-center gap-x-3">
            <span v-if="customer.phone" class="mono">{{ customer.phone }}</span>
            <span v-if="customer.address">{{ customer.address }}</span>
          </p>
        </div>
        <button v-if="!isWalkIn" class="tool" :disabled="exporting" @click="onExport">
          <span v-if="exporting" class="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />
          <AppIcon v-else name="lucide:download" :size="16" />
          {{ exporting ? $t('customers.exporting') : $t('customers.exportPdf') }}
        </button>
      </div>
      <p v-if="exportError" class="error-box m-0" role="alert">{{ exportError }}</p>

      <!-- Balance: the headline number, with the pay action right beside it -->
      <section v-if="!isWalkIn" v-reveal class="card overflow-hidden p-0!">
        <div class="flex flex-wrap items-end justify-between gap-4 p-6">
          <div>
            <div class="stat-label">{{ $t('customers.balance') }}</div>
            <div
              class="mt-2 font-display text-[56px] leading-none font-medium tracking-[-2px] tabular-nums sm:text-[72px] rtl:tracking-normal"
              :class="overLimit ? 'text-danger' : stats.balance > 0 ? 'text-ink' : 'text-success'"
            >
              {{ money(stats.balance) }}
            </div>
            <div v-if="customer.creditLimit" class="mt-2 text-[13px]" :class="overLimit ? 'text-danger' : 'text-muted'">
              {{ $t('customers.creditLimit') }}: {{ money(customer.creditLimit) }}
            </div>
          </div>
          <button v-if="can('customers_pay')" class="btn" :disabled="stats.balance <= 0" :aria-expanded="paying" @click="togglePay">
            <AppIcon :name="paying ? 'lucide:x' : 'lucide:wallet'" :size="16" />{{ paying ? $t('common.cancel') : $t('customers.pay') }}
          </button>
        </div>

        <div v-if="paying" ref="payPanel" class="overflow-hidden border-t border-line bg-surface">
          <form class="grid gap-3 p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end" @submit.prevent="submitPay">
            <label class="field">
              <span>{{ $t('users.amount') }}</span>
              <div class="flex items-center gap-2">
                <AppNumber ref="amountInput" v-model="pay.amount" class="input tabular-nums" min="0.01" step="0.01" :max="stats.balance" required />
                <button type="button" class="tool shrink-0" @click="pay.amount = stats.balance">{{ $t('common.all') }}</button>
              </div>
            </label>
            <label class="field"><span>{{ $t('common.notes') }}</span><input v-model="pay.note" class="input" /></label>
            <button class="btn" type="submit">{{ $t('customers.confirmPay') }}</button>
            <p class="m-0 text-xs text-muted sm:col-span-3">{{ $t('customers.payHint') }}</p>
            <p v-if="payError" class="error-box m-0 sm:col-span-3">{{ payError }}</p>
          </form>
        </div>
      </section>
      <p v-if="payOk" class="ok-box m-0" role="status">{{ payOk }}</p>

      <div v-reveal.stagger class="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div class="card tight"><div class="stat-label">{{ $t('customers.salesCount') }}</div><div class="stat-value">{{ num(stats.count) }}</div></div>
        <div class="card tight"><div class="stat-label">{{ $t('customers.salesTotal') }}</div><div class="stat-value">{{ money(stats.total) }}</div></div>
        <div class="card tight"><div class="stat-label">{{ $t('customers.paymentsTotal') }}</div><div class="stat-value">{{ money(stats.paidTotal) }}</div></div>
      </div>

      <div class="segmented">
        <button :class="{ on: tab === 'invoices' }" @click="tab = 'invoices'">{{ $t('customers.invoices') }} ({{ stats.invoices.length }})</button>
        <button v-if="!isWalkIn" :class="{ on: tab === 'payments' }" @click="tab = 'payments'">{{ $t('customers.payments') }} ({{ stats.payments.length }})</button>
      </div>

      <div v-if="tab === 'invoices'" class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>#</th>
              <th>{{ $t('common.date') }}</th>
              <th>{{ $t('sales.payment') }}</th>
              <th>{{ $t('common.total') }}</th>
              <th>{{ $t('purchases.paid') }}</th>
              <th>{{ $t('purchases.remaining') }}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            <tr v-for="s in invoicesPaged.rows.value" :key="s.id">
              <td>
                <NuxtLink v-if="can('sales_view')" :to="`/sales/${s.id}`" class="mono">{{ s.number }}</NuxtLink>
                <span v-else class="mono">{{ s.number }}</span>
              </td>
              <td>{{ dateTime(s.date) }}</td>
              <td><span class="badge" :class="s.paymentMethod === 'credit' ? 'amber' : 'blue'">{{ $t(`sales.methods.${s.paymentMethod}`) }}</span></td>
              <td class="tabular-nums"><strong>{{ money(s.total) }}</strong></td>
              <td class="tabular-nums">{{ money(s.paymentMethod === 'credit' ? s.paid ?? 0 : s.total) }}</td>
              <td class="tabular-nums" :class="{ 'text-danger': saleDue(s) > 0 }">{{ money(saleDue(s)) }}</td>
              <td>
                <div class="row-actions">
                  <NuxtLink v-if="can('sales_view')" :to="`/sales/${s.id}`" class="icon-btn" :title="$t('sales.openInvoice')" :aria-label="$t('sales.openInvoice')">
                    <AppIcon name="lucide:eye" :size="16" />
                  </NuxtLink>
                  <button class="icon-btn" :title="$t('common.print')" :aria-label="$t('common.print')" @click="printReceipt(s)"><AppIcon name="lucide:printer" :size="16" /></button>
                </div>
              </td>
            </tr>
            <tr v-if="!stats.invoices.length"><td colspan="7" class="empty-row">{{ $t('common.noData') }}</td></tr>
          </tbody>
        </table>
        <ListSentinel :paged="invoicesPaged" />
      </div>

      <div v-else class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>{{ $t('common.date') }}</th>
              <th>{{ $t('users.amount') }}</th>
              <th>{{ $t('customers.receivedBy') }}</th>
              <th>{{ $t('common.notes') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in paymentsPaged.rows.value" :key="p.id">
              <td>{{ date(p.date) }}</td>
              <td class="tabular-nums text-success"><strong>{{ money(p.amount) }}</strong></td>
              <td>{{ users.get(p.userId)?.name ?? '-' }}</td>
              <td class="text-muted">{{ p.note || '-' }}</td>
            </tr>
            <tr v-if="!stats.payments.length"><td colspan="4" class="empty-row">{{ $t('common.noData') }}</td></tr>
          </tbody>
        </table>
        <ListSentinel :paged="paymentsPaged" />
      </div>
    </template>
  </div>
</template>
