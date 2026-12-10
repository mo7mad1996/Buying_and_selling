<script setup lang="ts">
import gsap from "gsap";

/** Glass card of one activation step (same surface as the sign-in card). Emits submit. */
defineProps<{ title: string; hint?: string; icon: string }>();
const emit = defineEmits<{ submit: [] }>();
const el = ref<HTMLFormElement>();

/** Small horizontal shake for a wrong answer. */
function shake() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  gsap.fromTo(
    el.value!,
    { x: -10 },
    { x: 0, duration: 0.6, ease: "elastic.out(1, 0.3)" },
  );
}
defineExpose({ shake });
</script>

<template>
  <form
    ref="el"
    class="relative w-full rounded-2xl border border-ink/15 bg-card/80 p-7 shadow-overlay backdrop-blur-xl sm:p-8"
    novalidate
    @submit.prevent="emit('submit')"
  >
    <header class="mb-7 text-center">
      <span
        class="mx-auto mb-4 grid size-11 place-items-center rounded-xl border border-ink/10 bg-surface text-ink [&_svg]:text-accent"
      >
        <AppIcon :name="icon" :size="20" />
      </span>
      <h2 class="text-xl font-semibold tracking-tight">{{ title }}</h2>
      <p v-if="hint" class="mx-auto mt-1.5 max-w-[300px] text-xs leading-5 text-muted">
        {{ hint }}
      </p>
      <span
        class="mx-auto mt-4 block h-px w-full bg-linear-to-r from-transparent via-accent to-transparent"
        aria-hidden="true"
      />
    </header>
    <slot />
  </form>
</template>
