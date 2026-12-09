import type { CollectionName } from '#shared/models'

/** GET /api/bootstrap - every collection the user may read, in one round trip. */
export default defineEventHandler(async (event) => {
  const auth = await requireAuth(event)
  const entries = await Promise.all(
    (Object.entries(RESOURCES) as [CollectionName, Resource][])
      .filter(([, res]) => canRead(res, auth))
      .map(async ([name, res]) => [name, (await res.model.find().sort({ createdAt: -1 })).map((d) => d.toJSON())] as const),
  )
  return { user: auth.user, permissions: auth.permissions, collections: Object.fromEntries(entries) }
})
