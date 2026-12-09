<script setup lang="ts">
import gsap from 'gsap'
import { GENERAL_CATEGORY_ID, type Product } from '~/composables/useDb'

const props = defineProps<{ product?: Product | null }>()
const emit = defineEmits<{ saved: [Product] }>()

const { products, suppliers } = useDb()
const { can } = useAuth()

/* quick "add supplier" without leaving the product form (needs suppliers_manage) */
const addingSupplier = ref(false)
const newSupplier = reactive({ company: '', phone: '' })
const supplierError = ref('')
const companyInput = ref<HTMLInputElement>()

function toggleAddSupplier() {
  addingSupplier.value = !addingSupplier.value
  supplierError.value = ''
  if (addingSupplier.value) nextTick(() => companyInput.value?.focus())
}

async function addSupplier() {
  const company = newSupplier.company.trim()
  if (!company || !newSupplier.phone.trim()) return (supplierError.value = 'products.supplierRequired')
  const created = await suppliers.create({ company, contact: '', phone: newSupplier.phone.trim(), openingBalance: 0 })
  if (!created) return
  form.supplierId = created.id
  Object.assign(newSupplier, { company: '', phone: '' })
  addingSupplier.value = false
}

const onEnter = (el: Element, done: () => void) =>
  gsap.fromTo(el, { height: 0, opacity: 0 }, { height: 'auto', opacity: 1, duration: 0.3, ease: 'power2.out', onComplete: done })
const onLeave = (el: Element, done: () => void) => gsap.to(el, { height: 0, opacity: 0, duration: 0.2, ease: 'power2.in', onComplete: done })

/* category: general by default, with a quick "new category" inline */
const { categoriesOf, label: categoryLabel, sorted: categoryList, categories } = useCategories()
const addingCategory = ref(false)
const newCategory = ref('')
const categoryError = ref('')
const categoryInput = ref<HTMLInputElement>()

function toggleAddCategory() {
  addingCategory.value = !addingCategory.value
  categoryError.value = ''
  newCategory.value = ''
  if (addingCategory.value) nextTick(() => categoryInput.value?.focus())
}
async function addCategory() {
  const name = newCategory.value.trim()
  if (!name) return (categoryError.value = 'categories.nameRequired')
  const existing = categories.items.value.find((c) => categoryLabel(c).toLowerCase() === name.toLowerCase())
  const category = existing ?? (await categories.create({ name }))
  if (!category) return
  if (!form.categoryIds.includes(category.id)) form.categoryIds.push(category.id)
  addingCategory.value = false
}

/* general is the default and only stands alone: picking another category drops it, clearing them all brings it back */
const onlyGeneral = (ids: string[]) => {
  const others = ids.filter((id) => id !== GENERAL_CATEGORY_ID)
  return others.length ? others : [GENERAL_CATEGORY_ID]
}
const hasOthers = computed(() => form.categoryIds.some((id) => id !== GENERAL_CATEGORY_ID))

const form = reactive({ name: '', stock: 0, salePrice: 0, purchasePrice: 0, code: '', codeType: 'qr' as Product['codeType'], supplierId: '', categoryIds: [GENERAL_CATEGORY_ID] as string[], minStock: 5 })
const error = ref('')
watch(
  () => form.categoryIds,
  (ids) => {
    const next = onlyGeneral(ids)
    if (next.length !== ids.length || next.some((id, i) => id !== ids[i])) form.categoryIds = next
  },
  { deep: true },
)

// Opening "new product" from a category's page (?category=) preselects that category.
const route = useRoute()
const startCategory = () => {
  const id = String(route.query.category || '')
  return [categories.get(id) ? id : GENERAL_CATEGORY_ID]
}

watch(
  () => props.product,
  (p) => {
    Object.assign(form, p ? { ...p, supplierId: p.supplierId ?? '', categoryIds: categoriesOf(p), minStock: p.minStock ?? 5 } : { name: '', stock: 0, salePrice: 0, purchasePrice: 0, code: generateProductCode(), codeType: 'qr', supplierId: '', categoryIds: startCategory(), minStock: 5 })
    addingCategory.value = false
    error.value = ''
  },
  { immediate: true },
)

function regenerate() {
  let code = generateProductCode()
  while (products.items.value.some((p) => p.code === code)) code = generateProductCode()
  form.code = code
}

/* a code read by the camera replaces the generated one; digit-only codes come from printed barcodes */
function onScan(code: string) {
  form.code = code
  if (/^\d+$/.test(code)) form.codeType = 'barcode'
  error.value = ''
}

const saving = ref(false)
async function save() {
  if (saving.value) return
  const code = form.code.trim()
  if (products.items.value.some((p) => p.id !== props.product?.id && p.code === code)) return (error.value = 'products.codeExists')
  if (!form.categoryIds.length) return (error.value = 'categories.pick')
  const data = {
    ...form,
    code,
    name: form.name.trim(),
    supplierId: form.supplierId,
    stock: Math.max(0, Math.floor(form.stock || 0)),
    minStock: Math.max(0, Math.floor(form.minStock || 0)),
    salePrice: Math.max(0, form.salePrice || 0),
    purchasePrice: Math.max(0, form.purchasePrice || 0),
  }
  saving.value = true
  const saved = props.product ? await products.update(props.product.id, data) : await products.create(data)
  saving.value = false
  if (saved) emit('saved', saved)
}
</script>

