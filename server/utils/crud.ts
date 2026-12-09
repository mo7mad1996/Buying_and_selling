import type { H3Event } from 'h3'
import type { Changes, CollectionName } from '#shared/models'
import type { Permission } from '#shared/permissions'

/**
 * Generic list / create / update / delete for every resource in RESOURCES.
 * Each write answers with `{ data, changes }` so the dashboard can merge the result
 * (and anything a hook touched) into its local cache without reloading.
 */

function allow(rule: Permission[] | false, auth: AuthContext) {
  if (rule === false) throw apiError('forbidden', 'Use the dedicated endpoint')
  if (rule.length && !rule.some(auth.can)) throw apiError('forbidden')
}

/**
 * /api/<resource>[/<id>] from the URL itself: when a resource also has its own route folder
 * (e.g. server/api/purchases/), Nitro can reach these handlers without the route params.
 */
function segments(event: H3Event) {
  const [resource, id] = event.path.split('?')[0]!.replace(/^\/api\//, '').split('/').map(decodeURIComponent)
  return [resource, id] as const
}

const merge = (name: CollectionName, doc: unknown, extra?: Changes | void): Changes => ({
  upserted: { ...extra?.upserted, [name]: [...((extra?.upserted?.[name] as unknown[]) ?? []), doc] },
  removed: extra?.removed,
})

export async function listResource(event: H3Event) {
  const auth = await requireAuth(event)
  const [, res] = getResource(segments(event)[0])
  if (!canRead(res, auth)) throw apiError('forbidden')
  const docs = await res.model.find().sort({ createdAt: -1 })
  return docs.map((d) => d.toJSON())
}

export async function createResource(event: H3Event) {
  const auth = await requireAuth(event)
  const [name, res] = getResource(segments(event)[0])
  allow(res.create, auth)
  let data: Record<string, any> = res.schema ? await readValid(event, res.schema) : {}
  if (res.prepare) data = await res.prepare(data, { auth })
  if (res.numbered) data.number = await nextNumber(res.model)
  try {
    const doc = await res.model.create(data)
    return { data: doc.toJSON(), changes: merge(name, doc.toJSON()) }
  } catch (err) {
    fromMongoError(err)
  }
}

export async function updateResource(event: H3Event) {
  const auth = await requireAuth(event)
  const [name, res] = getResource(segments(event)[0])
  allow(res.update, auth)
  const existing = await res.model.findById(segments(event)[1])
  if (!existing) throw apiError('not-found')
  // Only the fields sent are validated and changed; defaults are not re-applied on update.
  let data: Record<string, any> = res.schema ? await readValid(event, partialNoDefaults(res.schema)) : {}
  for (const k of Object.keys(data)) if (data[k] === undefined) delete data[k]
  if (res.prepare) data = await res.prepare(data, { auth, existing: existing.toJSON() })
  try {
    existing.set(data)
    await existing.save()
    return { data: existing.toJSON(), changes: merge(name, existing.toJSON()) }
  } catch (err) {
    fromMongoError(err)
  }
}

export async function removeResource(event: H3Event) {
  const auth = await requireAuth(event)
  const [name, res] = getResource(segments(event)[0])
  allow(res.remove, auth)
  const existing = await res.model.findById(segments(event)[1])
  if (!existing) throw apiError('not-found')
  const extra = await res.beforeRemove?.(existing.toJSON(), { auth, existing: existing.toJSON() })
  await existing.deleteOne()
  const changes: Changes = { upserted: extra?.upserted, removed: { ...extra?.removed, [name]: [existing.id] } }
  return { data: { id: existing.id }, changes }
}

/** Every field optional and without defaults, so a PATCH never resets fields it didn't send. */
function partialNoDefaults(schema: import('zod').ZodObject<any>) {
  const shape = Object.fromEntries(
    Object.entries(schema.shape).map(([k, v]) => {
      let t = v as any
      while (t?.def?.type === 'default') t = t.def.innerType
      return [k, t.optional()]
    }),
  )
  return schema.extend(shape)
}
