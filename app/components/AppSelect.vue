<script setup lang="ts">
import { Select, SelectContent, SelectEmpty, SelectInput, SelectItem, SelectItemIndicator, SelectList, SelectTrigger, SelectValue } from '@ui-sdk/vue/select'

export interface SelectOption {
  value: string
  label: string
  disabled?: boolean
}

defineOptions({ inheritAttrs: false })

const props = defineProps<{
  options: SelectOption[]
  placeholder?: string
  required?: boolean
  disabled?: boolean
  /** Adds a search field above the list, for long lists like products. */
  searchable?: boolean
}>()
const model = defineModel<string>({ default: '' })
const emit = defineEmits<{ change: [value: string] }>()

// ui-sdk treats null as "nothing selected", so an "All" option with value "" needs a stand-in value.
// A required select keeps "" as null instead, so the browser still blocks submitting it empty.
const EMPTY = '__empty__'
const emptyOption = computed(() => props.options.find((o) => o.value === ''))
const items = computed(() =>
  props.options
    .filter((o) => o.value !== '' || !props.required)
    .map((o) => ({ ...o, value: o.value === '' ? EMPTY : o.value })),
)
const value = computed<string | null>({
  get: () => (model.value === '' ? (props.required || !emptyOption.value ? null : EMPTY) : model.value),
  set: (v) => {
    const next = v === EMPTY || v == null ? '' : v
    model.value = next
    emit('change', next)
  },
})
const shownPlaceholder = computed(() => props.placeholder ?? emptyOption.value?.label)

const trigger = ref<{ $el?: HTMLElement } | null>(null)
defineExpose({ focus: () => trigger.value?.$el?.focus?.() })
</script>

<template>
  <Select v-model:value="value" :items="items" :placeholder="shownPlaceholder" :required="required" :disabled="disabled">
    <SelectTrigger ref="trigger" v-bind="$attrs">
      <SelectValue class="min-w-0 truncate" />
    </SelectTrigger>
    <SelectContent class="app-select-content">
      <template v-if="searchable">
        <SelectInput class="input mb-1" :aria-label="$t('common.search')" :placeholder="$t('common.search')" />
        <SelectEmpty class="px-2 py-3 text-center text-[13px] text-muted">{{ $t('common.noData') }}</SelectEmpty>
      </template>
      <SelectList>
        <SelectItem v-for="o in items" :key="o.value" :value="o.value" :disabled="o.disabled">
          <span class="min-w-0 truncate">{{ o.label }}</span>
          <SelectItemIndicator />
        </SelectItem>
      </SelectList>
    </SelectContent>
  </Select>
</template>
