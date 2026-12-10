/** Arabic month names with Latin digits (typing stays easy), day-first English otherwise. */
export const datePickerLocale = (code: string) => (code === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB')

export type DateRange = readonly [from: string, to: string]
export type QuickRange = 'all' | 'today' | 'yesterday' | 'last7' | 'last30' | 'thisMonth' | 'lastMonth' | 'thisYear'

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export function quickRange(key: QuickRange, now = new Date()): DateRange {
  const y = now.getFullYear()
  const m = now.getMonth()
  const today = iso(now)
  const back = (days: number) => iso(new Date(y, m, now.getDate() - days))
  switch (key) {
    case 'all':
      return ['', '']
    case 'today':
      return [today, today]
    case 'yesterday':
      return [back(1), back(1)]
    case 'last7':
      return [back(6), today]
    case 'last30':
      return [back(29), today]
    case 'thisMonth':
      return [iso(new Date(y, m, 1)), today]
    case 'lastMonth':
      return [iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))]
    case 'thisYear':
      return [iso(new Date(y, 0, 1)), today]
  }
}
