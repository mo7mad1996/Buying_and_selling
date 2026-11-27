<script setup lang="ts">
// Branded loading state ported from the trueemit dashboard: the TRUEEMIT wordmark
// (public/text.svg) masks a two-band gradient that sweeps on a 0.6s shimmer.
defineProps<{ label?: string }>()
</script>

<template>
  <div class="flex items-center justify-center py-8" role="status">
    <span
      aria-hidden="true"
      class="h-[19px] w-33 animate-[dash-shimmer_0.6s_linear_infinite] bg-size-[200%_100%] mask-[url('/text.svg')] mask-contain mask-center mask-no-repeat motion-reduce:animate-none motion-reduce:opacity-55"
      :style="{
        backgroundImage:
          'linear-gradient(100deg, var(--muted) 0%, color-mix(in srgb, var(--muted) 20%, transparent) 25%, var(--muted) 50%, color-mix(in srgb, var(--muted) 20%, transparent) 75%, var(--muted) 100%)',
      }"
    />
    <span class="sr-only">{{ label }}</span>
  </div>
</template>
