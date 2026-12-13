<script setup lang="ts">
import { PAYMENT_METHODS, WALK_IN_ID, type PaymentMethod } from '~/composables/useDb'

definePageMeta({ permission: 'sales_view' })

const { t } = useI18n()
const { can } = useAuth()
const { sales, customers, users, saleReturns } = useDb()
const { money, num, dateTime } = useFormat()

const q = ref('')
const method = ref<'' | PaymentMethod>('')
const customerFilter = ref('')
const from = ref('')
const to = ref('')
const discounted = ref(false)

const list = computed(() =>
  sales.items.value.filter((s) => {
    const d = s.date.slice(0, 10)
    return (
      (!q.value || String(s.number).includes(q.value.trim())) &&
      (!method.value || s.paymentMethod === method.value) &&
      (!customerFilter.value || s.customerId === customerFilter.value) &&
      (!from.value || d >= from.value) &&
      (!to.value || d <= to.value) &&
      (!discounted.value || s.discount > 0)
    )
  }),
)
const sum = computed(() => list.value.reduce((a, s) => a + s.total, 0))
const customerLabel = (id: string) => (id === WALK_IN_ID ? t('sales.walkIn') : customers.get(id)?.name ?? '-')
const returnedTotal = (id: string) => saleReturns.items.value.filter((r) => r.saleId === id).reduce((a, r) => a + r.total, 0)

/* Renders a page at a time; ListSentinel loads the next when it scrolls into view. */
const paged = usePaged(list, [q, method, customerFilter, from, to, discounted])
</script>

<template>
  <div class="page">
    <div class="page-head">
      <div>
        <h1 class="display">{{ $t('sales.title') }}</h1>
        <p>{{ $t('sales.subtitle') }}</p>
      </div>
      <NuxtLink v-if="can('sales_create')" to="/sales/new" class="btn"><AppIcon name="lucide:plus" :size="16" />{{ $t('nav.salesNew') }}</NuxtLink>
    </div>

    <div class="toolbar">
      <input v-model="q" class="input min-w-35!" :placeholder="$t('sales.searchNumber')" />
      <AppSelect
        v-model="customerFilter"
        class="select"
        searchable
        :aria-label="$t('sales.customer')"
        :options="[{ value: '', label: $t('sales.allCustomers') }, ...customers.items.value.map((c) => ({ value: c.id, label: customerLabel(c.id) }))]"
      />
      <AppSelect
        v-model="method"
        class="select min-w-35!"
        :aria-label="$t('sales.payment')"
        :options="[{ value: '', label: $t('sales.allMethods') }, ...PAYMENT_METHODS.map((m) => ({ value: m, label: $t(`sales.methods.${m}`) }))]"
      />
      <DateRangeFilter v-model:from="from" v-model:to="to" />
      <div class="segmented" role="group" :aria-label="$t('sales.discount')">
        <button :class="{ on: !discounted }" @click="discounted = false">{{ $t('common.all') }}</button>
        <button :class="{ on: discounted }" @click="discounted = true">{{ $t('sales.withDiscount') }}</button>
      </div>
      <span class="text-muted ms-auto text-[13px]">{{ num(list.length) }} · <strong class="tabular-nums">{{ money(sum) }}</strong></span>
    </div>

    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>#</th><th>{{ $t('common.date') }}</th><th>{{ $t('sales.customer') }}</th><th>{{ $t('sales.payment') }}</th>
            <th>{{ $t('sales.cashier') }}</th><th>{{ $t('sales.discount') }}</th><th>{{ $t('common.total') }}</th><th />
          </tr>
        </thead>
        <tbody v-reveal.stagger>
          <tr v-for="s in paged.rows.value" :key="s.id">
            <td><NuxtLink :to="`/sales/${s.id}`" class="mono">{{ s.number }}</NuxtLink></td>
            <td>{{ dateTime(s.date) }}</td>
            <td>{{ customerLabel(s.customerId) }}</td>
            <td><span class="badge" :class="s.paymentMethod === 'credit' ? 'amber' : 'blue'">{{ $t(`sales.methods.${s.paymentMethod}`) }}</span></td>
            <td>{{ users.get(s.userId)?.name ?? '-' }}</td>
            <td class="tabular-nums" :class="s.discount > 0 ? 'text-success' : 'text-faint'">{{ s.discount > 0 ? money(s.discount) : '-' }}</td>
            <td class="tabular-nums">
              <strong>{{ money(s.total) }}</strong>
              <div v-if="returnedTotal(s.id)" class="text-danger text-xs">−{{ money(returnedTotal(s.id)) }}</div>
            </td>
            <td>
              <div class="row-actions">
                <NuxtLink :to="`/sales/${s.id}`" class="icon-btn" :title="$t('sales.openInvoice')" :aria-label="$t('sales.openInvoice')"><AppIcon name="lucide:eye" :size="16" /></NuxtLink>
                <NuxtLink v-if="can('returns_manage')" :to="{ path: '/sales/returns', query: { sale: s.id } }" class="icon-btn" :aria-label="$t('sales.returnBtn')"><AppIcon name="lucide:undo-2" :size="16" /></NuxtLink>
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

