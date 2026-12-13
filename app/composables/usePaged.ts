import type { MaybeRefOrGetter, WatchSource } from 'vue'

export const PAGE_SIZE = 25

export interface Paged<T> {
  /** The rows to render: the first `shown` of the source. */
  rows: Ref<T[]>
  total: Ref<number>
  shown: Ref<number>
  hasMore: Ref<boolean>
  /** Renders the next page. */
  more: () => void
  /** Back to the first page. */
  reset: () => void
}

/**
 * Pages a list that is already in memory: renders `size` rows, then one more page each time
 * `more()` runs (ListSentinel calls it when its section scrolls into view).
 * Goes back to the first page when any `resetOn` source changes (filters, search, tabs),
 * but not when a record is saved, so the user keeps their place.
 */
export function usePaged<T>(source: MaybeRefOrGetter<T[]>, resetOn: WatchSource[] = [], size = PAGE_SIZE): Paged<T> {
  const pages = ref(1)
  const all = computed(() => toValue(source))
  const total = computed(() => all.value.length)
  const shown = computed(() => Math.min(total.value, pages.value * size))
  const rows = computed(() => all.value.slice(0, shown.value))
  const hasMore = computed(() => shown.value < total.value)
  const reset = () => (pages.value = 1)
  if (resetOn.length) watch(resetOn, reset)
  return { rows, total, shown, hasMore, more: () => hasMore.value && pages.value++, reset }
}
