import type { Category } from './useDb'

/** Category display helpers: the general category shows its name in the current language. */
export function useCategories() {
  const { t } = useI18n()
  const { categories, categoriesOf } = useDb()

  const label = (c?: Category) => (!c ? '-' : c.system ? t('categories.general') : c.name)
  const labelOf = (id?: string) => label(categories.get(id))

  /** General first, then the rest by name. */
  const sorted = computed(() =>
    [...categories.items.value].sort((a, b) => (a.system ? -1 : b.system ? 1 : a.name.localeCompare(b.name))),
  )

  return { categories, categoriesOf, label, labelOf, sorted }
}
