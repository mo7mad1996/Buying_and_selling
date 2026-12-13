<script setup lang="ts">
import type { Category } from '~/composables/useDb'

definePageMeta({ permission: 'products_manage' })

const { t } = useI18n()
const { products, deleteCategory } = useDb()
const { categories, categoriesOf, label, sorted } = useCategories()
const { num, money } = useFormat()

const q = ref('')
const list = computed(() => {
  const s = q.value.trim().toLowerCase()
  return sorted.value
    .filter((c) => !s || label(c).toLowerCase().includes(s) || (c.description ?? '').toLowerCase().includes(s))
    .map((c) => {
      const items = products.items.value.filter((p) => categoriesOf(p).includes(c.id))
      return {
        ...c,
        count: items.length,
        stockValue: items.reduce((a, p) => a + p.stock * p.purchasePrice, 0),
        low: items.filter((p) => p.stock <= (p.minStock ?? 5)).length,
      }
    })
})

const open = ref(false)
const editing = ref<Category | null>(null)
const form = reactive({ name: '', description: '' })
const error = ref('')

function openForm(c?: Category) {
  editing.value = c ?? null
  Object.assign(form, { name: c && !c.system ? c.name : '', description: c?.description ?? '' })
  error.value = ''
  open.value = true
}

function save() {
  const name = form.name.trim()
  const isSystem = editing.value?.system
  if (!isSystem) {
    if (!name) return (error.value = t('categories.nameRequired'))
    const taken = categories.items.value.some((c) => c.id !== editing.value?.id && label(c).toLowerCase() === name.toLowerCase())
    if (taken) return (error.value = t('categories.exists'))
  }
  const data = { description: form.description.trim() || undefined, ...(isSystem ? {} : { name }) }
  if (editing.value) categories.update(editing.value.id, data)
  else categories.create({ name, ...data })
  open.value = false
}

function remove(c: Category & { count: number }) {
  const msg = c.count ? t('categories.confirmDeleteMove', { name: c.name, n: c.count }) : t('common.confirmDelete', { name: c.name })
  if (confirm(msg)) deleteCategory(c.id)
}

/* Renders a page at a time; ListSentinel loads the next when it scrolls into view. */
const paged = usePaged(list, [q])
</script>

<template>
  <div class="page">
    <div class="page-head">
      <div>
        <NuxtLink to="/products" class="mb-1.5 inline-flex items-center gap-1 text-[13px] text-muted">
          <AppIcon name="lucide:chevron-right" :size="14" class="flip-ltr" />{{ $t('nav.products') }}
        </NuxtLink>
        <h1 class="display">{{ $t('categories.title') }}</h1>
        <p>{{ $t('categories.subtitle') }}</p>
      </div>
      <button class="btn" @click="openForm()"><AppIcon name="lucide:plus" :size="16" />{{ $t('categories.new') }}</button>
    </div>

    <div class="toolbar">
      <input v-model="q" class="input" :placeholder="$t('common.search')" />
      <span class="ms-auto text-[13px] text-muted tabular-nums">{{ $t('categories.count', { n: num(categories.items.value.length) }) }}</span>
    </div>

    <ul v-reveal.stagger class="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 xl:grid-cols-3">
      <li
        v-for="c in paged.rows.value"
        :key="c.id"
        class="group relative flex flex-col gap-4 rounded-2xl border border-line bg-card p-5 transition hover:-translate-y-0.5 hover:border-tool hover:shadow-float"
      >
        <div class="flex items-start gap-3">
          <span class="grid size-11 shrink-0 place-items-center rounded-xl" :class="c.system ? 'bg-btn text-btn-fg' : 'bg-paper text-ink-2'">
            <AppIcon name="lucide:tag" :size="20" />
          </span>
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-2">
              <h2 class="m-0 truncate text-[17px] font-medium tracking-[-0.2px]">{{ label(c) }}</h2>
              <span v-if="c.system" class="badge">{{ $t('categories.default') }}</span>
            </div>
            <p class="m-0 mt-0.5 line-clamp-2 text-[13px] text-muted">{{ c.description || (c.system ? $t('categories.generalHint') : '') }}</p>
          </div>
          <div class="row-actions opacity-100 transition-opacity sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
            <button class="icon-btn" :aria-label="$t('common.edit')" @click="openForm(c)"><AppIcon name="lucide:pencil" :size="16" /></button>
            <button v-if="!c.system" class="icon-btn danger" :aria-label="$t('common.delete')" @click="remove(c)"><AppIcon name="lucide:trash-2" :size="16" /></button>
          </div>
        </div>

        <dl class="m-0 grid grid-cols-3 gap-2 rounded-xl bg-surface p-3 text-center [&_dd]:m-0 [&_dt]:text-[11px] [&_dt]:text-muted">
          <div><dt>{{ $t('categories.products') }}</dt><dd class="text-lg font-medium tabular-nums">{{ num(c.count) }}</dd></div>
          <div><dt>{{ $t('products.filterLow') }}</dt><dd class="text-lg font-medium tabular-nums" :class="{ 'text-warning': c.low }">{{ num(c.low) }}</dd></div>
          <div><dt>{{ $t('categories.stockValue') }}</dt><dd class="truncate text-[13px] leading-7 font-medium tabular-nums">{{ money(c.stockValue) }}</dd></div>
        </dl>

        <NuxtLink :to="{ path: '/products', query: { category: c.id } }" class="tool justify-center">
          <AppIcon name="lucide:package" :size="16" />{{ $t('categories.viewProducts') }}
        </NuxtLink>
      </li>
      <li v-if="!list.length" class="card empty-row sm:col-span-2 xl:col-span-3">{{ $t('common.noData') }}</li>
    </ul>
    <ListSentinel :paged="paged" />

    <UiModal v-model="open" :title="editing ? $t('categories.edit') : $t('categories.new')">
      <form id="category-form" class="flex flex-col gap-4" @submit.prevent="save">
        <label class="field">
          <span>{{ $t('categories.name') }}</span>
          <input v-if="editing?.system" class="input" :value="label(editing)" disabled />
          <input v-else v-model="form.name" class="input" required autofocus />
          <small v-if="editing?.system">{{ $t('categories.generalLocked') }}</small>
        </label>
        <label class="field">
          <span>{{ $t('categories.description') }}</span>
          <textarea v-model="form.description" class="input" rows="2" />
        </label>
        <p v-if="error" class="error-box m-0">{{ error }}</p>
      </form>
      <template #footer="{ close }">
        <button class="tool" type="button" @click="close">{{ $t('common.cancel') }}</button>
        <button class="btn" type="submit" form="category-form">{{ $t('common.save') }}</button>
      </template>
    </UiModal>
  </div>
</template>
