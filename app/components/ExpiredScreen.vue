<script setup lang="ts">
const { pharmacy } = usePharmacy();
const { date } = useFormat();
const { locale, setLocale } = useI18n();
const { theme, toggle } = useTheme();
const logoOk = ref(true);
</script>

<template>
  <div class="relative grid min-h-screen place-items-center bg-canvas p-6">
    <div class="absolute top-4 end-4 flex items-center gap-2">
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

    <div
      v-reveal.stagger
      class="flex w-full max-w-[520px] flex-col items-center gap-4 text-center"
    >
      <img
        v-if="pharmacy?.logo && logoOk"
        :src="pharmacy.logo"
        alt=""
        class="size-16 rounded-xl object-cover shadow-float"
        @error="logoOk = false"
      />
      <span class="badge red"
        ><AppIcon name="lucide:lock" :size="13" />{{
          $t("expired.badge")
        }}</span
      >
      <h1
        class="display text-[40px] leading-[1.3] tracking-[-1.2px] rtl:tracking-normal"
      >
        {{ $t("expired.title") }}
      </h1>
      <p class="text-[17px] leading-[27px] text-ink-2">
        {{ $t("expired.body", { name: pharmacy?.name }) }}
      </p>

      <div class="paper flex w-full items-center justify-between gap-3">
        <span class="text-muted">{{ $t("expired.endedOn") }}</span>
        <strong>{{ pharmacy ? date(pharmacy.expired) : "" }}</strong>
      </div>

      <div class="flex w-full flex-wrap gap-2">
        <NuxtLink class="btn flex-1 justify-center" to="/trueemit/new_period">
          <AppIcon name="lucide:calendar-clock" :size="16" />{{
            $t("expired.renew")
          }}
        </NuxtLink>
        <a
          class="tool flex-1 justify-center"
          href="https://trueemit.dev/contact"
          target="_blank"
          rel="noopener"
        >
          {{ $t("expired.contact") }}
        </a>
      </div>
    </div>
  </div>
</template>
