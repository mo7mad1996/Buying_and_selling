<script setup lang="ts">
import gsap from 'gsap'

const { pharmacy } = usePharmacy()
const { user } = useAuth()
const logoOk = ref(true)

// Split by words (never letters) so Arabic keeps its joined shapes during the reveal.
const words = computed(() => (pharmacy.value?.name ?? '').split(/\s+/).filter(Boolean))

const root = ref<HTMLElement>()
onMounted(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const q = gsap.utils.selector(root.value!)
  gsap
    .timeline({ defaults: { ease: 'power4.out' } })
    .from(q('[data-logo]'), { opacity: 0, scale: 0.85, y: 16, duration: 1 })
    .from(q('[data-word]'), { yPercent: 110, duration: 1.1, stagger: 0.08 }, '-=0.7')
    .from(q('[data-greet]'), { opacity: 0, y: 10, duration: 0.8 }, '-=0.6')
})
</script>

<template>
  <div ref="root" class="flex min-h-[calc(100vh-180px)] flex-col items-center justify-center">
    <div class="flex flex-col items-center gap-8 text-center opacity-60">
      <img
        v-if="pharmacy?.logo && logoOk"
        data-logo
        :src="pharmacy.logo"
        :alt="pharmacy.name"
        class="size-32 rounded-3xl object-cover shadow-float sm:size-40"
        @error="logoOk = false"
      />
      <span
        v-else
        data-logo
        class="grid size-32 place-items-center rounded-3xl bg-btn text-5xl font-semibold text-btn-fg shadow-float sm:size-40"
      >{{ words[0]?.[0] }}</span>

      <h1 class="display text-[40px] leading-[1.1] tracking-[-1.2px] sm:text-[56px] lg:text-[68px] lg:tracking-[-2px] rtl:tracking-normal">
        <span v-for="(w, i) in words" :key="i" class="inline-block overflow-hidden pb-[0.08em] align-bottom">
          <span data-word class="inline-block">{{ w }}</span><span v-if="i < words.length - 1">&nbsp;</span>
        </span>
      </h1>
    </div>
    <p data-greet class="mt-10 text-center text-[17px] text-ink-2">{{ $t('dashboard.welcome', { name: user?.name }) }}</p>
  </div>
</template>
