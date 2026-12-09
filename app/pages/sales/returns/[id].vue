<script setup lang="ts">
import { WALK_IN_ID } from '~/composables/useDb'

definePageMeta({ permission: 'returns_manage' })

const { t } = useI18n()
const route = useRoute()
const { can } = useAuth()
const { saleReturns, sales, customers, users, products } = useDb()
const { money, num, dateTime } = useFormat()

const ret = computed(() => saleReturns.get(String(route.params.id)))
const sale = computed(() => sales.get(ret.value?.saleId))
const isWalkIn = computed(() => sale.value?.customerId === WALK_IN_ID)
const customerName = computed(() => (isWalkIn.value ? t('sales.walkIn') : customers.get(sale.value?.customerId)?.name ?? '-'))
const isCredit = computed(() => sale.value?.paymentMethod === 'credit')
const itemsSubtotal = computed(() => ret.value?.items.reduce((s, l) => s + l.qty * l.price, 0) ?? 0)
// The refund follows the invoice discount, so it can be less than the item prices.
const discountShare = computed(() => +(itemsSubtotal.value - (ret.value?.total ?? 0)).toFixed(2))
// Other returns made against the same invoice.
const siblings = computed(() => saleReturns.items.value.filter((r) => r.saleId === ret.value?.saleId && r.id !== ret.value?.id))
</script>

<template>
  <div class="page">
    <div v-if="!ret" class="card empty-row">
      {{ $t('common.notFound') }} · <NuxtLink to="/sales/returns">{{ $t('common.back') }}</NuxtLink>
    </div>

    <template v-else>
      <div class="page-head">
        <div>
          <NuxtLink to="/sales/returns" class="mb-1.5 inline-flex items-center gap-1 text-[13px] text-muted">
            <AppIcon name="lucide:chevron-right" :size="14" class="flip-ltr" />{{ $t('nav.returns') }}
          </NuxtLink>
          <h1 class="display">{{ $t('returns.single') }} <span class="mono text-[0.7em]!">#{{ ret.number }}</span></h1>
          <p>{{ dateTime(ret.date) }}</p>
        </div>
        <NuxtLink v-if="sale && can('sales_view')" :to="`/sales/${sale.id}`" class="tool">
          <AppIcon name="lucide:receipt" :size="16" />{{ $t('returns.openSale', { n: sale.number }) }}
        </NuxtLink>
      </div>

      <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <!-- Returned items -->
        <section v-reveal class="card overflow-hidden p-0!">
          <div class="flex items-center justify-between border-b border-line px-5 py-3.5">
            <h2 class="card-heading text-base!">{{ $t('returns.returnedItems') }}</h2>
            <span class="badge tabular-nums">{{ num(ret.items.reduce((s, l) => s + l.qty, 0)) }}</span>
          </div>
          <table class="data-table">
            <thead>
              <tr><th>{{ $t('common.product') }}</th><th>{{ $t('common.qty') }}</th><th>{{ $t('common.price') }}</th><th>{{ $t('common.total') }}</th></tr>
            </thead>
            <tbody>
              <tr v-for="l in ret.items" :key="l.productId">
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
            <template v-if="discountShare > 0">
              <div class="flex justify-between gap-2"><span class="text-muted">{{ $t('sales.subtotal') }}</span><span class="tabular-nums">{{ money(itemsSubtotal) }}</span></div>
              <div class="flex justify-between gap-2"><span class="text-muted">{{ $t('returns.discountShare') }}</span><span class="tabular-nums">− {{ money(discountShare) }}</span></div>
            </template>
            <div class="mt-1 flex items-end justify-between gap-2 border-t border-line pt-3 first:mt-0 first:border-t-0 first:pt-0">
              <span class="text-muted">{{ $t('returns.refund') }}</span>
              <strong class="text-[28px] leading-none font-medium tracking-[-0.6px] text-danger tabular-nums">{{ money(ret.total) }}</strong>
            </div>
          </div>
        </section>

        <!-- Details -->
        <aside class="flex flex-col gap-4">
          <section v-reveal class="card">
            <dl class="m-0 grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 [&_dd]:m-0 [&_dd]:text-end [&_dt]:text-muted">
              <dt>{{ $t('returns.sale') }}</dt>
              <dd>
                <NuxtLink v-if="sale && can('sales_view')" :to="`/sales/${sale.id}`" class="mono">#{{ sale.number }}</NuxtLink>
                <span v-else class="mono">#{{ sale?.number ?? '?' }}</span>
              </dd>
              <dt>{{ $t('sales.customer') }}</dt>
              <dd>
                <NuxtLink v-if="sale && !isWalkIn && can('customers_view')" :to="`/customers/${sale.customerId}`">{{ customerName }}</NuxtLink>
                <span v-else>{{ customerName }}</span>
              </dd>
              <dt>{{ $t('sales.cashier') }}</dt><dd>{{ users.get(ret.userId)?.name ?? '-' }}</dd>
              <dt>{{ $t('returns.reason') }}</dt><dd>{{ ret.reason || '-' }}</dd>
            </dl>
          </section>

          <!-- Where the money went -->
          <p class="paper m-0 flex items-start gap-2 text-[13px]">
            <AppIcon name="lucide:wallet" :size="15" class="mt-0.5 shrink-0" />
            {{ isCredit ? $t('returns.refundToBalance', { name: customerName }) : $t('returns.refundFromDrawer', { name: users.get(ret.userId)?.name ?? '-' }) }}
          </p>

          <section v-if="siblings.length" class="card tight">
            <h2 class="card-heading mb-2 text-base!">{{ $t('returns.otherReturns') }}</h2>
            <ul class="m-0 list-none divide-y divide-line p-0">
              <li v-for="r in siblings" :key="r.id" class="flex items-center justify-between gap-3 py-2.5 text-[13px]">
                <NuxtLink :to="`/sales/returns/${r.id}`" class="mono">#{{ r.number }}</NuxtLink>
                <span class="text-xs text-muted">{{ dateTime(r.date) }}</span>
                <strong class="tabular-nums">{{ money(r.total) }}</strong>
              </li>
            </ul>
          </section>
        </aside>
      </div>
    </template>
  </div>
</template>
