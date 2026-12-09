<script setup lang="ts">
import gsap from "gsap";

/** Frosted glass sign-in card. Emits nothing: it signs in and routes on its own. */
const { login } = useAuth();
const route = useRoute();

const username = ref("");
const password = ref("");
const error = ref("");
const submitting = ref(false);
const card = ref<HTMLFormElement>();

async function submit() {
  if (submitting.value) return;
  submitting.value = true;
  error.value = "";
  const res = await login(username.value, password.value);
  if (res === "ok") {
    await gsap.to(card.value!, {
      y: -12,
      opacity: 0,
      duration: 0.35,
      ease: "power2.in",
    });
    return navigateTo(String(route.query.next || "/"));
  }
  submitting.value = false;
  error.value =
    res === "inactive"
      ? "auth.inactive"
      : res === "network"
        ? "errors.network"
        : "auth.invalid";
  password.value = "";
  gsap.fromTo(
    card.value!,
    { x: -10 },
    { x: 0, duration: 0.6, ease: "elastic.out(1, 0.3)" },
  );
}
</script>

<template>
  <form
    ref="card"
    class="relative w-full max-w-[400px] rounded-2xl border border-ink/15 bg-card/80 p-7 shadow-overlay backdrop-blur-xl sm:p-8"
    novalidate
    @submit.prevent="submit"
  >
    <header class="mb-8 text-center">
      <h2 class="text-xl font-semibold tracking-tight">
        {{ $t("auth.login") }}
      </h2>
      <p class="mt-1 text-xs text-muted">{{ $t("auth.welcomeBack") }}</p>
      <!-- Gradient hairline from the original design -->
      <span
        class="mx-auto mt-4 block h-px w-full bg-linear-to-r from-transparent via-accent to-transparent"
        aria-hidden="true"
      />
    </header>

    <div class="flex flex-col gap-5">
      <LoginField
        v-model="username"
        :label="$t('auth.username')"
        icon="lucide:user"
        autocomplete="username"
        autofocus
      />
      <LoginField
        v-model="password"
        :label="$t('auth.password')"
        icon="lucide:lock"
        type="password"
        autocomplete="current-password"
      />
    </div>

    <Transition
      enter-active-class="transition duration-300 ease-out"
      enter-from-class="-translate-y-1 opacity-0"
      leave-active-class="transition duration-200"
      leave-to-class="opacity-0"
    >
      <p v-if="error" class="error-box mt-5 mb-0" role="alert">
        {{ $t(error) }}
      </p>
    </Transition>

    <button
      class="btn group/btn relative mt-8 w-full overflow-hidden py-2.5!"
      type="submit"
      :disabled="submitting || !username || !password"
    >
      <span
        v-if="submitting"
        class="size-4 animate-spin rounded-full border-2 border-current border-t-transparent"
        :aria-label="$t('common.saving')"
      />
      <template v-else>
        <span>{{ $t("auth.login") }}</span>
        <AppIcon
          name="lucide:chevron-right"
          :size="15"
          class="transition-transform duration-300 group-hover/btn:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover/btn:-translate-x-0.5"
        />
      </template>
    </button>
  </form>
</template>
