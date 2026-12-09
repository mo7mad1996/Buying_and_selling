import type { Model } from 'mongoose'
import type { LineItem, Product as ProductT, User } from '#shared/models'
import { Counter, Product, UserModel } from '../models'

/**
 * Stock and drawer movements. They use atomic, server-side updates so two tills
 * selling at the same moment can't overwrite each other's numbers.
 */

/** Adds (sign 1) or removes (sign -1) the line quantities from stock. Stock never goes below zero. */
export async function adjustStock(items: LineItem[], sign: 1 | -1): Promise<ProductT[]> {
  const delta = new Map<string, number>()
  for (const l of items) delta.set(l.productId, (delta.get(l.productId) ?? 0) + sign * Math.abs(l.qty))
  if (!delta.size) return []

  await Product.collection.bulkWrite(
    [...delta].map(([id, d]) => ({
      updateOne: {
        filter: { _id: id as any },
        update: [{ $set: { stock: { $max: [0, { $add: ['$stock', d] }] }, updatedAt: '$$NOW' } }],
      },
    })),
  )
  return findJson(Product, [...delta.keys()])
}

/** Changes a user's drawer. With `guard`, a withdrawal fails (returns null) if the drawer holds less. */
export async function adjustTreasury(userId: string, delta: number, guard = false): Promise<User | null> {
  const filter: Record<string, unknown> = { _id: userId }
  if (guard && delta < 0) filter.treasury = { $gte: -delta }
  const res = await UserModel.collection.updateOne(filter as any, [
    { $set: { treasury: { $round: [{ $add: ['$treasury', delta] }, 2] }, updatedAt: '$$NOW' } },
  ])
  if (!res.matchedCount) return null
  return (await UserModel.findById(userId))!.toJSON() as User
}

/** Next sequential number for an invoice-like collection, safe under concurrent requests. */
export async function nextNumber(model: Model<any>): Promise<number> {
  const key = model.collection.collectionName
  // First use: start after the highest number already stored (e.g. imported data).
  if (!(await Counter.exists({ _id: key }))) {
    const top = await model.findOne({}, { number: 1 }).sort({ number: -1 }).lean<{ number?: number }>()
    await Counter.updateOne({ _id: key }, { $max: { seq: top?.number ?? 0 } }, { upsert: true })
  }
  const counter = await Counter.findOneAndUpdate({ _id: key }, { $inc: { seq: 1 } }, { returnDocument: 'after', upsert: true }).lean<{ seq: number }>()
  return counter!.seq
}

/** Documents by id, in their JSON (client) shape. */
export async function findJson<T>(model: Model<any>, ids: string[]): Promise<T[]> {
  if (!ids.length) return []
  const docs = await model.find({ _id: { $in: ids } })
  return docs.map((d) => d.toJSON() as T)
}
