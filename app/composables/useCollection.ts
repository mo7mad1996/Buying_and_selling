import type { Changes, CollectionName, Collections } from '#shared/models'

export type { Entity } from '#shared/models'

/** Local, reactive copy of one API collection. Shared by every component through useState. */
const stateOf = <K extends CollectionName>(name: K) => useState<Collections[K][]>(`col:${name}`, () => [])

/** Replaces whole collections (after sign-in, or a refresh). */
export function setCollections(data: Partial<{ [K in CollectionName]: Collections[K][] }>) {
  for (const [name, list] of Object.entries(data)) stateOf(name as CollectionName).value = list as never
}

/** Empties every local copy (on sign-out), so the next user never sees the previous one's data. */
export function clearCollections() {
  const states = useNuxtApp().payload.state
  for (const key of Object.keys(states)) if (key.includes('col:')) states[key] = []
}

/** Merges a write's result into the local copies: changed records are replaced, new ones go first. */
export function applyChanges(changes?: Changes) {
  for (const [name, docs] of Object.entries(changes?.upserted ?? {})) {
    const state = stateOf(name as CollectionName)
    const fresh = new Map((docs as { id: string }[]).map((d) => [d.id, d]))
    const kept = state.value.map((i) => fresh.get(i.id) ?? i)
    const added = [...fresh.values()].filter((d) => !state.value.some((i) => i.id === d.id))
    state.value = [...added, ...kept] as never
  }
  for (const [name, ids] of Object.entries(changes?.removed ?? {})) {
    const state = stateOf(name as CollectionName)
    const gone = new Set(ids)
    state.value = state.value.filter((i) => !gone.has(i.id)) as never
  }
}

/** Runs a write against the API and merges the result. Failures show a toast and resolve to null. */
export async function mutate<T>(request: () => Promise<Mutation<T>>, { quiet = false } = {}): Promise<T | null> {
  try {
    const res = await request()
    applyChanges(res.changes)
    return res.data
  } catch (err) {
    if (!quiet) useNotify().apiError(err)
    return null
  }
}

/**
 * One collection: read synchronously from the local copy, write through the API.
 * Writes resolve to the saved record, or null if the server refused (a toast explains why).
 */
export function useCollection<K extends CollectionName>(name: K) {
  type T = Collections[K]
  const items = stateOf(name)
  const get = (id?: string | null) => (id ? items.value.find((i) => i.id === id) : undefined)

  const create = (data: Partial<T> & Record<string, unknown>) =>
    mutate<T>(() => api(`/${name}`, { method: 'POST', body: data }))
  const update = (id: string, patch: Partial<T> & Record<string, unknown>) =>
    mutate<T>(() => api(`/${name}/${id}`, { method: 'PATCH', body: patch }))
  const remove = async (id: string) => !!(await mutate(() => api<Mutation<{ id: string }>>(`/${name}/${id}`, { method: 'DELETE' })))

  return { items, get, create, update, remove }
}
