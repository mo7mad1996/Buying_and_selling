import { Purchase } from '../../models'

/** DELETE /api/purchases/:id - removes an invoice and reverses its stock effect. */
export default defineEventHandler(async (event) => {
  await requireAuth(event, 'purchases_manage')
  const doc = await Purchase.findById(getRouterParam(event, 'id'))
  if (!doc) throw apiError('not-found')
  const products = await adjustStock(doc.items, stockSign(doc.type) === 1 ? -1 : 1)
  await doc.deleteOne()
  return { data: { id: doc.id }, changes: { upserted: { products }, removed: { purchases: [doc.id] } } }
})
