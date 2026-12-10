<script setup lang="ts">
import gsap from "gsap";

/**
 * Frame for the activation and renewal pages: the sign-in page's particle network, an editorial
 * headline, a step rail and a glass card that slides between steps.
 */
const props = defineProps<{
  eyebrow: string;
  title: string;
  body?: string;
  steps: string[];
  step: number;
  /** Tone of the eyebrow dot. */
  tone?: "success" | "warning" | "danger";
}>();

const { locale, setLocale } = useI18n();
const { theme, toggle } = useTheme();
const year = new Date().getFullYear();

// Words, never letters, so Arabic keeps its joined shapes during the reveal.
const words = computed(() => props.title.split(/\s+/));

const root = ref<HTMLElement>();
const reduce = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

onMounted(() => {
  if (reduce()) return;
  const q = gsap.utils.selector(root.value!);
  gsap
    .timeline({ defaults: { ease: "power4.out" } })
    .from(q("[data-word]"), { yPercent: 110, duration: 1.1, stagger: 0.07 })
    .from(
      q("[data-fade]"),
      { opacity: 0, y: 12, duration: 0.8, stagger: 0.06 },
      "-=0.85",
    )
    .from(
      q("[data-card]"),
      { opacity: 0, y: 28, scale: 0.98, duration: 0.9 },
      "-=0.9",
    );
});

// Steps slide up and out, the next one rises in (the elfa7s activation motion, softened).
const onEnter = (el: Element, done: () => void) =>
  reduce()
    ? done()
    : gsap.fromTo(
        el,
        { opacity: 0, y: 36, rotateX: -6 },
        {
          opacity: 1,
          y: 0,
          rotateX: 0,
          duration: 0.6,
          ease: "power3.out",
          clearProps: "transform",
          onComplete: done,
        },
      );
const onLeave = (el: Element, done: () => void) =>
  reduce()
    ? done()
    : gsap.to(el, {
        opacity: 0,
        y: -36,
        duration: 0.3,
        ease: "power2.in",
        onComplete: done,
      });

const dot = computed(
  () =>
    ({ success: "bg-success", warning: "bg-warning", danger: "bg-danger" })[
      props.tone ?? "success"
    ],
);
</script>

<template>
  <div ref="root" class="relative isolate min-h-screen overflow-hidden">
    <LoginParticles class="-z-10" />
    <div
      class="pointer-events-none absolute inset-0 -z-10 bg-radial-[at_30%_50%] from-transparent via-canvas/10 to-canvas/50 dark:via-canvas/30 dark:to-canvas/85"
      aria-hidden="true"
    />

    <div
      class="pointer-events-none mx-auto flex min-h-screen max-w-[1200px] flex-col px-5 py-5 sm:px-8 sm:py-6"
    >
      <header
        data-fade
        class="pointer-events-auto flex items-center justify-between gap-4"
      >
        <div class="flex items-center gap-2.5">
          <span
            class="grid size-9 place-items-center rounded-lg border border-ink/10 bg-card/70 backdrop-blur"
          >
            <img src="/trueemit-icon.svg" alt="" class="h-4.5 w-auto" />
          </span>
          <span class="text-[15px] font-semibold tracking-[-0.2px]"
            >TRUEEMIT</span
          >
        </div>
        <div class="flex items-center gap-2">
          <div class="segmented">
            <button
              :class="{ on: locale === 'ar' }"
              aria-label="العربية"
              @click="setLocale('ar')"
            >
              <AppIcon name="tabler-flags:egypt" class="h-4" />
            </button>
            <button
              :class="{ on: locale === 'en' }"
              aria-label="English"
              @click="setLocale('en')"
            >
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

      <main
        class="grid flex-1 items-center gap-12 py-12 lg:grid-cols-[minmax(0,1fr)_420px] lg:gap-20"
      >
        <section class="max-w-2xl">
          <p
            data-fade
            class="mb-5 inline-flex items-center gap-2 rounded-full border border-ink/10 bg-canvas/50 px-3 py-1 text-xs text-muted backdrop-blur"
          >
            <span class="size-1.5 rounded-full" :class="dot" />
            {{ eyebrow }}
          </p>
          <h1
            class="display text-[40px] leading-[1.1] tracking-[-1.3px] sm:text-[56px] lg:text-[64px] lg:tracking-[-2px] rtl:tracking-normal"
          >
            <span
              v-for="(w, i) in words"
              :key="`${title}-${i}`"
              class="inline-block overflow-hidden pb-[0.1em] align-bottom"
            >
              <span data-word class="inline-block">{{ w }}</span
              ><span v-if="i < words.length - 1">&nbsp;</span>
            </span>
          </h1>
          <p
            v-if="body"
            data-fade
            class="mt-6 max-w-md text-[17px] leading-[27px] text-ink-2"
          >
            {{ body }}
          </p>
          <slot name="aside" />

          <!-- Step rail -->
          <ol
            data-fade
            class="mt-10 hidden max-w-md list-none flex-col gap-0 p-0 sm:flex"
            :aria-label="eyebrow"
          >
            <li
              v-for="(label, i) in steps"
              :key="label"
              class="relative flex items-center gap-3 py-2 text-sm transition-colors duration-500"
              :class="i === step ? 'text-ink' : i < step ? 'text-ink-2' : 'text-faint'"
              :aria-current="i === step ? 'step' : undefined"
            >
              <span
                class="relative z-10 grid size-7 shrink-0 place-items-center rounded-full border text-xs font-semibold tabular-nums transition-all duration-500"
                :class="
                  i < step
                    ? 'border-transparent bg-btn text-btn-fg'
                    : i === step
                      ? 'border-accent bg-card text-ink shadow-[0_0_0_4px_color-mix(in_oklab,var(--accent)_18%,transparent)]'
                      : 'border-ink/15 bg-card/60'
                "
              >
                <AppIcon v-if="i < step" name="lucide:check" :size="13" />
                <template v-else>{{ i + 1 }}</template>
              </span>
              <span :class="{ 'font-medium': i === step }">{{ label }}</span>
              <span
                v-if="i < steps.length - 1"
                class="absolute start-[13.5px] top-[38px] h-[calc(100%-28px)] w-px transition-colors duration-500"
                :class="i < step ? 'bg-ink/40' : 'bg-ink/10'"
                aria-hidden="true"
              />
            </li>
          </ol>
        </section>

        <div
          data-card
          class="pointer-events-auto flex justify-center [perspective:900px] lg:justify-end"
        >
          <Transition :css="false" mode="out-in" @enter="onEnter" @leave="onLeave">
            <div :key="step" class="w-full max-w-[420px]">
              <!-- Phones: the rail is hidden, so a compact counter keeps the place. -->
              <p class="mb-3 text-center text-xs text-muted tabular-nums sm:hidden">
                {{ step + 1 }} / {{ steps.length }} · {{ steps[step] }}
              </p>
              <slot />
            </div>
          </Transition>
        </div>
      </main>

      <footer
        data-fade
        class="pointer-events-auto flex items-center justify-between gap-4 text-xs text-muted"
      >
        <span
          >© {{ year }} · {{ $t("auth.poweredBy") }}
          <a href="https://trueemit.dev/contact" target="_blank" rel="noopener"
            >TRUEEMIT</a
          ></span
        >
        <span class="inline-flex items-center gap-1.5">
          <AppIcon name="lucide:lock" :size="12" />{{ $t("license.secure") }}
        </span>
      </footer>
    </div>
  </div>
</template>
