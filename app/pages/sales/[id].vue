<script setup lang="ts">
import { WALK_IN_ID } from '~/composables/useDb'

definePageMeta({ permission: 'sales_view' })

const { t } = useI18n()
const route = useRoute()
const { can } = useAuth()
const { sales, customers, users, products, saleReturns, saleDue, quotes } = useDb()
const { money, num, dateTime } = useFormat()
const { printReceipt } = useReceipt()

const sale = computed(() => sales.get(String(route.params.id)))
const isWalkIn = computed(() => sale.value?.customerId === WALK_IN_ID)
const customerName = computed(() => (isWalkIn.value ? t('sales.walkIn') : customers.get(sale.value?.customerId)?.name ?? '-'))
const returns = computed(() => saleReturns.items.value.filter((r) => r.saleId === sale.value?.id))
const returnedTotal = computed(() => returns.value.reduce((s, r) => s + r.total, 0))
const quote = computed(() => quotes.items.value.find((q) => q.saleId === sale.value?.id))
const isCredit = computed(() => sale.value?.paymentMethod === 'credit')
</script>

<template>
  <div class="page">
    <div v-if="!sale" class="card empty-row">
      {{ $t('common.notFound') }} · <NuxtLink to="/sales">{{ $t('common.back') }}</NuxtLink>
    </div>

    <template v-else>
      <div class="page-head">
        <div>
          <NuxtLink to="/sales" class="mb-1.5 inline-flex items-center gap-1 text-[13px] text-muted">
            <AppIcon name="lucide:chevron-right" :size="14" class="flip-ltr" />{{ $t('nav.sales') }}
          </NuxtLink>
          <h1 class="display">{{ $t('sales.invoice') }} <span class="mono text-[0.7em]!">#{{ sale.number }}</span></h1>
          <p>{{ dateTime(sale.date) }}</p>
        </div>
        <div class="toolbar">
          <NuxtLink v-if="can('returns_manage')" :to="{ path: '/sales/returns', query: { sale: sale.id } }" class="tool">
            <AppIcon name="lucide:undo-2" :size="16" />{{ $t('sales.returnBtn') }}
          </NuxtLink>
          <PrintButton @print="(p) => printReceipt(sale!, undefined, p)" />
        </div>
      </div>

      <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <!-- Items -->
        <section v-reveal class="card overflow-hidden p-0!">
          <div class="flex items-center justify-between border-b border-line px-5 py-3.5">
            <h2 class="card-heading text-base!">{{ $t('sales.items') }}</h2>
            <span class="badge tabular-nums">{{ num(sale.items.reduce((s, l) => s + l.qty, 0)) }}</span>
          </div>
          <table class="data-table">
            <thead>
              <tr><th>{{ $t('common.product') }}</th><th>{{ $t('common.qty') }}</th><th>{{ $t('common.price') }}</th><th>{{ $t('common.total') }}</th></tr>
            </thead>
            <tbody>
              <tr v-for="l in sale.items" :key="l.productId">
                <td>
                  <NuxtLink v-if="can('products_manage') && products.get(l.productId)" :to="`/products/${l.productId}`">{{ products.get(l.productId)?.name }}</NuxtLink>
                  <span v-else>{{ products.get(l.productId)?.name ?? '?' }}</span>
                </td>
                <td class="tabular-nums">{{ num(l.qty) }}</td>
                <td class="tabular-nums">{{ money(l.price) }}</td>
                <td class="tabular-nums"><strong>{{ money(l.qty * l.price) }}</strong></td>
              </tr>
            </tbody>
          </table>

          <div class="flex flex-col gap-2 border-t border-line px-5 py-4">
            <div class="flex justify-between gap-2"><span class="text-muted">{{ $t('sales.subtotal') }}</span><span class="tabular-nums">{{ money(sale.subtotal) }}</span></div>
            <div v-if="sale.discount" class="flex justify-between gap-2"><span class="text-muted">{{ $t('sales.discount') }}</span><span class="tabular-nums">− {{ money(sale.discount) }}</span></div>
            <div class="mt-1 flex items-end justify-between gap-2 border-t border-line pt-3">
              <span class="text-muted">{{ $t('common.total') }}</span>
              <strong class="text-[28px] leading-none font-medium tracking-[-0.6px] tabular-nums">{{ money(sale.total) }}</strong>
            </div>
          </div>
        </section>

        <!-- Details -->
        <aside class="flex flex-col gap-4">
          <section v-reveal class="card">
            <dl class="m-0 grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 [&_dd]:m-0 [&_dd]:text-end [&_dt]:text-muted">
              <dt>{{ $t('sales.customer') }}</dt>
              <dd>
                <NuxtLink v-if="!isWalkIn && can('customers_view')" :to="`/customers/${sale.customerId}`">{{ customerName }}</NuxtLink>
                <span v-else>{{ customerName }}</span>
              </dd>
              <dt>{{ $t('sales.cashier') }}</dt><dd>{{ users.get(sale.userId)?.name ?? '-' }}</dd>
              <dt>{{ $t('sales.payment') }}</dt>
              <dd><span class="badge" :class="isCredit ? 'amber' : 'blue'">{{ $t(`sales.methods.${sale.paymentMethod}`) }}</span></dd>
              <template v-if="sale.received !== undefined">
                <dt>{{ $t('sales.received') }}</dt><dd class="tabular-nums">{{ money(sale.received) }}</dd>
                <dt>{{ $t('sales.change') }}</dt><dd class="tabular-nums">{{ money(sale.change ?? 0) }}</dd>
              </template>
              <template v-if="isCredit">
                <dt>{{ $t('sales.paidNow') }}</dt><dd class="tabular-nums">{{ money(sale.paid ?? 0) }}</dd>
                <dt>{{ $t('purchases.remaining') }}</dt><dd class="tabular-nums" :class="{ 'text-danger': saleDue(sale) > 0 }">{{ money(saleDue(sale)) }}</dd>
              </template>
              <template v-if="quote">
                <dt>{{ $t('quotes.single') }}</dt>
                <dd>
                  <NuxtLink v-if="can('quotes_manage')" to="/quotes">#{{ quote.number }}</NuxtLink>
                  <span v-else>#{{ quote.number }}</span>
                </dd>
              </template>
            </dl>
          </section>

          <!-- Returns against this invoice -->
          <section v-if="returns.length" v-reveal class="card tight">
            <div class="mb-2 flex items-center justify-between">
              <h2 class="card-heading text-base!">{{ $t('nav.returns') }}</h2>
              <span class="tabular-nums text-danger">− {{ money(returnedTotal) }}</span>
            </div>
            <ul class="m-0 list-none divide-y divide-line p-0">
              <li v-for="r in returns" :key="r.id" class="flex items-center justify-between gap-3 py-2.5 text-[13px]">
                <div>
                  <NuxtLink v-if="can('returns_manage')" :to="`/sales/returns/${r.id}`" class="mono">#{{ r.number }}</NuxtLink>
                  <div v-else class="mono">#{{ r.number }}</div>
                  <div class="text-xs text-muted">{{ dateTime(r.date) }}<template v-if="r.reason"> · {{ r.reason }}</template></div>
                </div>
                <strong class="tabular-nums">{{ money(r.total) }}</strong>
              </li>
            </ul>
          </section>
        </aside>
      </div>
    </template>
  </div>
</template>
