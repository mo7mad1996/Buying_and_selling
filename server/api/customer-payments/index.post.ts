import { z } from 'zod'
import { customerBalance } from '#shared/models'
import { Customer, CustomerPayment, Sale, SaleReturn } from '../../models'

const schema = z.object({ customerId: zId, amount: zMoney.positive(), note: zOptText() })

/** POST /api/customer-payments - a customer pays towards their balance; the cash goes into the receiver's drawer. */
export default defineEventHandler(async (event) => {
  const auth = await requireAuth(event, 'customers_pay')
  const { customerId, amount, note } = await readValid(event, schema)
  const customer = await Customer.findById(customerId).lean<{ openingBalance?: number }>()
  if (!customer) throw apiError('not-found')

  const sales = (await Sale.find({ customerId }).lean()).map((s: any) => ({ ...s, id: s._id as string }))
  const returns = await SaleReturn.find({ saleId: { $in: sales.map((s) => s.id) } }).lean()
  const payments = await CustomerPayment.find({ customerId }).lean()
  const balance = customerBalance(customer.openingBalance ?? 0, sales, returns, payments)
  if (amount > balance) throw apiError('too-much', 'More than the balance', { balance })

  const doc = await CustomerPayment.create({ customerId, amount, note, userId: auth.user.id, date: new Date().toISOString() })
  const user = await adjustTreasury(auth.user.id, amount)
  return { data: doc.toJSON(), changes: { upserted: { 'customer-payments': [doc.toJSON()], users: user ? [user] : [] } } }
})
