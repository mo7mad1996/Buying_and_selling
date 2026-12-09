<script setup lang="ts">
const emit = defineEmits<{ menu: [] }>();
const { theme, toggle } = useTheme();
const { locale, setLocale } = useI18n();
const { logout } = useAuth();
const { daysLeft } = usePharmacy();

// The renewal reminder can be dismissed for the rest of the day; it comes back tomorrow.
const DISMISS_KEY = "te:renew-reminder-dismissed";
const today = new Date().toISOString().slice(0, 10);
const dismissed = ref(localStorage.getItem(DISMISS_KEY) === today);
function dismiss() {
  localStorage.setItem(DISMISS_KEY, today);
  dismissed.value = true;
}
</script>

<template>
  <header
    class="sticky top-0 z-20 flex h-15 items-center gap-2 border-b border-line bg-canvas/90 px-3 backdrop-blur-md lg:px-6"
  >
    <button
      class="icon-btn lg:hidden"
      :aria-label="$t('common.menu')"
      @click="emit('menu')"
    >
      <AppIcon name="lucide:menu" />
    </button>
    <div class="flex-1" />
    <span
      v-if="daysLeft <= 14 && !dismissed"
      v-reveal
      class="badge amber gap-0! py-0! pe-0.5!"
    >
      <a
        href="https://trueemit.dev/contact"
        target="_blank"
        rel="noopener"
        class="inline-flex items-center gap-1 py-0.5 text-warning"
        :title="$t('dashboard.renewNow')"
      >
        <AppIcon name="lucide:triangle-alert" :size="13" />{{
          $t("dashboard.expiresIn", { n: daysLeft })
        }}
      </a>
      <button
        type="button"
        class="ms-1 grid size-5 place-items-center rounded text-warning/70 hover:bg-warning/15 hover:text-warning"
        :aria-label="$t('dashboard.dismiss')"
        @click="dismiss"
      >
        <AppIcon name="lucide:x" :size="12" />
      </button>
    </span>
    <div class="segmented" role="group" :aria-label="$t('settings.language')">
      <button :class="{ on: locale === 'ar' }" @click="setLocale('ar')">
        <AppIcon name="tabler-flags:egypt" class="h-4" />
      </button>
      <button :class="{ on: locale === 'en' }" @click="setLocale('en')">
        <AppIcon name="tabler-flags:united-kingdom" class="h-4" />
      </button>
    </div>
    <button class="icon-btn" :aria-label="$t('settings.theme')" @click="toggle">
      <AppIcon :name="theme === 'dark' ? 'lucide:sun' : 'lucide:moon'" />
    </button>
    <button class="tool" @click="logout">
      <AppIcon name="lucide:log-out" class="flip-rtl" :size="16" />{{
        $t("auth.logout")
      }}
    </button>
  </header>
</template>
