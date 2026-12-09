import { z } from 'zod'
import { purchaseDiscount, round2, sumItems, type LineItem, type PurchaseType } from '#shared/models'

export const purchaseSchema = z.object({
  type: z.enum(['purchase', 'return']),
  supplierId: zId,
  date: zDate,
  items: zLineItems,
  discountType: z.enum(['amount', 'percent']).default('amount'),
  discountValue: zMoney.default(0),
  paid: zMoney.default(0),
  notes: zOptText(),
})
export type PurchaseInput = z.infer<typeof purchaseSchema>

/** A purchase adds stock, a supplier return takes it away. */
export const stockSign = (type: PurchaseType): 1 | -1 => (type === 'purchase' ? 1 : -1)

/** Totals for an invoice; `paid` can't exceed the total. */
export function purchaseTotals(input: PurchaseInput) {
  const subtotal = round2(sumItems(input.items))
  const discount = purchaseDiscount(subtotal, input.discountType, input.discountValue)
  const total = round2(subtotal - discount)
  return { subtotal, discount, total, paid: Math.min(input.paid, total) }
}

/** Product ids that appear in any of the given line lists. */
export const productIdsOf = (...lists: LineItem[][]) => [...new Set(lists.flat().map((l) => l.productId))]
