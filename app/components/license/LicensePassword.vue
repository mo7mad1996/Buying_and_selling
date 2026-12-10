<script setup lang="ts">
/**
 * Step 1 of activation and renewal: the TRUEEMIT password.
 * The server compares it with the secret file (activation) or the stored hash (renewal)
 * and counts wrong renewal attempts.
 */
defineProps<{ hint: string }>();
const emit = defineEmits<{ next: [password: string] }>();

const password = ref("");
const error = ref("");
const remaining = ref<number | null>(null);
const busy = ref(false);
const card = ref<{ shake: () => void }>();

async function submit() {
  if (busy.value || !password.value) return;
  busy.value = true;
  error.value = "";
  try {
    await api("/trueemit/password", {
      method: "POST",
      body: { password: password.value },
    });
    emit("next", password.value);
  } catch (err) {
    const code = apiErrorCode(err);
    if (code === "wrong-password") {
      const left = Number(apiErrorData(err).remaining);
      // Activation never counts attempts (the server answers the full 10), renewal does.
      remaining.value = Number.isFinite(left) && left < 10 ? left : null;
      error.value = "license.wrongPassword";
    } else {
      remaining.value = null;
      error.value = code === "network" ? "errors.network" : "license.failed";
    }
    password.value = "";
    card.value?.shake();
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <LicenseCard
    ref="card"
    icon="lucide:key-round"
    :title="$t('license.passwordTitle')"
    :hint="hint"
    @submit="submit"
  >
    <LoginField
      v-model="password"
      :label="$t('auth.password')"
      icon="lucide:lock"
      type="password"
      autocomplete="off"
      autofocus
    />

    <Transition
      enter-active-class="transition duration-300 ease-out"
      enter-from-class="-translate-y-1 opacity-0"
      leave-active-class="transition duration-200"
      leave-to-class="opacity-0"
    >
      <div v-if="error" class="error-box mt-5 mb-0" role="alert">
        {{ $t(error) }}
        <strong v-if="remaining !== null" class="mt-1 block">
          {{ remaining > 0 ? $t("license.attemptsLeft", { n: remaining }) : $t("license.wiped") }}
        </strong>
      </div>
    </Transition>

    <LicenseSubmit :label="$t('license.continue')" :busy="busy" :disabled="!password" />
  </LicenseCard>
</template>
