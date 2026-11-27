/**
 * Tiny browser-persisted collection. Stands in for the real API until it exists:
 * swap the body of these functions for $fetch calls and the pages keep working.
 */
export interface Entity {
  id: string
  createdAt?: string
  updatedAt?: string
}

const PREFIX = 'te:'

function read<T>(storageKey: string, seed: () => T[]): T[] {
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw) return JSON.parse(raw)
  } catch {}
  const data = seed()
  localStorage.setItem(storageKey, JSON.stringify(data))
  return data
}

export function uid() {
  // randomUUID only exists on https/localhost; phones on the LAN open the app over plain http.
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6]! & 0x0f) | 0x40 // version 4
  b[8] = (b[8]! & 0x3f) | 0x80 // variant
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

export function useCollection<T extends Entity>(key: string, seed: () => T[] = () => []) {
  // Resolved now, while the Nuxt context is available; persist() runs later from event handlers.
  const storageKey = `${PREFIX}${useRuntimeConfig().public.branch || 'default'}:${key}`
  const items = useState<T[]>(`col:${key}`, () => read(storageKey, seed))

  const persist = () => localStorage.setItem(storageKey, JSON.stringify(items.value))

  const get = (id?: string | null) => items.value.find((i) => i.id === id)

  function create(data: Omit<T, 'id' | 'createdAt' | 'updatedAt'> & Partial<Entity>): T {
    const stamp = new Date().toISOString()
    const item = { ...data, id: data.id ?? uid(), createdAt: stamp, updatedAt: stamp } as T
    items.value = [item, ...items.value]
    persist()
    return item
  }

  function update(id: string, patch: Partial<T>): T | undefined {
    let updated: T | undefined
    items.value = items.value.map((i) => (i.id === id ? (updated = { ...i, ...patch, id, updatedAt: new Date().toISOString() }) : i))
    persist()
    return updated
  }

  function remove(id: string) {
    items.value = items.value.filter((i) => i.id !== id)
    persist()
  }

  /** Next sequential number for invoice-like records. */
  function nextNumber(field: keyof T = 'number' as keyof T) {
    return items.value.reduce((max, i) => Math.max(max, Number(i[field]) || 0), 0) + 1
  }

  return { items, get, create, update, remove, nextNumber }
}
