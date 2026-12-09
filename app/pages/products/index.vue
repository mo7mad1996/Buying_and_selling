<script setup lang="ts">
import type { Product } from "~/composables/useDb";

definePageMeta({ permission: "products_manage" });

const { t } = useI18n();
const { can } = useAuth();
const { products, suppliers } = useDb();
const { money, num } = useFormat();

const q = ref("");
const supplierFilter = ref("");
const {
  categoriesOf,
  labelOf,
  label: categoryLabel,
  sorted: categoryList,
} = useCategories();

/* stock filter: kept in the URL (?stock=low) so it can be bookmarked or linked to */
type StockFilter = "" | "low" | "out";
const route = useRoute();
const router = useRouter();
const stockFilter = computed<StockFilter>({
  get: () =>
    ["low", "out"].includes(String(route.query.stock))
      ? (route.query.stock as StockFilter)
      : "",
  set: (v) =>
    router.replace({ query: { ...route.query, stock: v || undefined } }),
});
/* category filter, also in the URL (?category=id) so a category card can link here */
const categoryFilter = computed<string>({
  get: () => String(route.query.category || ""),
  set: (v) =>
    router.replace({ query: { ...route.query, category: v || undefined } }),
});
const isOut = (p: Product) => p.stock <= 0;
const isLow = (p: Product) => p.stock > 0 && p.stock <= (p.minStock ?? 5);
const counts = computed(() => ({
  low: products.items.value.filter(isLow).length,
  out: products.items.value.filter(isOut).length,
}));

const list = computed(() => {
  const s = q.value.trim().toLowerCase();
  return (
    products.items.value
      .filter(
        (p) =>
          (!s ||
            p.name.toLowerCase().includes(s) ||
            p.code.toLowerCase().includes(s)) &&
          (!supplierFilter.value || p.supplierId === supplierFilter.value) &&
          (!categoryFilter.value ||
            categoriesOf(p).includes(categoryFilter.value)) &&
          (stockFilter.value === "" ||
            (stockFilter.value === "low" ? isLow(p) : isOut(p))),
      )
      // When looking at low stock, show the most urgent first.
      .sort((a, b) => (stockFilter.value ? a.stock - b.stock : 0))
  );
});

const open = ref(false);
const editing = ref<Product | null>(null);
function openForm(p?: Product) {
  editing.value = p ?? null;
  open.value = true;
}

function remove(p: Product) {
  if (confirm(t("common.confirmDelete", { name: p.name })))
    products.remove(p.id);
}
</script>

