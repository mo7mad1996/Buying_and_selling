import type { Entity } from './useCollection'
import { ALL_PERMISSIONS, type Permission } from './usePermissions'

/* ---------------------------------------------------------------- types */

export interface Role extends Entity {
  name: string
  permissions: Permission[]
  system?: boolean
}

export interface User extends Entity {
  name: string
  username: string
  password: string
  /** Template the permissions started from; the user's own list below is what counts. */
  roleId: string
  permissions?: Permission[]
  active: boolean
  /** Cash currently held in this user's drawer. */
  treasury: number
}

export type CodeType = 'qr' | 'barcode'

export interface Product extends Entity {
  name: string
  stock: number
  salePrice: number
  purchasePrice: number
  code: string
  codeType: CodeType
  supplierId?: string
  minStock?: number
}

export interface Supplier extends Entity {
  company: string
  contact: string
  phone: string
  openingBalance: number
  notes?: string
}

export interface LineItem {
  productId: string
  qty: number
  price: number
}

export type PurchaseType = 'purchase' | 'return'

export interface PurchaseInvoice extends Entity {
  number: number
  type: PurchaseType
  supplierId: string
  date: string
  items: LineItem[]
  /** Supplier discount, entered either as a fixed amount or as a percentage of the subtotal. */
  discountType?: 'amount' | 'percent'
  discountValue?: number
  subtotal?: number
  discount?: number
  total: number
  paid: number
  notes?: string
}

/** Discount in money for a subtotal, whether it was entered as an amount or a percentage. */
export function purchaseDiscount(subtotal: number, type: 'amount' | 'percent' = 'amount', value = 0) {
  const v = Math.max(0, value || 0)
  const d = type === 'percent' ? (subtotal * Math.min(100, v)) / 100 : v
  return +Math.min(subtotal, d).toFixed(2)
}

export type PaymentMethod = 'cash' | 'bank' | 'vodafone' | 'credit'
export const PAYMENT_METHODS: PaymentMethod[] = ['cash', 'bank', 'vodafone', 'credit']

export interface Customer extends Entity {
  name: string
  phone: string
  address?: string
  type: 'cash' | 'credit'
  openingBalance: number
  creditLimit?: number
  system?: boolean
}

export interface Sale extends Entity {
  number: number
  customerId: string
  userId: string
  paymentMethod: PaymentMethod
  items: LineItem[]
  subtotal: number
  discount: number
  total: number
  /** Cash handed over by the customer, and the change given back (cash sales only). */
  received?: number
  change?: number
  /** Credit sales only: what the customer paid at the till; the rest goes on their balance. */
  paid?: number
  date: string
}

/** Money a customer pays towards their credit balance. It goes into the receiving user's drawer. */
export interface CustomerPayment extends Entity {
  customerId: string
  amount: number
  userId: string
  note?: string
  date: string
}

/** Cash paid to a supplier towards their balance. It comes out of the paying user's drawer. */
export interface SupplierPayment extends Entity {
  supplierId: string
  amount: number
  userId: string
  note?: string
  date: string
}

export interface SaleReturn extends Entity {
  number: number
  saleId: string
  userId: string
  items: LineItem[]
  total: number
  reason?: string
  date: string
}

/**
 * Money moved between two users' drawers.
 * receive: a manager collects from a cashier. transfer: a manager hands money to a cashier.
 */
export interface TreasuryMove extends Entity {
  type: 'receive' | 'transfer'
  fromUserId: string
  toUserId: string
  amount: number
  byUserId: string
  note?: string
  date: string
}

export type QuoteStatus = 'draft' | 'sent' | 'accepted' | 'rejected'
export const QUOTE_STATUSES: QuoteStatus[] = ['draft', 'sent', 'accepted', 'rejected']

/** Price quotation. Never touches stock; it can later be turned into a sale. */
export interface Quote extends Entity {
  number: number
  customerName: string
  phone?: string
  date: string
  validUntil: string
  items: LineItem[]
  subtotal: number
  discount: number
  total: number
  status: QuoteStatus
  notes?: string
  userId: string
  saleId?: string
}

/* ---------------------------------------------------------------- seeds */

export const WALK_IN_ID = 'walk-in'
export const ADMIN_ROLE_ID = 'role-admin'

const seedRoles = (): Role[] => [
  { id: ADMIN_ROLE_ID, name: 'Admin', permissions: [...ALL_PERMISSIONS], system: true },
  { id: 'role-cashier', name: 'Cashier', permissions: ['sales_create', 'sales_view', 'customers_view', 'customers_create'] },
]

const seedUsers = (): User[] => [
  { id: 'user-admin', name: 'Administrator', username: 'admin', password: 'admin123', roleId: ADMIN_ROLE_ID, active: true, treasury: 0 },
  { id: 'user-cashier', name: 'Cashier', username: 'cashier', password: 'cashier123', roleId: 'role-cashier', active: true, treasury: 0 },
]