<template>
  <form id="product-form" class="form-grid" @submit.prevent="save">
    <label class="field full"><span>{{ $t('products.name') }}</span><input v-model="form.name" class="input" required /></label>
    <div class="field full">
      <span class="flex items-center justify-between text-[13px] font-medium text-ink-2">
        {{ $t('products.category') }}
        <span class="text-xs font-normal text-muted tabular-nums">{{ form.categoryIds.length }} / {{ categoryList.length }}</span>
      </span>
      <div class="chips" role="group" :aria-label="$t('products.category')">
        <label v-for="c in categoryList" :key="c.id" class="chip" :class="{ 'pointer-events-none opacity-45': c.id === GENERAL_CATEGORY_ID && hasOthers }">
          <input v-model="form.categoryIds" type="checkbox" :value="c.id" class="sr-only" :disabled="c.id === GENERAL_CATEGORY_ID && hasOthers" />
          <AppIcon v-if="form.categoryIds.includes(c.id)" name="lucide:check" :size="14" />
          {{ categoryLabel(c) }}
        </label>
        <button type="button" class="chip add" :aria-expanded="addingCategory" @click="toggleAddCategory">
          <AppIcon :name="addingCategory ? 'lucide:x' : 'lucide:plus'" :size="14" />{{ addingCategory ? $t('common.cancel') : $t('categories.new') }}
        </button>
      </div>
      <Transition :css="false" @enter="onEnter" @leave="onLeave">
        <div v-if="addingCategory" class="overflow-hidden">
          <div class="mt-2 flex flex-col gap-2 rounded-xl border border-line bg-surface p-3">
            <div class="flex items-end gap-2">
              <label class="field min-w-0 flex-1">
                <span>{{ $t('categories.name') }}</span>
                <input ref="categoryInput" v-model="newCategory" class="input" @keydown.enter.prevent="addCategory" />
              </label>
              <button type="button" class="btn" @click="addCategory">{{ $t('common.add') }}</button>
            </div>
            <p v-if="categoryError" class="error-box m-0">{{ $t(categoryError) }}</p>
          </div>
        </div>
      </Transition>
    </div>
    <label class="field"><span>{{ $t('products.purchasePrice') }}</span><input v-model.number="form.purchasePrice" class="input tabular-nums" type="number" min="0" step="0.01" required /></label>
    <label class="field"><span>{{ $t('products.salePrice') }}</span><input v-model.number="form.salePrice" class="input tabular-nums" type="number" min="0" step="0.01" required /></label>
    <label class="field"><span>{{ $t('products.stock') }}</span><input v-model.number="form.stock" class="input tabular-nums" type="number" min="0" step="1" required /></label>
    <label class="field"><span>{{ $t('products.minStock') }}</span><input v-model.number="form.minStock" class="input tabular-nums" type="number" min="0" step="1" /></label>
    <div class="field full">
      <label for="product-supplier"><span class="text-[13px] font-medium text-ink-2">{{ $t('products.supplier') }}</span></label>
      <div class="flex items-center gap-2">
        <select id="product-supplier" v-model="form.supplierId" class="select min-w-0 flex-1">
          <option value="">{{ $t('products.noSupplier') }}</option>
          <option v-for="s in suppliers.items.value" :key="s.id" :value="s.id">{{ s.company }}</option>
        </select>
        <button
          v-if="can('suppliers_manage')"
          type="button"
          class="tool shrink-0"
          :aria-expanded="addingSupplier"
          @click="toggleAddSupplier"
        >
          <AppIcon :name="addingSupplier ? 'lucide:x' : 'lucide:plus'" :size="16" />{{ addingSupplier ? $t('common.cancel') : $t('suppliers.new') }}
        </button>
      </div>

      <Transition :css="false" @enter="onEnter" @leave="onLeave">
        <div v-if="addingSupplier" class="overflow-hidden">
          <div class="mt-2 grid grid-cols-1 gap-3 rounded-xl border border-line bg-surface p-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <label class="field">
              <span>{{ $t('suppliers.company') }}</span>
              <input ref="companyInput" v-model="newSupplier.company" class="input" @keydown.enter.prevent="addSupplier" />
            </label>
            <label class="field">
              <span>{{ $t('suppliers.phone') }}</span>
              <input v-model="newSupplier.phone" class="input" dir="ltr" @keydown.enter.prevent="addSupplier" />
            </label>
            <button type="button" class="btn" @click="addSupplier">{{ $t('common.add') }}</button>
            <p v-if="supplierError" class="error-box m-0 sm:col-span-3">{{ $t(supplierError) }}</p>
          </div>
        </div>
      </Transition>
    </div>

    <div class="field full">
      <span>{{ $t('products.code') }}</span>
      <div class="flex items-center gap-2 flex-wrap">
        <div class="segmented">
          <button type="button" :class="{ on: form.codeType === 'qr' }" @click="form.codeType = 'qr'">{{ $t('products.qr') }}</button>
          <button type="button" :class="{ on: form.codeType === 'barcode' }" @click="form.codeType = 'barcode'">{{ $t('products.barcode') }}</button>
        </div>
        <input v-model="form.code" class="input mono min-w-55 flex-1" required pattern="[A-Za-z0-9\-]+" />
        <ScanButton @scan="onScan" />
        <button type="button" class="tool" @click="regenerate"><AppIcon name="lucide:refresh-cw" :size="16" />{{ $t('products.generate') }}</button>
      </div>
    </div>
    <div class="full flex justify-center rounded-xl bg-board p-4">
      <ProductCode :code="form.code" :type="form.codeType" :size="160" />
    </div>
    <div v-if="error" class="error-box full">{{ $t(error) }}</div>
  </form>
</template>

