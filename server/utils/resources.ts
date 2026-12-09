import { z } from 'zod'
import type { Model } from 'mongoose'
import type { CollectionName, Changes } from '#shared/models'
import { GENERAL_CATEGORY_ID, WALK_IN_ID, QUOTE_STATUSES, sumItems, round2 } from '#shared/models'
import { ALL_PERMISSIONS, type Permission } from '#shared/permissions'
import { MODELS, Product, Purchase, Sale, SupplierPayment, UserModel } from '../models'

/* ---------------------------------------------------------------- shared field rules */

export const zId = z.string().trim().min(1).max(100)
export const zMoney = z.coerce.number().finite().min(0)
export const zText = (max = 500) => z.string().trim().max(max)
export const zOptText = (max = 500) => zText(max).optional().transform((v) => v || undefined)
export const zLineItems = z
  .array(z.object({ productId: zId, qty: z.coerce.number().int().positive(), price: zMoney }))
  .min(1)
export const zDate = z.string().regex(/^\d{4}-\d{2}-\d{2}/)

/* ---------------------------------------------------------------- resource contract */

type Rule = Permission[] | false // [] = any signed-in user, false = not through the generic API
type Doc = Record<string, any>

export interface HookContext {
  auth: AuthContext
  /** The stored record (update and remove only). */
  existing?: Doc
}

export interface Resource {
  model: Model<any>
  read: Permission[]
  create: Rule
  update: Rule
  remove: Rule
  /** Validates the body on create; update uses the same schema with every field optional. */
  schema?: z.ZodObject<any>
  /** Assign the next invoice number on create. */
  numbered?: boolean
  /** Derive or transform fields before saving (totals, password hashing, locks). */
  prepare?: (data: Doc, ctx: HookContext) => Promise<Doc> | Doc
  /** Runs before a delete; may refuse (throw) or move dependants. Returns what else changed. */
  beforeRemove?: (doc: Doc, ctx: HookContext) => Promise<Changes | void>
}

/* ---------------------------------------------------------------- schemas */

const productSchema = z.object({
  name: zText(200).min(1),
  stock: z.coerce.number().int().min(0).default(0),
  salePrice: zMoney,
  purchasePrice: zMoney,
  code: z.string().trim().regex(/^[A-Za-z0-9-]{1,64}$/),
  codeType: z.enum(['qr', 'barcode']).default('qr'),
  supplierId: z.string().trim().max(100).default(''),
  // The general category only stands alone: it is dropped once any other category is chosen.
  categoryIds: z
    .array(zId)
    .min(1)
    .max(50)
    .default([GENERAL_CATEGORY_ID])
    .transform((ids) => (ids.some((id) => id !== GENERAL_CATEGORY_ID) ? ids.filter((id) => id !== GENERAL_CATEGORY_ID) : ids)),
  minStock: z.coerce.number().int().min(0).default(5),
})

const categorySchema = z.object({ name: zText(100).min(1), description: zOptText() })

const supplierSchema = z.object({
  company: zText(200).min(1),
  contact: zText(200).default(''),
  phone: zText(40).default(''),
  openingBalance: z.coerce.number().finite().default(0),
  notes: zOptText(),
})

const customerSchema = z.object({
  name: zText(200).min(1),
  phone: zText(40).default(''),
  address: zOptText(),
  type: z.enum(['cash', 'credit']).default('credit'),
  openingBalance: z.coerce.number().finite().default(0),
  creditLimit: zMoney.optional(),
})

const quoteSchema = z.object({
  customerName: zText(200).default(''),
  phone: zOptText(40),
  date: zDate,
  validUntil: zDate,
  items: zLineItems,
  discount: zMoney.default(0),
  status: z.enum(QUOTE_STATUSES as [string, ...string[]]).default('draft'),
  notes: zOptText(),
  userId: zId.optional(),
  saleId: zId.optional(),
})

const userSchema = z.object({
  name: zText(120).min(1),
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{1,40}$/),
  password: z.string().min(6).max(200).optional(),
  roleId: zText(100).default(''),
  permissions: z.array(z.enum(ALL_PERMISSIONS)).optional(),
  active: z.boolean().default(true),
  treasury: z.coerce.number().finite().optional(),
})

/* ---------------------------------------------------------------- hooks */

async function refuseIfUsed(model: Model<any>, filter: Doc) {
  if (await model.exists(filter)) throw apiError('in-use')
}

/* ---------------------------------------------------------------- registry */

const readonly = { create: false, update: false, remove: false } as const

