import { z } from 'zod'
import { PAYMENT_METHODS, WALK_IN_ID, round2, sumItems, type Changes } from '#shared/models'
import { Customer, Quote, Sale } from '../../models'

const schema = z.object({
  customerId: zId.default(WALK_IN_ID),
  paymentMethod: z.enum(PAYMENT_METHODS as [string, ...string[]]),
  items: zLineItems,
  discount: zMoney.default(0),
  received: zMoney.optional(),
  paid: zMoney.optional(),
  /** Set when the sale comes from a quotation; the quote is marked accepted. */
  quoteId: zId.optional(),
})

/**
 * POST /api/sales - completes a sale: takes the stock off the shelf and puts the money
 * (or, on credit, what was paid now) into the cashier's drawer.
 */
export default defineEventHandler(async (event) => {
  const auth = await requireAuth(event, 'sales_create')
  const body = await readValid(event, schema)
  const credit = body.paymentMethod === 'credit'

  if (credit && body.customerId === WALK_IN_ID) throw apiError('invalid', 'Credit needs a registered customer')
  if (!(await Customer.exists({ _id: body.customerId }))) throw apiError('not-found', 'Customer not found')

  const subtotal = round2(sumItems(body.items))
  const discount = Math.min(body.discount, subtotal)
  const total = round2(subtotal - discount)
  // Credit sales may take a part payment now; everything else is paid in full.
  const paid = credit ? Math.min(total, body.paid ?? 0) : undefined
  const cash = body.paymentMethod === 'cash'
  const received = cash ? Math.max(body.received ?? total, total) : undefined

  const sale = await Sale.create({
    number: await nextNumber(Sale),
    customerId: body.customerId,
    userId: auth.user.id,
    paymentMethod: body.paymentMethod,
    items: body.items,
    subtotal,
    discount,
    total,
    received,
    change: received !== undefined ? round2(received - total) : undefined,
    paid,
    date: new Date().toISOString(),
  })

  const products = await adjustStock(body.items, -1)
  const user = await adjustTreasury(auth.user.id, paid ?? total)
  const changes: Changes = { upserted: { sales: [sale.toJSON()], products, users: user ? [user] : [] } }

  if (body.quoteId) {
    const quote = await Quote.findByIdAndUpdate(body.quoteId, { status: 'accepted', saleId: sale.id }, { returnDocument: 'after' })
    if (quote) changes.upserted!.quotes = [quote.toJSON()]
  }
  return { data: sale.toJSON(), changes }
})
