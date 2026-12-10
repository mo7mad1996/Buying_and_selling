<script setup lang="ts">
/**
 * Change the subscription end. The TRUEEMIT password is checked first, and again by the
 * server with the new date. Reachable from the expired screen, or directly at /trueemit/new_period.
 */
definePageMeta({ layout: "blank" });
const { t } = useI18n();
const { pharmacy, isExpired, daysLeft } = usePharmacy();
const { date } = useFormat();
useHead({ title: () => t("license.periodPageTitle") });

const step = ref(0);
const password = ref("");
const expired = ref(0);
const busy = ref(false);
const error = ref("");

const steps = computed(() => [t("license.steps.password"), t("license.steps.period"), t("license.steps.done")]);

async function save(ms: number) {
  busy.value = true;
  error.value = "";
  try {
    const res = await api<{ business: { expired: number } }>("/trueemit/update_client", {
      method: "POST",
      body: { password: password.value, expired: ms },
    });
    expired.value = res.business.expired;
    step.value = 2;
  } catch (err) {
    const code = apiErrorCode(err);
    if (code === "wrong-password") {
      // Should not happen (checked in step 1), but if it does, ask again.
      password.value = "";
      step.value = 0;
      return;
    }
    error.value = code === "network" ? "errors.network" : "license.failed";
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <LicenseShell
    :eyebrow="isExpired ? $t('expired.badge') : $t('license.periodEyebrow')"
    :tone="isExpired ? 'danger' : 'success'"
    :title="isExpired ? $t('license.expiredTitle') : $t('license.periodPageTitle')"
    :body="isExpired ? $t('license.expiredBody') : $t('license.periodBody')"
    :steps="steps"
    :step="step"
  >
    <template #aside>
      <div
        v-if="pharmacy"
        data-fade
        class="mt-8 inline-flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-ink/10 bg-card/60 px-4 py-3 text-[13px] backdrop-blur"
      >
        <span class="font-semibold">{{ pharmacy.name }}</span>
        <span class="h-4 w-px bg-ink/15" aria-hidden="true" />
        <span class="text-muted">
          {{ isExpired ? $t("expired.endedOn") : $t("license.currentEnd") }}
          <strong class="text-ink tabular-nums">{{ date(pharmacy.expired) }}</strong>
        </span>
        <span v-if="!isExpired" class="badge green tabular-nums">{{ $t("license.days", { n: daysLeft }) }}</span>
      </div>
    </template>

    <LicensePassword
      v-if="step === 0"
      :hint="$t('license.periodPasswordHint')"
      @next="(p) => ((password = p), (step = 1))"
    />
    <LicenseExpiry
      v-else-if="step === 1"
      :current="pharmacy?.expired"
      :submit-label="$t('license.savePeriod')"
      :busy="busy"
      :error="error"
      @next="save"
      @back="step = 0"
    />
    <LicenseDone
      v-else
      :title="$t('license.periodSaved')"
      :name="pharmacy?.name"
      :expired="expired"
      :action="$t('license.toDashboard')"
      to="/"
    />
  </LicenseShell>
</template>
