<script setup lang="ts">
definePageMeta({ permission: 'products_movement' })

const route = useRoute()
const router = useRouter()
const { can } = useAuth()
const { products, sales, saleReturns, purchases, findByCode } = useDb()
const { money, num, dateTime } = useFormat()

/* chosen item lives in the URL (?product=id) so the product list can link straight here */
const productId = computed<string>({
  get: () => String(route.query.product || ''),
  set: (v) => router.replace({ query: { ...route.query, product: v || undefined } }),
})
const product = computed(() => products.get(productId.value))
const productList = computed(() => [...products.items.value].sort((a, b) => a.name.localeCompare(b.name)))
function onScan(code: string) {
  const p = findByCode(code)
  if (p) productId.value = p.id
}

/* empty bounds: every move, up to now */
const from = ref('')
const to = ref('')

type Kind = 'sale' | 'saleReturn' | 'purchase' | 'purchaseReturn'
interface Move {
  key: string
  kind: Kind
  date: string
  number: number
  link?: string
  qty: number
  price: number
  /** +qty in, -qty out */
  delta: number
  balance: number
}

const qtyOf = (items: { productId: string; qty: number; price: number }[], id: string) => {
  const mine = items.filter((i) => i.productId === id)
  return { qty: mine.reduce((a, i) => a + i.qty, 0), price: mine[0]?.price ?? 0 }
}

/** Every move of the item, newest first, with the balance after each one (walked back from today's stock). */
const allMoves = computed<Move[]>(() => {
  const p = product.value
  if (!p) return []
  const out: Omit<Move, 'balance'>[] = []
  for (const s of sales.items.value) {
    const { qty, price } = qtyOf(s.items, p.id)
    if (qty) out.push({ key: `s${s.id}`, kind: 'sale', date: s.date, number: s.number, link: can('sales_view') ? `/sales/${s.id}` : undefined, qty, price, delta: -qty })
  }
  for (const r of saleReturns.items.value) {
    const { qty, price } = qtyOf(r.items, p.id)
    if (qty) out.push({ key: `r${r.id}`, kind: 'saleReturn', date: r.date, number: r.number, link: can('returns_manage') ? `/sales/returns/${r.id}` : undefined, qty, price, delta: qty })
  }
  for (const inv of purchases.items.value) {
    const { qty, price } = qtyOf(inv.items, p.id)
    if (!qty) continue
    const isReturn = inv.type === 'return'
    out.push({ key: `p${inv.id}`, kind: isReturn ? 'purchaseReturn' : 'purchase', date: inv.date, number: inv.number, link: can('purchases_manage') ? `/purchases/${inv.id}` : undefined, qty, price, delta: isReturn ? -qty : qty })
  }
  out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
  let balance = p.stock
  return out.map((m) => {
    const row = { ...m, balance }
    balance -= m.delta
    return row
  })
})

const moves = computed(() =>
  allMoves.value.filter((m) => {
    const d = dayISO(0, m.date)
    return (!from.value || d >= from.value) && (!to.value || d <= to.value)
  }),
)
const totals = computed(() => {
  const list = moves.value
  const qIn = list.reduce((a, m) => a + Math.max(0, m.delta), 0)
  const qOut = list.reduce((a, m) => a + Math.max(0, -m.delta), 0)
  const closing = list[0]?.balance ?? product.value?.stock ?? 0
  return { qIn, qOut, closing, opening: closing - qIn + qOut }
})

const BADGE: Record<Kind, string> = { sale: 'red', saleReturn: 'amber', purchase: 'green', purchaseReturn: 'blue' }

/* Renders a page at a time; ListSentinel loads the next when it scrolls into view. */
const paged = usePaged(moves, [productId, from, to])
</script>

<template>
  <div class="page">
    <div class="page-head">
      <div>
        <h1 class="display">{{ $t('movement.title') }}</h1>
        <p>{{ $t('movement.subtitle') }}</p>
      </div>
      <div v-if="product && can('products_manage')" class="toolbar">
        <NuxtLink :to="`/products/${product.id}`" class="tool"><AppIcon name="lucide:package" :size="16" />{{ product.name }}</NuxtLink>
      </div>
    </div>

    <div class="toolbar">
      <div class="flex items-center gap-1">
        <AppSelect
          v-model="productId"
          class="select min-w-60"
          required
          searchable
          :placeholder="$t('movement.pick')"
          :aria-label="$t('movement.pick')"
          :options="productList.map((p) => ({ value: p.id, label: p.name }))"
        />
        <ScanButton @scan="onScan" />
      </div>
      <DateRangeFilter v-model:from="from" v-model:to="to" />
    </div>

    <div v-if="!product" class="card empty-row">{{ $t('movement.empty') }}</div>

    <template v-else>
      <div v-reveal.stagger class="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div class="card"><div class="stat-label">{{ $t('movement.opening') }}</div><div class="stat-value tabular-nums">{{ num(totals.opening) }}</div></div>
        <div class="card"><div class="stat-label">{{ $t('movement.in') }}</div><div class="stat-value tabular-nums text-success">+{{ num(totals.qIn) }}</div></div>
        <div class="card"><div class="stat-label">{{ $t('movement.out') }}</div><div class="stat-value tabular-nums text-danger">-{{ num(totals.qOut) }}</div></div>
        <div class="card"><div class="stat-label">{{ $t('movement.closing') }}</div><div class="stat-value tabular-nums">{{ num(totals.closing) }}</div></div>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>{{ $t('common.date') }}</th>
              <th>{{ $t('purchases.type') }}</th>
              <th>{{ $t('movement.doc') }}</th>
              <th>{{ $t('movement.in') }}</th>
              <th>{{ $t('movement.out') }}</th>
              <th>{{ $t('common.price') }}</th>
              <th>{{ $t('movement.balance') }}</th>
            </tr>
          </thead>
          <tbody v-reveal.stagger>
            <tr v-for="m in paged.rows.value" :key="m.key">
              <td class="whitespace-nowrap">{{ dateTime(m.date) }}</td>
              <td><span class="badge" :class="BADGE[m.kind]">{{ $t(`movement.${m.kind}`) }}</span></td>
              <td><NuxtLink v-if="m.link" :to="m.link" class="mono">{{ m.number }}</NuxtLink><span v-else class="mono">{{ m.number }}</span></td>
              <td class="tabular-nums text-success">{{ m.delta > 0 ? num(m.qty) : '' }}</td>
              <td class="tabular-nums text-danger">{{ m.delta < 0 ? num(m.qty) : '' }}</td>
              <td class="tabular-nums">{{ money(m.price) }}</td>
              <td class="tabular-nums"><strong>{{ num(m.balance) }}</strong></td>
            </tr>
            <tr v-if="!moves.length"><td colspan="7" class="empty-row">{{ $t('common.noData') }}</td></tr>
          </tbody>
        </table>
      </div>
      <ListSentinel :paged="paged" />
    </template>
  </div>
</template>
