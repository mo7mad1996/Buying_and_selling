<script setup lang="ts">
import { WALK_IN_ID, type Customer } from '~/composables/useDb'

definePageMeta({ permission: 'customers_view' })

const { t } = useI18n()
const { customers, customerStats } = useDb()
const { can } = useAuth()
const { money, num } = useFormat()

const q = ref('')
const list = computed(() => {
  const s = q.value.trim().toLowerCase()
  return customers.items.value
    .filter((c) => !s || c.name.toLowerCase().includes(s) || c.phone.includes(s))
    .map((c) => ({ ...c, stats: customerStats(c.id) }))
})
const nameOf = (c: Customer) => (c.id === WALK_IN_ID ? t('sales.walkIn') : c.name)

// Every saved customer is a credit customer, so there is no type to choose.
const open = ref(false)
const editing = ref<Customer | null>(null)
const form = reactive({ name: '', phone: '', address: '', openingBalance: 0, creditLimit: 0 })

function openForm(c?: Customer) {
  if (!can(c ? 'customers_edit' : 'customers_create')) return
  editing.value = c ?? null
  Object.assign(
    form,
    c
      ? { name: c.name, phone: c.phone, address: c.address ?? '', openingBalance: c.openingBalance, creditLimit: c.creditLimit ?? 0 }
      : { name: '', phone: '', address: '', openingBalance: 0, creditLimit: 0 },
  )
  open.value = true
}

function save() {
  const data = {
    ...form,
    type: 'credit' as const,
    name: form.name.trim(),
    openingBalance: +form.openingBalance || 0,
    creditLimit: +form.creditLimit || 0,
  }
  if (editing.value) {
    if (can('customers_edit')) customers.update(editing.value.id, data)
  } else if (can('customers_create')) customers.create(data)
  open.value = false
}

function remove(c: Customer) {
  if (!can('customers_edit')) return
  if (c.system) return alert(t('customers.cannotDeleteWalkIn'))
  if (customerStats(c.id).count) return alert(t('customers.hasSales'))
  if (confirm(t('common.confirmDelete', { name: c.name }))) customers.remove(c.id)
}

/* Renders a page at a time; ListSentinel loads the next when it scrolls into view. */
const paged = usePaged(list, [q])
</script>

<template>
  <div class="page">
    <div class="page-head">
      <div>
        <h1 class="display">{{ $t('customers.title') }}</h1>
        <p>{{ $t('customers.subtitle') }}</p>
      </div>
      <button v-if="can('customers_create')" class="btn" @click="openForm()"><AppIcon name="lucide:plus" :size="16" />{{ $t('customers.new') }}</button>
    </div>

    <div class="toolbar">
      <input v-model="q" class="input" :placeholder="$t('common.search')" />
    </div>

    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>{{ $t('common.name') }}</th>
            <th>{{ $t('common.phone') }}</th>
            <th>{{ $t('customers.salesCount') }}</th>
            <th>{{ $t('customers.salesTotal') }}</th>
            <th>{{ $t('customers.balance') }}</th>
            <th />
          </tr>
        </thead>
        <tbody v-reveal.stagger>
          <tr v-for="c in paged.rows.value" :key="c.id">
            <td>
              <NuxtLink :to="`/customers/${c.id}`"><strong>{{ nameOf(c) }}</strong></NuxtLink>
              <span v-if="c.system" class="badge ms-1">{{ $t('customers.default') }}</span>
            </td>
            <td class="mono">{{ c.phone || '-' }}</td>
            <td class="tabular-nums">{{ num(c.stats.count) }}</td>
            <td class="tabular-nums">{{ money(c.stats.total) }}</td>
            <td class="tabular-nums">
              <strong :class="c.creditLimit && c.stats.balance > c.creditLimit ? 'text-danger' : ''">{{ money(c.stats.balance) }}</strong>
              <div v-if="c.creditLimit" class="text-xs text-muted">/ {{ money(c.creditLimit) }}</div>
            </td>
            <td>
              <div class="row-actions">
                <NuxtLink :to="`/customers/${c.id}`" class="icon-btn" :aria-label="$t('common.view')"><AppIcon name="lucide:eye" :size="16" /></NuxtLink>
                <template v-if="!c.system && can('customers_edit')">
                  <button class="icon-btn" :aria-label="$t('common.edit')" @click="openForm(c)"><AppIcon name="lucide:pencil" :size="16" /></button>
                  <button class="icon-btn danger" :aria-label="$t('common.delete')" @click="remove(c)"><AppIcon name="lucide:trash-2" :size="16" /></button>
                </template>
              </div>
            </td>
          </tr>
          <tr v-if="!list.length"><td colspan="6" class="empty-row">{{ $t('common.noData') }}</td></tr>
        </tbody>
      </table>
    </div>
    <ListSentinel :paged="paged" />

    <UiModal v-model="open" :title="editing ? $t('customers.edit') : $t('customers.new')">
      <form id="customer-form" class="form-grid" @submit.prevent="save">
        <label class="field"><span>{{ $t('common.name') }}</span><input v-model="form.name" class="input" required /></label>
        <label class="field"><span>{{ $t('common.phone') }}</span><input v-model="form.phone" class="input" dir="ltr" /></label>
        <label class="field"><span>{{ $t('customers.openingBalance') }}</span><AppNumber v-model="form.openingBalance" class="input tabular-nums" step="0.01" /></label>
        <label class="field"><span>{{ $t('customers.creditLimit') }}</span><AppNumber v-model="form.creditLimit" class="input tabular-nums" min="0" step="0.01" /></label>
        <label class="field full"><span>{{ $t('common.address') }}</span><textarea v-model="form.address" class="input" rows="2" /></label>
      </form>
      <template #footer="{ close }">
        <button class="tool" type="button" @click="close">{{ $t('common.cancel') }}</button>
        <button class="btn" type="submit" form="customer-form">{{ $t('common.save') }}</button>
      </template>
    </UiModal>
  </div>
</template>
