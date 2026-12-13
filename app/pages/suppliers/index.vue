<script setup lang="ts">
import type { Supplier } from '~/composables/useDb'

definePageMeta({ permission: 'suppliers_manage' })

const { t } = useI18n()
const { suppliers, supplierStats } = useDb()
const { money, num } = useFormat()

const q = ref('')
const list = computed(() => {
  const s = q.value.trim().toLowerCase()
  return suppliers.items.value
    .filter((x) => !s || x.company.toLowerCase().includes(s) || x.contact.toLowerCase().includes(s) || x.phone.includes(s))
    .map((x) => ({ ...x, stats: supplierStats(x.id) }))
})

const open = ref(false)
const editing = ref<Supplier | null>(null)
const form = reactive({ company: '', contact: '', phone: '', openingBalance: 0, notes: '' })

function openForm(s?: Supplier) {
  editing.value = s ?? null
  Object.assign(form, s ? { ...s, notes: s.notes ?? '' } : { company: '', contact: '', phone: '', openingBalance: 0, notes: '' })
  open.value = true
}

function save() {
  const data = { ...form, company: form.company.trim(), openingBalance: +form.openingBalance || 0 }
  if (editing.value) suppliers.update(editing.value.id, data)
  else suppliers.create(data)
  open.value = false
}

function remove(s: Supplier) {
  const st = supplierStats(s.id)
  if (st.invoices.length || st.payments.length) return alert(t('suppliers.hasInvoices'))
  if (confirm(t('common.confirmDelete', { name: s.company }))) suppliers.remove(s.id)
}

/* Renders a page at a time; ListSentinel loads the next when it scrolls into view. */
const paged = usePaged(list, [q])
</script>

<template>
  <div class="page">
    <div class="page-head">
      <div>
        <h1 class="display">{{ $t('suppliers.title') }}</h1>
        <p>{{ $t('suppliers.subtitle') }}</p>
      </div>
      <button class="btn" @click="openForm()"><AppIcon name="lucide:plus" :size="16" />{{ $t('suppliers.new') }}</button>
    </div>

    <div class="toolbar">
      <input v-model="q" class="input" :placeholder="$t('common.search')" />
    </div>

    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>{{ $t('suppliers.company') }}</th>
            <th>{{ $t('suppliers.contact') }}</th>
            <th>{{ $t('common.phone') }}</th>
            <th>{{ $t('suppliers.products') }}</th>
            <th>{{ $t('suppliers.invoicesTotal') }}</th>
            <th>{{ $t('suppliers.balance') }}</th>
            <th />
          </tr>
        </thead>
        <tbody v-reveal.stagger>
          <tr v-for="s in paged.rows.value" :key="s.id">
            <td><NuxtLink :to="`/suppliers/${s.id}`"><strong>{{ s.company }}</strong></NuxtLink></td>
            <td>{{ s.contact || '-' }}</td>
            <td class="mono">{{ s.phone || '-' }}</td>
            <td class="tabular-nums">{{ num(s.stats.productIds.length) }}</td>
            <td class="tabular-nums">{{ money(s.stats.bought) }} <span class="text-muted">({{ num(s.stats.invoices.length) }})</span></td>
            <td class="tabular-nums"><strong :class="s.stats.balance > 0 ? 'text-danger' : ''">{{ money(s.stats.balance) }}</strong></td>
            <td>
              <div class="row-actions">
                <NuxtLink :to="`/suppliers/${s.id}`" class="icon-btn" :aria-label="$t('common.view')"><AppIcon name="lucide:eye" :size="16" /></NuxtLink>
                <button class="icon-btn" :aria-label="$t('common.edit')" @click="openForm(s)"><AppIcon name="lucide:pencil" :size="16" /></button>
                <button class="icon-btn danger" :aria-label="$t('common.delete')" @click="remove(s)"><AppIcon name="lucide:trash-2" :size="16" /></button>
              </div>
            </td>
          </tr>
          <tr v-if="!list.length"><td colspan="7" class="empty-row">{{ $t('common.noData') }}</td></tr>
        </tbody>
      </table>
    </div>
    <ListSentinel :paged="paged" />

    <UiModal v-model="open" :title="editing ? $t('suppliers.edit') : $t('suppliers.new')">
      <form id="supplier-form" class="form-grid" @submit.prevent="save">
        <label class="field full"><span>{{ $t('suppliers.company') }}</span><input v-model="form.company" class="input" required /></label>
        <label class="field"><span>{{ $t('suppliers.contact') }}</span><input v-model="form.contact" class="input" /></label>
        <label class="field"><span>{{ $t('suppliers.phone') }}</span><input v-model="form.phone" class="input" dir="ltr" required /></label>
        <label class="field"><span>{{ $t('suppliers.openingBalance') }}</span><AppNumber v-model="form.openingBalance" class="input tabular-nums" step="0.01" /><small>{{ $t('suppliers.openingHint') }}</small></label>
        <label class="field full"><span>{{ $t('common.notes') }}</span><textarea v-model="form.notes" class="input" rows="2" /></label>
      </form>
      <template #footer="{ close }">
        <button class="tool" type="button" @click="close">{{ $t('common.cancel') }}</button>
        <button class="btn" type="submit" form="supplier-form">{{ $t('common.save') }}</button>
      </template>
    </UiModal>
  </div>
</template>
