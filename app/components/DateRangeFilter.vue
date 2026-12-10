<script setup lang="ts">
import {
  DatePicker,
  DatePickerClear,
  DatePickerContent,
  DatePickerInput,
  DatePickerPreset,
  type DatePickerValue,
} from '@ui-sdk/vue/date-picker'

// Start and end dates for list filters: one-press quick ranges beside a two-month range picker.
// Empty strings mean no bound.
const from = defineModel<string>('from', { default: '' })
const to = defineModel<string>('to', { default: '' })
const { locale } = useI18n()

const QUICK: QuickRange[] = ['all', 'today', 'yesterday', 'last7', 'thisMonth']
const PRESETS: QuickRange[] = ['today', 'yesterday', 'last7', 'last30', 'thisMonth', 'lastMonth', 'thisYear']

const field = ref<HTMLElement | null>(null)
const open = ref(false)
const range = computed<DatePickerValue>(() => (from.value && to.value ? [from.value, to.value] : null))
const isActive = (key: QuickRange) => {
  const [f, t] = quickRange(key)
  return from.value === f && to.value === t
}

function apply([f, t]: DateRange) {
  from.value = f
  to.value = t
}
function onChange(value: DatePickerValue) {
  apply(Array.isArray(value) ? [value[0], value[1]] : ['', ''])
}
</script>

<template>
  <div class="date-filter" role="group" :aria-label="$t('dates.period')">
    <div class="segmented">
      <button
        v-for="key in QUICK"
        :key="key"
        type="button"
        :class="{ on: isActive(key) }"
        :aria-pressed="isActive(key)"
        @click="apply(quickRange(key))"
      >
        {{ $t(`dates.quick.${key}`) }}
      </button>
    </div>

    <DatePicker
      v-model:open="open"
      mode="range"
      :value="range"
      :months="2"
      page-by="page"
      month-format="long"
      :locale="datePickerLocale(locale)"
      presentation="auto"
      class="app-date app-date-range"
      @value-change="onChange"
    >
      <div ref="field" class="app-date-field" @click="open = true">
        <AppIcon name="lucide:calendar" :size="15" class="shrink-0 text-faint" />
        <DatePickerInput :aria-label="$t('common.from')" :placeholder="$t('common.from')" />
        <AppIcon name="lucide:arrow-right" :size="13" class="shrink-0 text-faint rtl:-scale-x-100" />
        <DatePickerInput end :aria-label="$t('common.to')" :placeholder="$t('common.to')" />
        <DatePickerClear :aria-label="$t('dates.clear')" @click.stop />
      </div>
      <DatePickerContent :anchor="field" align="end" class="app-date-content app-date-range-content">
        <div class="date-presets" role="group" :aria-label="$t('dates.presets')">
          <DatePickerPreset v-for="key in PRESETS" :key="key" :value="[...quickRange(key)]">
            {{ $t(`dates.quick.${key}`) }}
          </DatePickerPreset>
        </div>
        <DateCalendar :months="2" />
      </DatePickerContent>
    </DatePicker>
  </div>
</template>
