<script setup lang="ts">
import gsap from 'gsap'

const props = withDefaults(defineProps<{ title: string; width?: string }>(), { width: '560px' })
const open = defineModel<boolean>({ default: false })

const panel = ref<HTMLElement>()
const backdrop = ref<HTMLElement>()

watch(open, async (v) => {
  if (!v) return
  await nextTick()
  gsap.fromTo(backdrop.value!, { opacity: 0 }, { opacity: 1, duration: 0.2 })
  gsap.fromTo(panel.value!, { opacity: 0, y: 16, scale: 0.98 }, { opacity: 1, y: 0, scale: 1, duration: 0.35, ease: 'power3.out' })
})

function close() {
  if (!panel.value) return (open.value = false)
  gsap.to(panel.value, { opacity: 0, y: 8, duration: 0.15 })
  gsap.to(backdrop.value!, { opacity: 0, duration: 0.18, onComplete: () => (open.value = false) })
}

const onKey = (e: KeyboardEvent) => open.value && e.key === 'Escape' && close()
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

defineExpose({ close })
</script>

<template>
  <Teleport to="body">
    <div v-if="open" ref="backdrop" class="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-overlay p-4" @mousedown.self="close">
      <div
        ref="panel"
        class="flex max-h-[calc(100vh-32px)] w-full flex-col rounded-xl bg-canvas shadow-overlay"
        role="dialog"
        aria-modal="true"
        :style="{ maxWidth: props.width }"
      >
        <header class="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 class="card-heading">{{ props.title }}</h2>
          <button class="icon-btn" type="button" :aria-label="$t('common.close')" @click="close"><AppIcon name="lucide:x" /></button>
        </header>
        <div class="overflow-y-auto p-5"><slot :close="close" /></div>
        <footer v-if="$slots.footer" class="flex items-center justify-end gap-2 border-t border-line px-5 py-3.5">
          <slot name="footer" :close="close" />
        </footer>
      </div>
    </div>
  </Teleport>
</template>
