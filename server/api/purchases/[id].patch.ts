import { Product, Purchase } from '../../models'

/** PATCH /api/purchases/:id - edits an invoice: undoes its old stock effect, then applies the new one. */
export default defineEventHandler(async (event) => {
  await requireAuth(event, 'purchases_manage')
  const doc = await Purchase.findById(getRouterParam(event, 'id'))
  if (!doc) throw apiError('not-found')
  const input = await readValid(event, purchaseSchema)
  const oldItems = doc.items.map((l: any) => ({ productId: l.productId, qty: l.qty, price: l.price }))

  await adjustStock(oldItems, stockSign(doc.type) === 1 ? -1 : 1)
  await adjustStock(input.items, stockSign(input.type))
  doc.set({ ...input, ...purchaseTotals(input) })
  await doc.save()

  const products = await findJson(Product, productIdsOf(oldItems, input.items))
  return { data: doc.toJSON(), changes: { upserted: { purchases: [doc.toJSON()], products } } }
})
