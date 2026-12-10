<script setup lang="ts">
import type { PharmacyEditable } from "~/composables/usePharmacy";

/**
 * Activation of a new install (open while the `secret` file exists and no business does):
 * the password from the file, the subscription end, then the business details.
 * Saving stores everything in our database and deletes the file.
 */
definePageMeta({ layout: "blank" });
const { t } = useI18n();
useHead({ title: () => t("license.newTitle") });

const step = ref(0);
const password = ref("");
const expired = ref(0);
const name = ref("");
const busy = ref(false);
const error = ref("");

const steps = computed(() => [
  t("license.steps.password"),
  t("license.steps.period"),
  t("license.steps.business"),
  t("license.steps.done"),
]);

async function save(data: PharmacyEditable) {
  busy.value = true;
  error.value = "";
  try {
    const res = await api<{ business: { name: string; expired: number } }>("/trueemit/save_client", {
      method: "POST",
      body: { ...data, password: password.value, expired: expired.value },
    });
    name.value = res.business.name;
    expired.value = res.business.expired;
    step.value = 3;
  } catch (err) {
    const code = apiErrorCode(err);
    error.value = code === "network" ? "errors.network" : code === "license" ? "license.alreadyActive" : "license.failed";
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <LicenseShell
    :eyebrow="$t('license.newEyebrow')"
    :title="$t('license.newTitle')"
    :body="$t('license.newBody')"
    :steps="steps"
    :step="step"
  >
    <LicensePassword
      v-if="step === 0"
      :hint="$t('license.newPasswordHint')"
      @next="(p) => ((password = p), (step = 1))"
    />
    <LicenseExpiry
      v-else-if="step === 1"
      :submit-label="$t('license.continue')"
      @next="(ms) => ((expired = ms), (step = 2))"
      @back="step = 0"
    />
    <LicenseBusiness
      v-else-if="step === 2"
      :busy="busy"
      :error="error"
      @submit="save"
      @back="step = 1"
    />
    <LicenseDone
      v-else
      :title="$t('license.activated')"
      :name="name"
      :expired="expired"
      :action="$t('license.toLogin')"
      to="/login"
    />
  </LicenseShell>
</template>
