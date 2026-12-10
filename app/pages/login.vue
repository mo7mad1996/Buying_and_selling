<script setup lang="ts">
import gsap from "gsap";

definePageMeta({ layout: "blank" });

const { pharmacy } = usePharmacy();
const { locale, setLocale } = useI18n();
const { theme, toggle } = useTheme();
const logoOk = ref(true);

// Split by words (never letters) so Arabic keeps its joined shapes during the reveal.
const words = computed(() => (pharmacy.value?.name ?? "TRUEEMIT").split(/\s+/));

// Live clock: a small editorial detail in the corner.
const now = ref(new Date());
let tick: number | undefined;
const time = computed(() =>
  new Intl.DateTimeFormat(locale.value === "ar" ? "ar-EG" : "en-US", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(now.value),
);
const year = new Date().getFullYear();

const root = ref<HTMLElement>();
onMounted(() => {
  tick = window.setInterval(() => (now.value = new Date()), 15_000);
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const q = gsap.utils.selector(root.value!);
  gsap
    .timeline({ defaults: { ease: "power4.out" } })
    .from(q("[data-word]"), { yPercent: 110, duration: 1.1, stagger: 0.08 })
    .from(
      q("[data-fade]"),
      { opacity: 0, y: 12, duration: 0.8, stagger: 0.08 },
      "-=0.8",
    )
    .from(
      q("[data-card]"),
      { opacity: 0, y: 24, scale: 0.98, duration: 0.9 },
      "-=0.9",
    );
});
onBeforeUnmount(() => window.clearInterval(tick));
</script>

<template>
  <div ref="root" class="relative isolate min-h-screen overflow-hidden">
    <LoginParticles class="-z-10" />
    <!-- Soft vignette so text stays readable over the network -->
    <div
      class="pointer-events-none absolute inset-0 -z-10 bg-radial-[at_30%_50%] from-transparent via-canvas/10 to-canvas/45 dark:via-canvas/30 dark:to-canvas/80"
      aria-hidden="true"
    />

    <div
      class="pointer-events-none mx-auto flex min-h-screen max-w-[1200px] flex-col px-5 py-5 sm:px-8 sm:py-6"
    >
      <!-- Top bar -->
      <header
        data-fade
        class="pointer-events-auto flex items-center justify-between gap-4"
      >
        <div class="flex items-center gap-2.5">
          <img
            v-if="pharmacy?.logo && logoOk"
            :src="pharmacy.logo"
            alt=""
            class="h-9 w-auto max-w-md rounded-lg object-contain"
            @error="logoOk = false"
          />
          <span
            v-else
            class="grid size-9 place-items-center rounded-lg bg-btn font-semibold text-btn-fg"
            >{{ words[0]?.[0] }}</span
          >
          <span class="text-[15px] font-semibold tracking-[-0.2px]">{{
            pharmacy?.name
          }}</span>
        </div>
        <div class="flex items-center gap-2">
          <div class="segmented">
            <button :class="{ on: locale === 'ar' }" @click="setLocale('ar')">
              <AppIcon name="tabler-flags:egypt" class="h-4" />
            </button>
            <button :class="{ on: locale === 'en' }" @click="setLocale('en')">
              <AppIcon name="tabler-flags:united-kingdom" class="h-4" />
            </button>
          </div>
          <button
            class="icon-btn"
            :aria-label="$t('settings.theme')"
            @click="toggle"
          >
            <AppIcon :name="theme === 'dark' ? 'lucide:sun' : 'lucide:moon'" />
          </button>
        </div>
      </header>

      <!-- Hero + form -->
      <main
        class="grid flex-1 items-center gap-12 py-12 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-20"
      >
        <section class="max-w-2xl">
          <p
            data-fade
            class="mb-5 inline-flex items-center gap-2 rounded-full border border-ink/10 bg-canvas/50 px-3 py-1 text-xs text-muted backdrop-blur"
          >
            <span class="size-1.5 rounded-full bg-success" />
            {{ $t("auth.eyebrow") }}
          </p>
          <h1
            class="display text-[44px] leading-[1.08] tracking-[-1.45px] sm:text-[64px] lg:text-[76px] lg:tracking-[-2.4px] rtl:tracking-normal"
          >
            <span
              v-for="(w, i) in words"
              :key="i"
              class="inline-block overflow-hidden pb-[0.08em] align-bottom"
            >
              <span data-word class="inline-block">{{ w }}</span
              ><span v-if="i < words.length - 1">&nbsp;</span>
            </span>
          </h1>
          <p
            data-fade
            class="mt-6 max-w-md text-[17px] leading-[27px] text-ink-2"
          >
            {{ $t("auth.tagline") }}
          </p>
        </section>

        <div
          data-card
          class="pointer-events-auto flex justify-center lg:justify-end"
        >
          <LoginForm />
        </div>
      </main>

      <!-- Footer -->
      <footer
        data-fade
        class="pointer-events-auto flex items-center justify-between gap-4 text-xs text-muted"
      >
        <span
          >© {{ year }} · {{ $t("auth.poweredBy") }}
          <a href="https://trueemit.dev" target="_blank" rel="noopener"
            >TRUEEMIT</a
          ></span
        >
        <span class="tabular-nums">{{ time }}</span>
      </footer>
    </div>
  </div>
</template>
