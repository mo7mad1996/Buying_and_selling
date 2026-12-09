import { z } from 'zod'
import { returnTotal, type Changes, type LineItem } from '#shared/models'
import { Sale, SaleReturn } from '../../models'

const schema = z.object({ saleId: zId, items: zLineItems, reason: zOptText() })

const qtyBy = (items: LineItem[]) => items.reduce((m, i) => m.set(i.productId, (m.get(i.productId) ?? 0) + i.qty), new Map<string, number>())

/**
 * POST /api/sale-returns - puts returned items back on the shelf. Cash-type sales are
 * refunded from the drawer of the user doing the return; credit sales lower the customer's balance.
 */
export default defineEventHandler(async (event) => {
  const auth = await requireAuth(event, 'returns_manage')
  const body = await readValid(event, schema)
  const sale = await Sale.findById(body.saleId)
  if (!sale) throw apiError('not-found', 'Sale not found')

  // Never return more than was sold minus what was already returned. Prices come from the invoice.
  const sold = qtyBy(sale.items)
  const already = qtyBy((await SaleReturn.find({ saleId: sale.id }).lean()).flatMap((r) => r.items))
  const items: LineItem[] = []
  for (const [productId, qty] of qtyBy(body.items)) {
    const left = (sold.get(productId) ?? 0) - (already.get(productId) ?? 0)
    if (qty > left) throw apiError('too-much', 'Return exceeds what is left on the invoice', { productId, left })
    const price = sale.items.find((l: LineItem) => l.productId === productId)!.price
    items.push({ productId, qty, price })
  }

  const total = returnTotal(sale, items)
  const doc = await SaleReturn.create({
    number: await nextNumber(SaleReturn),
    saleId: sale.id,
    userId: auth.user.id,
    items,
    total,
    reason: body.reason,
    date: new Date().toISOString(),
  })

  const products = await adjustStock(items, 1)
  const user = sale.paymentMethod !== 'credit' ? await adjustTreasury(auth.user.id, -total) : null
  const changes: Changes = { upserted: { 'sale-returns': [doc.toJSON()], products, users: user ? [user] : [] } }
  return { data: doc.toJSON(), changes }
})
