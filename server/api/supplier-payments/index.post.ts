import { z } from 'zod'
import { supplierBalance } from '#shared/models'
import { Purchase, Supplier, SupplierPayment } from '../../models'

const schema = z.object({ supplierId: zId, amount: zMoney.positive(), note: zOptText() })

/** POST /api/supplier-payments - pays a supplier from the payer's drawer. Never more than owed or than the drawer holds. */
export default defineEventHandler(async (event) => {
  const auth = await requireAuth(event, 'suppliers_manage')
  const { supplierId, amount, note } = await readValid(event, schema)
  const supplier = await Supplier.findById(supplierId).lean<{ openingBalance?: number }>()
  if (!supplier) throw apiError('not-found')

  const invoices = await Purchase.find({ supplierId }).lean()
  const payments = await SupplierPayment.find({ supplierId }).lean()
  const { balance } = supplierBalance(supplier.openingBalance ?? 0, invoices as any, payments)
  if (amount > balance) throw apiError('too-much', 'More than the balance', { balance })

  // Take the money out first; this fails atomically if the drawer holds less.
  const user = await adjustTreasury(auth.user.id, -amount, true)
  if (!user) throw apiError('insufficient')
  const doc = await SupplierPayment.create({ supplierId, amount, note, userId: auth.user.id, date: new Date().toISOString() })
  return { data: doc.toJSON(), changes: { upserted: { 'supplier-payments': [doc.toJSON()], users: [user] } } }
})
