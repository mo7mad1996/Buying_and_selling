<script setup lang="ts">
import { PAPERS, type PaperWidth, type PrintKind } from '~/composables/useReceipt'

/** Print button with the paper size beside it. The choice is remembered per device and per kind. */
const props = withDefaults(defineProps<{ kind?: PrintKind; primary?: boolean }>(), { kind: 'sale', primary: true })
const emit = defineEmits<{ print: [paper: PaperWidth] }>()
const { papers, setPaper } = useReceipt()
const { t } = useI18n()

const paper = computed({
  get: () => papers.value[props.kind],
  set: (v: PaperWidth) => setPaper(props.kind, v),
})
const label = (p: PaperWidth) => (p === 'a4' ? 'A4' : t('print.mm', { n: p }))
</script>

<template>
  <div class="inline-flex items-stretch overflow-hidden rounded-full border transition active:scale-[0.98]" :class="primary ? 'border-transparent bg-btn text-btn-fg' : 'border-tool bg-card text-ink'">
    <button type="button" class="inline-flex items-center gap-2 py-[7px] ps-[18px] pe-3 leading-5 font-medium transition-opacity hover:opacity-85" @click="emit('print', paper)">
      <AppIcon name="lucide:printer" :size="16" />{{ $t('common.print') }}
    </button>
    <AppSelect
      v-model="paper"
      class="my-1.5 h-auto! min-w-0! gap-1 rounded-none! border-0! border-s! bg-transparent! ps-2.5 pe-3 text-[13px] text-current! tabular-nums transition-opacity hover:opacity-85"
      :class="primary ? 'border-btn-fg/20!' : 'border-tool!'"
      :aria-label="$t('print.paper')"
      :options="PAPERS.map((p) => ({ value: p, label: label(p) }))"
    />
  </div>
</template>
