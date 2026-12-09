<script setup lang="ts">
import { NumberInput, NumberInputControl, NumberInputDecrement, NumberInputGroup, NumberInputIncrement } from '@ui-sdk/vue/number-input'

defineOptions({ inheritAttrs: false })

const props = defineProps<{
  min?: number | string
  max?: number | string
  step?: number | string
  required?: boolean
  disabled?: boolean
  /** Shows − and + buttons around the field. */
  stepper?: boolean
  /** Classes for the box around the field and its buttons (stepper only). */
  groupClass?: string
}>()
const model = defineModel<number | null | undefined>()
const emit = defineEmits<{ commit: [value: number | null] }>()

// Kept locally so a parent that only passes :model-value (and reads the native change event) doesn't reset typing.
const inner = ref<number | null>(model.value ?? null)
watch(model, (v) => (inner.value = v ?? null))
function onChange(v: number | null) {
  inner.value = v
  model.value = v
}

const toNum =(v?: number | string) => (v === undefined || v === '' ? undefined : Number(v))

// Plain western digits without grouping, like a native number field, whatever the page language.
const FORMAT: Intl.NumberFormatOptions = { useGrouping: false, maximumFractionDigits: 3 }

const control = ref<{ $el?: HTMLElement } | null>(null)
defineExpose({ focus: () => (control.value?.$el as HTMLInputElement | undefined)?.focus() })
</script>

<template>
  <NumberInput
    :value="inner"
    :min="toNum(props.min)"
    :max="toNum(props.max)"
    :step="toNum(props.step)"
    :required="required"
    :disabled="disabled"
    :format="FORMAT"
    locale="en-US"
    class="app-number"
    @value-change="onChange"
    @value-commit="(v: number | null) => emit('commit', v)"
  >
    <NumberInputGroup :class="groupClass">
      <NumberInputDecrement v-if="stepper" :aria-label="$t('sales.less')" />
      <NumberInputControl ref="control" v-bind="$attrs" />
      <NumberInputIncrement v-if="stepper" :aria-label="$t('sales.more')" />
    </NumberInputGroup>
  </NumberInput>
</template>