export const RESOURCES: Record<CollectionName, Resource> = {
  roles: { model: MODELS.roles, read: [], ...readonly },

  users: {
    model: UserModel,
    read: [],
    create: ['users_manage'],
    update: ['users_manage'],
    remove: ['users_manage'],
    schema: userSchema,
    async prepare(data, { auth, existing }) {
      const { password, ...rest } = data
      if (!existing && !password) throw apiError('invalid', 'Password required')
      if (existing?.id === auth.user.id) {
        // Nobody can lock themselves out.
        if (rest.active === false) throw apiError('locked', 'Cannot disable yourself')
        if (rest.permissions && !rest.permissions.includes('users_manage')) throw apiError('locked', 'Cannot remove own access')
      }
      return password ? { ...rest, passwordHash: await hashPassword(password) } : rest
    },
    async beforeRemove(doc, { auth }) {
      if (doc.id === auth.user.id) throw apiError('locked', 'Cannot delete yourself')
    },
  },

  products: {
    model: Product,
    read: [],
    create: ['products_manage'],
    update: ['products_manage'],
    remove: ['products_manage'],
    schema: productSchema,
  },

  categories: {
    model: MODELS.categories,
    read: [],
    create: ['products_manage'],
    update: ['products_manage'],
    remove: ['products_manage'],
    schema: categorySchema,
    prepare(data, { existing }) {
      // The general category keeps its (translated) name; only its description can change.
      if (existing?.system) delete data.name
      return data
    },
    async beforeRemove(doc) {
      if (doc.system) throw apiError('locked')
      const filter = { $or: [{ categoryIds: doc.id }, { categoryId: doc.id, categoryIds: { $in: [null, []] } }] }
      const moved = await Product.find(filter, { _id: 1 }).lean()
      const ids = moved.map((p) => p._id as string)
      // Legacy products only have categoryId: give them categoryIds first so the pull below covers both.
      await Product.updateMany({ _id: { $in: ids }, categoryIds: { $in: [null, []] } }, { categoryIds: [doc.id] })
      await Product.updateMany({ _id: { $in: ids } }, { $pull: { categoryIds: doc.id } })
      await Product.updateMany({ _id: { $in: ids }, categoryIds: { $size: 0 } }, { categoryIds: [GENERAL_CATEGORY_ID] })
      return { upserted: { products: await findJson(Product, moved.map((p) => p._id as string)) } }
    },
  },

  suppliers: {
    model: MODELS.suppliers,
    read: ['suppliers_manage', 'purchases_manage', 'products_manage'],
    create: ['suppliers_manage'],
    update: ['suppliers_manage'],
    remove: ['suppliers_manage'],
    schema: supplierSchema,
    async beforeRemove(doc) {
      await refuseIfUsed(Purchase, { supplierId: doc.id })
      await refuseIfUsed(SupplierPayment, { supplierId: doc.id })
    },
  },

  customers: {
    model: MODELS.customers,
    read: [],
    create: ['customers_create'],
    update: ['customers_edit'],
    remove: ['customers_edit'],
    schema: customerSchema,
    prepare(data, { existing }) {
      if (existing?.system) throw apiError('locked')
      return data
    },
    async beforeRemove(doc) {
      if (doc.id === WALK_IN_ID || doc.system) throw apiError('locked')
      await refuseIfUsed(Sale, { customerId: doc.id })
    },
  },

  quotes: {
    model: MODELS.quotes,
    read: ['quotes_manage', 'sales_create'],
    create: ['quotes_manage'],
    update: ['quotes_manage'],
    remove: ['quotes_manage'],
    schema: quoteSchema,
    numbered: true,
    prepare(data, { auth, existing }) {
      if (data.validUntil && data.date && data.validUntil < data.date) throw apiError('invalid', 'validUntil before date')
      const items = data.items ?? existing?.items
      if (data.items || data.discount !== undefined) {
        const subtotal = round2(sumItems(items))
        const discount = Math.min(data.discount ?? existing?.discount ?? 0, subtotal)
        Object.assign(data, { subtotal, discount, total: round2(subtotal - discount) })
      }
      if (!existing) data.userId = auth.user.id
      return data
    },
  },

  // Money and stock documents: written only through their own endpoints.
  purchases: { model: Purchase, read: ['purchases_manage', 'suppliers_manage', 'products_manage', 'products_movement'], ...readonly },
  sales: { model: Sale, read: [], ...readonly },
  'sale-returns': { model: MODELS['sale-returns'], read: [], ...readonly },
  'treasury-moves': { model: MODELS['treasury-moves'], read: ['users_manage', 'treasury_view'], ...readonly },
  'customer-payments': { model: MODELS['customer-payments'], read: [], ...readonly },
  'supplier-payments': { model: SupplierPayment, read: ['suppliers_manage', 'purchases_manage'], ...readonly },
}

export function getResource(name: string | undefined): [CollectionName, Resource] {
  if (!name || !(name in RESOURCES)) throw apiError('not-found', `Unknown resource ${name}`)
  return [name as CollectionName, RESOURCES[name as CollectionName]]
}

/** True when the user may read a resource (an empty list means any signed-in user). */
export const canRead = (r: Resource, auth: AuthContext) => !r.read.length || r.read.some(auth.can)
