<script setup lang="ts">
import gsap from "gsap";

const { pharmacy, status, isExpired, load, startClock } = usePharmacy();
const { locale, locales } = useI18n();

const dir = computed(
  () =>
    (locales.value as { code: string; dir?: "rtl" | "ltr" }[]).find(
      (l) => l.code === locale.value,
    )?.dir ?? "ltr",
);
useHead({
  htmlAttrs: { lang: locale, dir },
  title: () => pharmacy.value?.name ?? "TRUEEMIT",
  link: () =>
    pharmacy.value?.logo ? [{ rel: "icon", href: pharmacy.value.logo }] : [],
});

let stopClock: (() => void) | undefined;
onMounted(async () => {
  await load();
  stopClock = startClock();
});
onBeforeUnmount(() => stopClock?.());

const pageTransition = {
  css: false,
  mode: "out-in" as const,
  onEnter: (el: Element, done: () => void) =>
    gsap.fromTo(
      el,
      { opacity: 0, y: 10 },
      {
        opacity: 1,
        y: 0,
        duration: 0.35,
        ease: "power2.out",
        clearProps: "transform",
        onComplete: done,
      },
    ),
  onLeave: (el: Element, done: () => void) =>
    gsap.to(el, { opacity: 0, y: -6, duration: 0.15, onComplete: done }),
};
</script>

<template>
  <NuxtRouteAnnouncer />
  <!-- The app is only mounted for a known, active subscription. -->
  <BootScreen v-if="status !== 'ready'" :status="status" @retry="load" />
  <ExpiredScreen v-else-if="isExpired" />
  <NuxtLayout v-else>
    <NuxtPage :transition="pageTransition" />
  </NuxtLayout>
  <AppToaster />
</template>
