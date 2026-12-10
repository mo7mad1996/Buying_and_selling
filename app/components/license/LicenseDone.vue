<script setup lang="ts">
import gsap from "gsap";

/** Last step: confirmation with the business name and the new subscription end. */
const props = defineProps<{ title: string; name?: string; expired: number; action: string; to: string }>();
const { date } = useFormat();
const mark = ref<SVGPathElement>();

onMounted(() => {
  if (!mark.value || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const len = mark.value.getTotalLength();
  gsap.fromTo(
    mark.value,
    { strokeDasharray: len, strokeDashoffset: len },
    { strokeDashoffset: 0, duration: 0.9, delay: 0.35, ease: "power3.inOut" },
  );
});

// A full load, so the app starts again with the new state (and signs in fresh).
const go = () => window.location.assign(props.to);
</script>

<template>
  <LicenseCard icon="lucide:shield" :title="title" @submit="go">
    <div class="flex flex-col items-center gap-4 text-center">
      <svg viewBox="0 0 52 52" class="size-16 text-success" aria-hidden="true">
        <circle cx="26" cy="26" r="24" fill="none" stroke="currentColor" stroke-opacity=".18" stroke-width="2" />
        <path
          ref="mark"
          d="M15 27l7 7 15-16"
          fill="none"
          stroke="currentColor"
          stroke-width="3"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
      <p v-if="name" class="m-0 text-lg font-semibold">{{ name }}</p>
      <div class="paper flex w-full items-center justify-between gap-3 text-[13px]">
        <span class="text-muted">{{ $t("license.validUntil") }}</span>
        <strong class="tabular-nums">{{ date(expired) }}</strong>
      </div>
    </div>
    <LicenseSubmit :label="action" />
  </LicenseCard>
</template>
