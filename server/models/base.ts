import { randomUUID } from 'node:crypto'
import mongoose, { Schema, type Model, type SchemaDefinition } from 'mongoose'

/** Strips Mongo internals so documents leave the API in the same shape the dashboard uses. */
function toClient(_doc: unknown, ret: Record<string, any>) {
  ret.id = ret._id
  delete ret._id
  delete ret.__v
  delete ret.passwordHash
  for (const k of ['createdAt', 'updatedAt'] as const) if (ret[k] instanceof Date) ret[k] = ret[k].toISOString()
  return ret
}

/**
 * Every model gets a string id (so fixed records such as "walk-in" keep their id),
 * createdAt/updatedAt, and a clean JSON shape. Safe to call again on hot reload.
 */
export function defineModel<_T = unknown>(name: string, collection: string, definition: SchemaDefinition, indexes: Record<string, 1 | -1>[] = []): Model<any> {
  // Typed as Model<any> on purpose: Mongoose's deep inference makes type checking explode.
  // The record shapes the API returns are the shared types in shared/models.ts.
  const existing = mongoose.models[name]
  if (existing) return existing

  const schema = new Schema<any>(
    { _id: { type: String, default: () => randomUUID() }, ...definition },
    { collection, timestamps: true, versionKey: false, minimize: false, toJSON: { transform: toClient }, toObject: { transform: toClient } },
  )
  for (const index of indexes) schema.index(index)
  return mongoose.model<any>(name, schema) as Model<any>
}

/** Line items are embedded, without their own ids. */
export const lineItemSchema = new Schema(
  { productId: { type: String, required: true }, qty: { type: Number, required: true }, price: { type: Number, required: true } },
  { _id: false },
)
