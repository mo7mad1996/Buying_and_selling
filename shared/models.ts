/**
 * Data model shared by the dashboard and the API.
 * Pure helpers live here too, so totals are computed the same way on both sides.
 */
import type { Permission } from './permissions'

export interface Entity {
  id: string
  createdAt?: string
  updatedAt?: string
}

/* ---------------------------------------------------------------- people */

export interface Role extends Entity {
  name: string
  permissions: Permission[]
  system?: boolean
}

/** A user as the API returns it. The password hash never leaves the server. */
export interface User extends Entity {
  name: string
  username: string
  /** Template the permissions started from; the user's own list below is what counts. */
  roleId: string
  permissions?: Permission[]
  active: boolean
  /** Cash currently held in this user's drawer. */
  treasury: number
}

export interface Customer extends Entity {
  name: string
  phone: string
  address?: string
  type: 'cash' | 'credit'
  openingBalance: number
  creditLimit?: number
  system?: boolean
}

export interface Supplier extends Entity {
  company: string
  contact: string
  phone: string
  openingBalance: number
  notes?: string
}

/* ---------------------------------------------------------------- catalog */

export type CodeType = 'qr' | 'barcode'

export interface Product extends Entity {
  name: string
  stock: number
  salePrice: number
  purchasePrice: number
  code: string
  codeType: CodeType
  supplierId?: string
  /** A product can belong to several categories; missing/empty means the general category. */
  categoryIds?: string[]
  /** Legacy single category, only read for products saved before categoryIds existed. */
  categoryId?: string
  minStock?: number
}

export interface Category extends Entity {
  name: string
  description?: string
  /** The general category: always there, cannot be deleted. */
  system?: boolean
}

/* ---------------------------------------------------------------- documents */

export interface LineItem {
  productId: string
  qty: number
  price: number
}

export type PurchaseType = 'purchase' | 'return'
export type DiscountType = 'amount' | 'percent'

export interface PurchaseInvoice extends Entity {
  number: number
  type: PurchaseType
  supplierId: string
  date: string
  items: LineItem[]
  /** Supplier discount, entered either as a fixed amount or as a percentage of the subtotal. */
  discountType?: DiscountType
  discountValue?: number
  subtotal?: number
  discount?: number
  total: number
  paid: number
  notes?: string
}

export type PaymentMethod = 'cash' | 'bank' | 'vodafone' | 'credit'
export const PAYMENT_METHODS: PaymentMethod[] = ['cash', 'bank', 'vodafone', 'credit']

export interface Sale extends Entity {
  number: number
  customerId: string
  userId: string
  paymentMethod: PaymentMethod
  items: LineItem[]
  subtotal: number
  /** How the cashier entered the discount; `discount` is the resulting amount. */
  discountType?: DiscountType
  discountValue?: number
  discount: number
  total: number
  /** Cash handed over by the customer, and the change given back (cash sales only). */
  received?: number
  change?: number
  /** Credit sales only: what the customer paid at the till; the rest goes on their balance. */
  paid?: number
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

/* ---------------------------------------------------------------- fixed records */

export const WALK_IN_ID = 'walk-in'
export const ADMIN_ROLE_ID = 'role-admin'
export const CASHIER_ROLE_ID = 'role-cashier'
export const GENERAL_CATEGORY_ID = 'cat-general'

/** Every collection the API serves, keyed by its URL name. */
export interface Collections {
  roles: Role
  users: User
  products: Product
  categories: Category
  suppliers: Supplier
  purchases: PurchaseInvoice
  customers: Customer
  sales: Sale
  'sale-returns': SaleReturn
  'treasury-moves': TreasuryMove
  quotes: Quote
  'customer-payments': CustomerPayment
  'supplier-payments': SupplierPayment
}
export type CollectionName = keyof Collections

/** What every write returns: records that were created or changed, and ids that were removed. */
export interface Changes {
  upserted?: Partial<{ [K in CollectionName]: Collections[K][] }>
  removed?: Partial<Record<CollectionName, string[]>>
}

/* ---------------------------------------------------------------- math */

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

export const sumItems = (items: LineItem[]) => items.reduce((s, i) => s + i.qty * i.price, 0)

/** Discount in money for a subtotal, whether it was entered as an amount or a percentage. */
export function purchaseDiscount(subtotal: number, type: DiscountType = 'amount', value = 0) {
  const v = Math.max(0, value || 0)
  const d = type === 'percent' ? (subtotal * Math.min(100, v)) / 100 : v
  return +Math.min(subtotal, d).toFixed(2)
}

/** What a credit sale still owes: total minus what was paid at the till. */
export const saleDue = (s: Pick<Sale, 'paymentMethod' | 'total' | 'paid'>) =>
  s.paymentMethod === 'credit' ? Math.max(0, s.total - (s.paid ?? 0)) : 0

/** Refund for returned lines: the invoice discount is spread over them. */
export function returnTotal(sale: Pick<Sale, 'subtotal' | 'total'>, items: LineItem[]) {
  const ratio = sale.subtotal ? sale.total / sale.subtotal : 1
  return +(sumItems(items) * ratio).toFixed(2)
}

/** Customer balance: opening + unpaid credit sales - refunds on credit sales - payments. */
export function customerBalance(
  opening: number,
  sales: Pick<Sale, 'id' | 'paymentMethod' | 'total' | 'paid'>[],
  returns: Pick<SaleReturn, 'saleId' | 'total'>[],
  payments: Pick<CustomerPayment, 'amount'>[],
) {
  const creditIds = new Set(sales.filter((s) => s.paymentMethod === 'credit').map((s) => s.id))
  const creditReturns = returns.filter((r) => creditIds.has(r.saleId)).reduce((s, r) => s + r.total, 0)
  const paid = payments.reduce((s, p) => s + p.amount, 0)
  return round2(opening + sales.reduce((s, x) => s + saleDue(x), 0) - creditReturns - paid)
}

/** Supplier balance: opening + purchases - returns - what was paid (on invoices and separately). */
export function supplierBalance(
  opening: number,
  invoices: Pick<PurchaseInvoice, 'type' | 'total' | 'paid'>[],
  payments: Pick<SupplierPayment, 'amount'>[],
) {
  const bought = invoices.filter((p) => p.type === 'purchase').reduce((s, p) => s + p.total, 0)
  const returned = invoices.filter((p) => p.type === 'return').reduce((s, p) => s + p.total, 0)
  const paymentsTotal = payments.reduce((s, p) => s + p.amount, 0)
  const paid = invoices.reduce((s, p) => s + (p.type === 'purchase' ? p.paid : -p.paid), 0) + paymentsTotal
  return { bought, returned, paid, paymentsTotal, balance: round2(opening + bought - returned - paid) }
}
