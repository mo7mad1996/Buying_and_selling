import { Product, Purchase } from '../../models'

/**
 * POST /api/purchases - records a supplier invoice (stock in) or a supplier return (stock out).
 * On a purchase, each product's cost becomes the new unit price, and products without a
 * supplier are linked to this one.
 */
export default defineEventHandler(async (event) => {
  await requireAuth(event, 'purchases_manage')
  const input = await readValid(event, purchaseSchema)

  const doc = await Purchase.create({ ...input, ...purchaseTotals(input), number: await nextNumber(Purchase) })
  await adjustStock(input.items, stockSign(input.type))

  if (input.type === 'purchase') {
    await Product.bulkWrite(
      input.items.map((l) => ({ updateOne: { filter: { _id: l.productId }, update: { purchasePrice: l.price } } })),
    )
    await Product.updateMany(
      { _id: { $in: productIdsOf(input.items) }, $or: [{ supplierId: { $exists: false } }, { supplierId: '' }] },
      { supplierId: input.supplierId },
    )
  }

  const products = await findJson(Product, productIdsOf(input.items))
  return { data: doc.toJSON(), changes: { upserted: { purchases: [doc.toJSON()], products } } }
})