const seedCustomers = (): Customer[] => [
  { id: WALK_IN_ID, name: 'Walk-in', phone: '', type: 'cash', openingBalance: 0, system: true },
]

/* ---------------------------------------------------------------- store */

export const sumItems = (items: LineItem[]) => items.reduce((s, i) => s + i.qty * i.price, 0)

export function useDb() {
  const roles = useCollection<Role>('roles', seedRoles)
  const users = useCollection<User>('users', seedUsers)
  const products = useCollection<Product>('products')
  const suppliers = useCollection<Supplier>('suppliers')
  const purchases = useCollection<PurchaseInvoice>('purchases')
  const customers = useCollection<Customer>('customers', seedCustomers)
  const sales = useCollection<Sale>('sales')
  const saleReturns = useCollection<SaleReturn>('sale-returns')
  const treasuryMoves = useCollection<TreasuryMove>('treasury-moves')
  const quotes = useCollection<Quote>('quotes')
  const customerPayments = useCollection<CustomerPayment>('customer-payments')
  const supplierPayments = useCollection<SupplierPayment>('supplier-payments')

  function saveQuote(data: Omit<Quote, 'id' | 'number' | 'subtotal' | 'total'>, id?: string) {
    const subtotal = sumItems(data.items)
    const total = Math.max(0, subtotal - (data.discount || 0))
    if (id) return quotes.update(id, { ...data, subtotal, total })
    return quotes.create({ ...data, subtotal, total, number: quotes.nextNumber() })
  }

  function adjustStock(items: LineItem[], sign: 1 | -1) {
    for (const line of items) {
      const p = products.get(line.productId)
      // Stock never goes below zero, even when more is sold than is on the shelf.
      if (p) products.update(p.id, { stock: Math.max(0, p.stock + sign * Math.abs(line.qty)) })
    }
  }

  function adjustTreasury(userId: string, delta: number) {
    const u = users.get(userId)
    if (u) users.update(u.id, { treasury: +(u.treasury + delta).toFixed(2) })
  }

  /* purchases: a purchase adds stock, a supplier return removes it */
  const purchaseSign = (t: PurchaseType) => (t === 'purchase' ? 1 : -1)

  function savePurchase(data: Omit<PurchaseInvoice, 'id' | 'number' | 'total' | 'subtotal' | 'discount'>, id?: string) {
    const subtotal = sumItems(data.items)
    const discount = purchaseDiscount(subtotal, data.discountType, data.discountValue)
    const total = +(subtotal - discount).toFixed(2)
    if (id) {
      const old = purchases.get(id)
      if (old) adjustStock(old.items, purchaseSign(old.type) === 1 ? -1 : 1)
      adjustStock(data.items, purchaseSign(data.type) as 1 | -1)
      return purchases.update(id, { ...data, subtotal, discount, total })
    }
    adjustStock(data.items, purchaseSign(data.type) as 1 | -1)
    if (data.type === 'purchase') {
      for (const l of data.items) products.update(l.productId, { purchasePrice: l.price, supplierId: products.get(l.productId)?.supplierId || data.supplierId })
    }
    return purchases.create({ ...data, subtotal, discount, total, number: purchases.nextNumber() })
  }

  function deletePurchase(id: string) {
    const inv = purchases.get(id)
    if (!inv) return
    adjustStock(inv.items, purchaseSign(inv.type) === 1 ? -1 : 1)
    purchases.remove(id)
  }

  function supplierStats(supplierId: string) {
    const list = purchases.items.value.filter((p) => p.supplierId === supplierId)
    const bought = list.filter((p) => p.type === 'purchase').reduce((s, p) => s + p.total, 0)
    const returned = list.filter((p) => p.type === 'return').reduce((s, p) => s + p.total, 0)
    const payments = supplierPayments.items.value.filter((p) => p.supplierId === supplierId)
    const paymentsTotal = payments.reduce((s, p) => s + p.amount, 0)
    const paid = list.reduce((s, p) => s + (p.type === 'purchase' ? p.paid : -p.paid), 0) + paymentsTotal
    const opening = suppliers.get(supplierId)?.openingBalance ?? 0
    const productIds = new Set<string>()
    list.forEach((p) => p.items.forEach((i) => productIds.add(i.productId)))
    products.items.value.forEach((p) => p.supplierId === supplierId && productIds.add(p.id))
    const balance = +(opening + bought - returned - paid).toFixed(2)
    return { invoices: list, payments, paymentsTotal, bought, returned, paid, balance, productIds: [...productIds] }
  }

  /** Pay a supplier in cash. It can't exceed what is owed, nor what the user's drawer holds. */
  function paySupplier(data: { supplierId: string; amount: number; userId: string; note?: string }) {
    const amount = +(+data.amount).toFixed(2)
    const u = users.get(data.userId)
    if (!suppliers.get(data.supplierId) || !u || !(amount > 0)) return 'invalid'
    if (amount > supplierStats(data.supplierId).balance) return 'too-much'
    if (amount > u.treasury) return 'insufficient'
    adjustTreasury(u.id, -amount)
    supplierPayments.create({ ...data, amount, date: new Date().toISOString() })
    return 'ok'
  }

  /* sales */
  function createSale(data: Omit<Sale, 'id' | 'number' | 'subtotal' | 'total' | 'date'>) {
    const subtotal = sumItems(data.items)
    const total = Math.max(0, subtotal - (data.discount || 0))
    adjustStock(data.items, -1)
    // Credit sales may take a part payment now; everything else is paid in full.
    const paid = data.paymentMethod === 'credit' ? Math.min(total, Math.max(0, data.paid ?? 0)) : undefined
    adjustTreasury(data.userId, paid ?? total)
    return sales.create({ ...data, paid, subtotal, total, number: sales.nextNumber(), date: new Date().toISOString() })
  }

  function returnedQty(saleId: string, productId: string) {
    return saleReturns.items.value
      .filter((r) => r.saleId === saleId)
      .reduce((s, r) => s + r.items.filter((i) => i.productId === productId).reduce((a, i) => a + i.qty, 0), 0)
  }

  function createSaleReturn(data: { saleId: string; userId: string; items: LineItem[]; reason?: string }) {
    const sale = sales.get(data.saleId)
    if (!sale) return
    const ratio = sale.subtotal ? sale.total / sale.subtotal : 1 // spread invoice discount over refunded lines
    const total = +(sumItems(data.items) * ratio).toFixed(2)
    adjustStock(data.items, 1)
    if (sale.paymentMethod !== 'credit') adjustTreasury(data.userId, -total)
    return saleReturns.create({ ...data, total, number: saleReturns.nextNumber(), date: new Date().toISOString() })
  }

  /** Move money from one drawer to another. It can never exceed what the source drawer holds. */
  function moveTreasury(data: { type: TreasuryMove['type']; fromUserId: string; toUserId: string; amount: number; byUserId: string; note?: string }) {
    const from = users.get(data.fromUserId)
    const to = users.get(data.toUserId)
    const amount = +(+data.amount).toFixed(2)
    if (!from || !to || from.id === to.id || !(amount > 0)) return 'invalid'
    if (amount > from.treasury) return 'insufficient'
    adjustTreasury(from.id, -amount)
    adjustTreasury(to.id, amount)
    treasuryMoves.create({ ...data, amount, date: new Date().toISOString() })
    return 'ok'
  }

  /** What a credit sale still owes: total minus what was paid at the till. */
  const saleDue = (s: Sale) => (s.paymentMethod === 'credit' ? Math.max(0, s.total - (s.paid ?? 0)) : 0)

  function customerStats(customerId: string) {
    const list = sales.items.value.filter((s) => s.customerId === customerId)
    const total = list.reduce((s, x) => s + x.total, 0)
    const creditIds = new Set(list.filter((s) => s.paymentMethod === 'credit').map((s) => s.id))
    const creditReturns = saleReturns.items.value.filter((r) => creditIds.has(r.saleId)).reduce((s, r) => s + r.total, 0)
    const payments = customerPayments.items.value.filter((p) => p.customerId === customerId)
    const paidTotal = payments.reduce((s, p) => s + p.amount, 0)
    const opening = customers.get(customerId)?.openingBalance ?? 0
    const balance = +(opening + list.reduce((s, x) => s + saleDue(x), 0) - creditReturns - paidTotal).toFixed(2)
    return { count: list.length, total, invoices: list, payments, paidTotal, balance }
  }

  /** A customer pays towards their balance; the cash lands in the receiving user's drawer. */
  function payCustomer(data: { customerId: string; amount: number; userId: string; note?: string }) {
    const amount = +(+data.amount).toFixed(2)
    if (!customers.get(data.customerId) || !(amount > 0)) return 'invalid'
    if (amount > customerStats(data.customerId).balance) return 'too-much'
    adjustTreasury(data.userId, amount)
    customerPayments.create({ ...data, amount, date: new Date().toISOString() })
    return 'ok'
  }

  /** Exact, case-insensitive match on the product code (what a scanner types). */
  const findByCode = (code: string) => {
    const c = code.trim().toLowerCase()
    return c ? products.items.value.find((p) => p.code.toLowerCase() === c) : undefined
  }

  return {
    findByCode,
    roles, users, products, suppliers, purchases, customers, sales, saleReturns, treasuryMoves, moveTreasury,
    quotes, saveQuote, customerPayments, payCustomer, saleDue,
    savePurchase, deletePurchase, supplierStats, supplierPayments, paySupplier,
    createSale, createSaleReturn, returnedQty, customerStats,
  }
}
