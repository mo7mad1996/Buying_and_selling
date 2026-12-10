<script setup lang="ts">
import { DatePicker, DatePickerContent, DatePickerInput, type DatePickerValue } from '@ui-sdk/vue/date-picker'

defineOptions({ inheritAttrs: false })

const props = defineProps<{ min?: string; max?: string; required?: boolean; disabled?: boolean; placeholder?: string }>()
const model = defineModel<string>({ default: '' })
const { locale } = useI18n()
const open = ref(false)
const field = ref<HTMLElement | null>(null)

function onChange(value: DatePickerValue) {
  model.value = typeof value === 'string' ? value : ''
}
</script>

<template>
  <DatePicker
    v-model:open="open"
    :value="model || null"
    :min="min || undefined"
    :max="max || undefined"
    :required="required"
    :disabled="disabled"
    :locale="datePickerLocale(locale)"
    presentation="auto"
    class="app-date"
    @value-change="onChange"
  >
    <div ref="field" class="app-date-field" @click="!props.disabled && (open = true)">
      <AppIcon name="lucide:calendar" :size="15" class="shrink-0 text-faint" />
      <DatePickerInput v-bind="$attrs" :placeholder="placeholder" />
    </div>
    <DatePickerContent :anchor="field" class="app-date-content">
      <DateCalendar />
    </DatePickerContent>
  </DatePicker>
</template>
