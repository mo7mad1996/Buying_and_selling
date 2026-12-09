<script setup lang="ts">
import gsap from 'gsap'

/** Global toasts from useNotify(), e.g. when the server refuses a change. */
const { notices, dismiss } = useNotify()

const onEnter = (el: Element, done: () => void) =>
  gsap.fromTo(el, { y: 16, opacity: 0, scale: 0.98 }, { y: 0, opacity: 1, scale: 1, duration: 0.35, ease: 'power3.out', onComplete: done })
const onLeave = (el: Element, done: () => void) => gsap.to(el, { y: 8, opacity: 0, duration: 0.2, ease: 'power2.in', onComplete: done })
</script>

<template>
  <div class="pointer-events-none fixed inset-x-0 bottom-5 z-[60] flex flex-col items-center gap-2 px-4" aria-live="polite">
    <TransitionGroup :css="false" @enter="onEnter" @leave="onLeave">
      <div
        v-for="n in notices"
        :key="n.id"
        role="status"
        class="pointer-events-auto flex max-w-md items-center gap-3 rounded-2xl border bg-card py-2.5 ps-3 pe-2 text-[13px] shadow-overlay"
        :class="n.kind === 'error' ? 'border-danger/30' : 'border-success/30'"
      >
        <span class="grid size-7 shrink-0 place-items-center rounded-full" :class="n.kind === 'error' ? 'bg-danger/12 text-danger' : 'bg-success/12 text-success'">
          <AppIcon :name="n.kind === 'error' ? 'lucide:triangle-alert' : 'lucide:check'" :size="15" />
        </span>
        <span class="min-w-0 flex-1 text-ink">{{ n.text }}</span>
        <button class="icon-btn shrink-0" :aria-label="$t('common.close')" @click="dismiss(n.id)"><AppIcon name="lucide:x" :size="14" /></button>
      </div>
    </TransitionGroup>
  </div>
</template>
