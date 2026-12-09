import {
  GENERAL_CATEGORY_ID,
  customerBalance,
  saleDue,
  supplierBalance,
  type LineItem,
  type Product,
  type PurchaseInvoice,
  type Quote,
  type Sale,
  type SaleReturn,
  type TreasuryMove,
  type User,
} from '#shared/models'
import type { Permission } from '#shared/permissions'

// Types and helpers live in shared/ (the API uses them too); re-exported so pages keep importing from here.
export * from '#shared/models'

/** Result of a money/stock action, as the pages expect it. */
export type ActionResult = 'ok' | 'invalid' | 'too-much' | 'insufficient'

/** Runs an action endpoint and turns the outcome into a result code instead of throwing. */
async function action(path: string, body: Record<string, unknown>): Promise<ActionResult> {
  try {
    const res = await api<Mutation<unknown>>(path, { method: 'POST', body })
    applyChanges(res.changes)
    return 'ok'
  } catch (err) {
    const code = apiErrorCode(err)
    if (code === 'too-much' || code === 'insufficient') return code
    useNotify().apiError(err)
    return 'invalid'
  }
}

/**
 * The app's data: local, reactive copies of the API collections plus the business actions.
 * Reads are synchronous (computed from the copies); writes go through the API.
 */
export function useDb() {
  const roles = useCollection('roles')
  const users = useCollection('users')
  const products = useCollection('products')
  const categories = useCollection('categories')
  const suppliers = useCollection('suppliers')
  const purchases = useCollection('purchases')
  const customers = useCollection('customers')
  const sales = useCollection('sales')
  const saleReturns = useCollection('sale-returns')
  const treasuryMoves = useCollection('treasury-moves')
  const quotes = useCollection('quotes')
  const customerPayments = useCollection('customer-payments')
  const supplierPayments = useCollection('supplier-payments')

  /* ------------------------------------------------ quotes */
  function saveQuote(data: Omit<Quote, 'id' | 'number' | 'subtotal' | 'total'>, id?: string) {
    return id ? quotes.update(id, data) : quotes.create(data)
  }

  /* ------------------------------------------------ purchases (stock in / supplier returns) */
  type PurchaseInput = Omit<PurchaseInvoice, 'id' | 'number' | 'total' | 'subtotal' | 'discount'>
  const savePurchase = (data: PurchaseInput, id?: string) =>
    mutate<PurchaseInvoice>(() => api(id ? `/purchases/${id}` : '/purchases', { method: id ? 'PATCH' : 'POST', body: data }))
  const deletePurchase = (id: string) => purchases.remove(id)

  function supplierStats(supplierId: string) {
    const list = purchases.items.value.filter((p) => p.supplierId === supplierId)
    const payments = supplierPayments.items.value.filter((p) => p.supplierId === supplierId)
    const totals = supplierBalance(suppliers.get(supplierId)?.openingBalance ?? 0, list, payments)
    const productIds = new Set<string>()
    list.forEach((p) => p.items.forEach((i) => productIds.add(i.productId)))
    products.items.value.forEach((p) => p.supplierId === supplierId && productIds.add(p.id))
    return { invoices: list, payments, ...totals, productIds: [...productIds] }
  }

  /** Pay a supplier in cash from the signed-in user's drawer. */
  const paySupplier = (data: { supplierId: string; amount: number; userId?: string; note?: string }) =>
    action('/supplier-payments', { supplierId: data.supplierId, amount: data.amount, note: data.note })

  /* ------------------------------------------------ sales */
  type SaleInput = Omit<Sale, 'id' | 'number' | 'subtotal' | 'total' | 'date' | 'userId' | 'change'> & { quoteId?: string; userId?: string; change?: number }
  const createSale = ({ userId: _u, change: _c, ...data }: SaleInput) =>
    mutate<Sale>(() => api('/sales', { method: 'POST', body: data }))

  function returnedQty(saleId: string, productId: string) {
    return saleReturns.items.value
      .filter((r) => r.saleId === saleId)
      .reduce((s, r) => s + r.items.filter((i) => i.productId === productId).reduce((a, i) => a + i.qty, 0), 0)
  }

  const createSaleReturn = (data: { saleId: string; userId?: string; items: LineItem[]; reason?: string }) =>
    mutate<SaleReturn>(() => api('/sale-returns', { method: 'POST', body: { saleId: data.saleId, items: data.items, reason: data.reason } }))

  /* ------------------------------------------------ drawers */
  const moveTreasury = (data: { type: TreasuryMove['type']; fromUserId: string; toUserId: string; amount: number; byUserId?: string; note?: string }) =>
    action('/treasury-moves', { type: data.type, fromUserId: data.fromUserId, toUserId: data.toUserId, amount: data.amount, note: data.note })

  /* ------------------------------------------------ customers */
  function customerStats(customerId: string) {
    const list = sales.items.value.filter((s) => s.customerId === customerId)
    const payments = customerPayments.items.value.filter((p) => p.customerId === customerId)
    const ids = new Set(list.map((s) => s.id))
    const returns = saleReturns.items.value.filter((r) => ids.has(r.saleId))
    return {
      count: list.length,
      total: list.reduce((s, x) => s + x.total, 0),
      invoices: list,
      payments,
      paidTotal: payments.reduce((s, p) => s + p.amount, 0),
      balance: customerBalance(customers.get(customerId)?.openingBalance ?? 0, list, returns, payments),
    }
  }

  /** A customer pays towards their balance; the cash lands in the signed-in user's drawer. */
  const payCustomer = (data: { customerId: string; amount: number; userId?: string; note?: string }) =>
    action('/customer-payments', { customerId: data.customerId, amount: data.amount, note: data.note })

  /* ------------------------------------------------ catalog */
  /** Exact, case-insensitive match on the product code (what a scanner types). */
  const findByCode = (code: string) => {
    const c = code.trim().toLowerCase()
    return c ? products.items.value.find((p) => p.code.toLowerCase() === c) : undefined
  }

  /** A product can have several categories; none (or only removed ones) means the general one. */
  const categoriesOf = (p: Product): string[] => {
    const ids = (p.categoryIds?.length ? p.categoryIds : p.categoryId ? [p.categoryId] : []).filter((id) => categories.get(id))
    return ids.length ? ids : [GENERAL_CATEGORY_ID]
  }

  /** Deleting a category moves its products to the general one (done by the API). */
  const deleteCategory = (id: string) => categories.remove(id)

  /* ------------------------------------------------ loading */
  /** Loads every collection the user may read, in one request. */
  async function sync() {
    const res = await api<{ user: User; permissions: Permission[]; collections: Parameters<typeof setCollections>[0] }>('/bootstrap')
    setCollections(res.collections)
    return res
  }

  return {
    sync,
    findByCode, categories, categoriesOf, deleteCategory,
    roles, users, products, suppliers, purchases, customers, sales, saleReturns, treasuryMoves, moveTreasury,
    quotes, saveQuote, customerPayments, payCustomer, saleDue,
    savePurchase, deletePurchase, supplierStats, supplierPayments, paySupplier,
    createSale, createSaleReturn, returnedQty, customerStats,
  }
}
