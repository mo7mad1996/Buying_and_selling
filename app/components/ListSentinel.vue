<script setup lang="ts">
import { PAGE_SIZE, type Paged } from '~/composables/usePaged'

/**
 * Sits after a paged list. An IntersectionObserver watches this section and loads the next
 * page as it nears the viewport; the button does the same for keyboard users.
 */
const props = defineProps<{ paged: Paged<unknown> }>()
const { t } = useI18n()
const { num } = useFormat()

const el = ref<HTMLElement>()
let observer: IntersectionObserver | undefined
const label = computed(() => t('common.paging', { shown: num(props.paged.shown.value), total: num(props.paged.total.value) }))

/** Observing again makes the observer report the current state, so a page too short to scroll keeps filling. */
function observe() {
  if (!observer || !el.value) return
  observer.unobserve(el.value)
  if (props.paged.hasMore.value) observer.observe(el.value)
}

onMounted(() => {
  observer = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && props.paged.more(), { rootMargin: '0px 0px 400px 0px' })
  observe()
})
watch([() => props.paged.shown.value, () => props.paged.total.value], () => nextTick(observe))
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <section ref="el" :aria-label="paged.total.value > PAGE_SIZE ? label : undefined">
    <div v-if="paged.total.value > PAGE_SIZE" class="flex items-center justify-center gap-3 py-5 text-[13px] text-muted">
      <span aria-live="polite" class="tabular-nums">{{ label }}</span>
      <button v-if="paged.hasMore.value" type="button" class="tool" @click="paged.more()">
        <AppIcon name="lucide:chevrons-down" :size="15" />{{ $t('common.loadMore') }}
      </button>
    </div>
  </section>
</template>