<template>
  <div class="page">
    <div class="page-head">
      <div>
        <h1 class="display">{{ $t("products.title") }}</h1>
        <p>{{ $t("products.subtitle") }}</p>
      </div>
      <div class="toolbar">
        <NuxtLink to="/products/categories" class="tool"
          ><AppIcon name="lucide:tag" :size="16" />{{
            $t("nav.categories")
          }}</NuxtLink
        >
        <button class="btn" @click="openForm()">
          <AppIcon name="lucide:plus" :size="16" />{{ $t("products.new") }}
        </button>
      </div>
    </div>

    <div class="toolbar">
      <input
        v-model="q"
        class="input"
        :placeholder="$t('products.searchPlaceholder')"
      />
      <ScanButton @scan="(c) => (q = c)" />
      <select
        v-model="categoryFilter"
        class="select"
        :aria-label="$t('products.category')"
      >
        <option value="">{{ $t("categories.all") }}</option>
        <option v-for="c in categoryList" :key="c.id" :value="c.id">
          {{ categoryLabel(c) }}
        </option>
      </select>
      <select v-model="supplierFilter" class="select">
        <option value="">{{ $t("purchases.allSuppliers") }}</option>
        <option v-for="s in suppliers.items.value" :key="s.id" :value="s.id">
          {{ s.company }}
        </option>
      </select>
      <div class="segmented" role="group" :aria-label="$t('products.stock')">
        <button :class="{ on: stockFilter === '' }" @click="stockFilter = ''">
          {{ $t("common.all") }}
        </button>
        <button
          :class="{ on: stockFilter === 'low' }"
          class="inline-flex items-center gap-1.5"
          @click="stockFilter = 'low'"
        >
          {{ $t("products.filterLow") }}
          <span
            v-if="counts.low"
            class="rounded-full bg-warning/15 px-1.5 text-[11px] leading-4 text-warning tabular-nums"
            >{{ counts.low }}</span
          >
        </button>
        <button
          :class="{ on: stockFilter === 'out' }"
          class="inline-flex items-center gap-1.5"
          @click="stockFilter = 'out'"
        >
          {{ $t("products.filterOut") }}
          <span
            v-if="counts.out"
            class="rounded-full bg-danger/15 px-1.5 text-[11px] leading-4 text-danger tabular-nums"
            >{{ counts.out }}</span
          >
        </button>
      </div>
    </div>

    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>{{ $t("products.name") }}</th>
            <th>{{ $t("products.category") }}</th>
            <th>{{ $t("products.code") }}</th>
            <th>{{ $t("products.stock") }}</th>
            <th>{{ $t("products.purchasePrice") }}</th>
            <th>{{ $t("products.salePrice") }}</th>
            <th>{{ $t("products.supplier") }}</th>
            <th />
          </tr>
        </thead>
        <tbody v-reveal.stagger>
          <tr v-for="p in list" :key="p.id">
            <td>
              <NuxtLink :to="`/products/${p.id}`"
                ><strong>{{ p.name }}</strong></NuxtLink
              >
            </td>
            <td>
              <div class="flex flex-wrap gap-1">
                <button
                  v-for="id in categoriesOf(p)"
                  :key="id"
                  type="button"
                  class="badge cursor-pointer"
                  @click="categoryFilter = id"
                >
                  {{ labelOf(id) }}
                </button>
              </div>
            </td>
            <td>
              <span class="flex items-center gap-2"
                ><AppIcon
                  :name="
                    p.codeType === 'qr' ? 'lucide:qr-code' : 'lucide:barcode'
                  "
                  :size="14"
                  class="text-faint"
                /><span class="mono">{{ p.code }}</span></span
              >
            </td>
            <td>
              <span
                class="badge tabular-nums"
                :class="
                  p.stock <= 0
                    ? 'red'
                    : p.stock <= (p.minStock ?? 5)
                      ? 'amber'
                      : 'green'
                "
                >{{ num(p.stock) }}</span
              >
            </td>
            <td class="tabular-nums">{{ money(p.purchasePrice) }}</td>
            <td class="tabular-nums">{{ money(p.salePrice) }}</td>
            <td>{{ suppliers.get(p.supplierId)?.company ?? "-" }}</td>
            <td>
              <div class="row-actions">
                <NuxtLink
                  v-if="can('products_movement')"
                  :to="{ path: '/products/movement', query: { product: p.id } }"
                  class="icon-btn"
                  :title="$t('movement.open')"
                  :aria-label="$t('movement.open')"
                  ><AppIcon name="lucide:arrow-left-right" :size="16"
                /></NuxtLink>
                <NuxtLink
                  :to="`/products/${p.id}`"
                  class="icon-btn"
                  :aria-label="$t('common.view')"
                  ><AppIcon name="lucide:eye" :size="16"
                /></NuxtLink>
                <button
                  class="icon-btn"
                  :aria-label="$t('common.edit')"
                  @click="openForm(p)"
                >
                  <AppIcon name="lucide:pencil" :size="16" />
                </button>
                <button
                  class="icon-btn danger"
                  :aria-label="$t('common.delete')"
                  @click="remove(p)"
                >
                  <AppIcon name="lucide:trash-2" :size="16" />
                </button>
              </div>
            </td>
          </tr>
          <tr v-if="!list.length">
            <td colspan="8" class="empty-row">{{ $t("common.noData") }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <UiModal
      v-model="open"
      :title="editing ? $t('products.edit') : $t('products.new')"
      width="640px"
    >
      <ProductForm :product="editing" @saved="open = false" />
      <template #footer="{ close }">
        <button class="tool" type="button" @click="close">
          {{ $t("common.cancel") }}
        </button>
        <button class="btn" type="submit" form="product-form">
          {{ $t("common.save") }}
        </button>
      </template>
    </UiModal>
  </div>
</template>
