import type { Model } from 'mongoose'
import type { CollectionName, Collections, User } from '#shared/models'
import { ALL_PERMISSIONS } from '#shared/permissions'
import { defineModel, lineItemSchema } from './base'

const money = { type: Number, default: 0 }
const str = { type: String, default: '' }
const optStr = { type: String }
const requiredStr = { type: String, required: true }
const isoNow = { type: String, default: () => new Date().toISOString() }

/** Stored user: the API never returns passwordHash (see base.ts). */
export type UserDoc = User & { passwordHash: string }

export const Role = defineModel<Collections['roles']>('Role', 'roles', {
  name: requiredStr,
  permissions: { type: [String], enum: ALL_PERMISSIONS, default: [] },
  system: Boolean,
})

export const UserModel = defineModel<UserDoc>('User', 'users', {
  name: requiredStr,
  username: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  roleId: str,
  permissions: { type: [String], enum: ALL_PERMISSIONS, default: undefined },
  active: { type: Boolean, default: true },
  treasury: money,
})

export const Product = defineModel<Collections['products']>(
  'Product',
  'products',
  {
    name: requiredStr,
    stock: { type: Number, default: 0, min: 0 },
    salePrice: money,
    purchasePrice: money,
    code: { type: String, required: true, unique: true, trim: true },
    codeType: { type: String, enum: ['qr', 'barcode'], default: 'qr' },
    supplierId: optStr,
    categoryId: optStr,
    categoryIds: { type: [String], default: undefined },
    minStock: { type: Number, default: 5 },
  },
  [{ categoryId: 1 }, { categoryIds: 1 }, { supplierId: 1 }],
)

export const Category = defineModel<Collections['categories']>('Category', 'categories', {
  name: requiredStr,
  description: optStr,
  system: Boolean,
})

export const Supplier = defineModel<Collections['suppliers']>('Supplier', 'suppliers', {
  company: requiredStr,
  contact: str,
  phone: str,
  openingBalance: money,
  notes: optStr,
})

export const Customer = defineModel<Collections['customers']>('Customer', 'customers', {
  name: requiredStr,
  phone: str,
  address: optStr,
  type: { type: String, enum: ['cash', 'credit'], default: 'credit' },
  openingBalance: money,
  creditLimit: Number,
  system: Boolean,
})

export const Purchase = defineModel<Collections['purchases']>(
  'Purchase',
  'purchases',
  {
    number: { type: Number, required: true, unique: true },
    type: { type: String, enum: ['purchase', 'return'], required: true },
    supplierId: requiredStr,
    date: requiredStr,
    items: { type: [lineItemSchema], default: [] },
    discountType: { type: String, enum: ['amount', 'percent'], default: 'amount' },
    discountValue: money,
    subtotal: money,
    discount: money,
    total: money,
    paid: money,
    notes: optStr,
  },
  [{ supplierId: 1 }],
)

export const Sale = defineModel<Collections['sales']>(
  'Sale',
  'sales',
  {
    number: { type: Number, required: true, unique: true },
    customerId: requiredStr,
    userId: requiredStr,
    paymentMethod: { type: String, enum: ['cash', 'bank', 'vodafone', 'credit'], required: true },
    items: { type: [lineItemSchema], default: [] },
    subtotal: money,
    discountType: { type: String, enum: ['amount', 'percent'], default: 'amount' },
    discountValue: money,
    discount: money,
    total: money,
    received: Number,
    change: Number,
    paid: Number,
    date: isoNow,
  },
  [{ customerId: 1 }, { date: -1 }],
)

export const SaleReturn = defineModel<Collections['sale-returns']>(
  'SaleReturn',
  'sale_returns',
  {
    number: { type: Number, required: true, unique: true },
    saleId: requiredStr,
    userId: requiredStr,
    items: { type: [lineItemSchema], default: [] },
    total: money,
    reason: optStr,
    date: isoNow,
  },
  [{ saleId: 1 }],
)

export const TreasuryMove = defineModel<Collections['treasury-moves']>('TreasuryMove', 'treasury_moves', {
  type: { type: String, enum: ['receive', 'transfer'], required: true },
  fromUserId: requiredStr,
  toUserId: requiredStr,
  amount: { type: Number, required: true },
  byUserId: requiredStr,
  note: optStr,
  date: isoNow,
})

export const Quote = defineModel<Collections['quotes']>('Quote', 'quotes', {
  number: { type: Number, required: true, unique: true },
  customerName: str,
  phone: optStr,
  date: requiredStr,
  validUntil: requiredStr,
  items: { type: [lineItemSchema], default: [] },
  subtotal: money,
  discount: money,
  total: money,
  status: { type: String, enum: ['draft', 'sent', 'accepted', 'rejected'], default: 'draft' },
  notes: optStr,
  userId: requiredStr,
  saleId: optStr,
})

export const CustomerPayment = defineModel<Collections['customer-payments']>(
  'CustomerPayment',
  'customer_payments',
  { customerId: requiredStr, amount: { type: Number, required: true }, userId: requiredStr, note: optStr, date: isoNow },
  [{ customerId: 1 }],
)

export const SupplierPayment = defineModel<Collections['supplier-payments']>(
  'SupplierPayment',
  'supplier_payments',
  { supplierId: requiredStr, amount: { type: Number, required: true }, userId: requiredStr, note: optStr, date: isoNow },
  [{ supplierId: 1 }],
)

/**
 * The organization this install belongs to. One record only: created at server start from the
 * `secret` file, and holds the subscription end (`expired`, Unix ms) and the vendor password.
 * Not part of MODELS: it never goes through the generic API.
 */
export const Business = defineModel('Business', 'business', {
  // Empty until activation fills it in (the initial organization comes from the secret file).
  name: str,
  expired: { type: Number, default: 0 },
  // false while the initial organization waits for /trueemit/new_client; older records count as activated.
  activated: { type: Boolean, default: true },
  passwordHash: { type: String, required: true },
  logo: str,
  phone: str,
  cr: str,
  address: str,
  website_url: str,
  tiktok: str,
  twitter: str,
})

/** Sequential invoice numbers, one counter per collection. */
export const Counter = defineModel<{ id: string; seq: number }>('Counter', 'counters', { seq: { type: Number, default: 0 } })

/** URL name -> model. The generic API and the bootstrap call both read from this. */
export const MODELS: { [K in CollectionName]: Model<any> } = {
  roles: Role,
  users: UserModel,
  products: Product,
  categories: Category,
  suppliers: Supplier,
  purchases: Purchase,
  customers: Customer,
  sales: Sale,
  'sale-returns': SaleReturn,
  'treasury-moves': TreasuryMove,
  quotes: Quote,
  'customer-payments': CustomerPayment,
  'supplier-payments': SupplierPayment,
}
