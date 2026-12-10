<script setup lang="ts">
/**
 * Step 2: the subscription end ("valid until"). A date, or a quick period added to the base:
 * today for a new install, the current end when it is still in the future.
 * Emits the end of the chosen day (local time) in Unix ms.
 */
const props = defineProps<{ current?: number; submitLabel: string; busy?: boolean; error?: string }>();
const emit = defineEmits<{ next: [expired: number]; back: [] }>();
const { date: fmt } = useFormat();

const pad = (n: number) => String(n).padStart(2, "0");
const toInput = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
function endOfDay(value: string) {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y!, m! - 1, d!, 23, 59, 59, 999).getTime();
}

const today = toInput(new Date());
const base = computed(() =>
  props.current && props.current > Date.now() ? new Date(props.current) : new Date(),
);

const PERIODS = [1, 3, 6, 12] as const;
function plusMonths(months: number) {
  const d = new Date(base.value);
  d.setMonth(d.getMonth() + months);
  return toInput(d);
}

const value = ref(plusMonths(12));
const chosen = computed(() => PERIODS.find((m) => plusMonths(m) === value.value));
const days = computed(() =>
  value.value ? Math.max(0, Math.ceil((endOfDay(value.value) - Date.now()) / 86_400_000)) : 0,
);
const valid = computed(() => !!value.value && value.value >= today);

function submit() {
  if (valid.value && !props.busy) emit("next", endOfDay(value.value));
}
</script>

<template>
  <LicenseCard
    icon="lucide:calendar-clock"
    :title="$t('license.periodTitle')"
    :hint="$t('license.periodHint')"
    @submit="submit"
  >
    <div v-if="current" class="paper mb-5 flex items-center justify-between gap-3 text-[13px]">
      <span class="text-muted">{{ $t("license.currentEnd") }}</span>
      <strong class="tabular-nums">{{ fmt(current) }}</strong>
    </div>

    <fieldset class="m-0 border-0 p-0">
      <legend class="mb-2.5 text-xs text-muted">{{ $t("license.quick") }}</legend>
      <div class="grid grid-cols-4 gap-1.5">
        <button
          v-for="m in PERIODS"
          :key="m"
          type="button"
          class="rounded-lg border px-2 py-2 text-[13px] font-medium tabular-nums transition-all duration-300"
          :class="
            chosen === m
              ? 'border-transparent bg-btn text-btn-fg shadow-float'
              : 'border-ink/15 bg-surface/60 text-ink-2 hover:border-ink/30 hover:text-ink'
          "
          :aria-pressed="chosen === m"
          @click="value = plusMonths(m)"
        >
          {{ m === 12 ? $t("license.oneYear") : $t("license.months", { n: m }) }}
        </button>
      </div>
    </fieldset>

    <label class="group relative mt-6 block">
      <span class="mb-1.5 flex items-center gap-2 text-xs text-muted">
        <AppIcon name="lucide:calendar" :size="14" />{{ $t("license.validUntil") }}
      </span>
      <input
        v-model="value"
        type="date"
        :min="today"
        required
        class="block w-full border-0 border-b border-ink/25 bg-transparent pt-1 pb-2.5 text-[15px] text-ink tabular-nums outline-none transition-colors focus:border-ink/40"
      />
      <span
        class="pointer-events-none absolute inset-x-0 bottom-0 h-px scale-x-0 bg-accent transition-transform duration-500 ease-out group-focus-within:scale-x-100 ltr:origin-left rtl:origin-right"
        aria-hidden="true"
      />
    </label>

    <p class="mt-4 mb-0 flex items-center justify-between text-[13px]" aria-live="polite">
      <span class="text-muted">{{ valid ? fmt(endOfDay(value)) : $t("license.pickFuture") }}</span>
      <span v-if="valid" class="badge green tabular-nums">{{ $t("license.days", { n: days }) }}</span>
    </p>

    <p v-if="error" class="error-box mt-5 mb-0" role="alert">{{ $t(error) }}</p>

    <LicenseSubmit :label="submitLabel" :busy="busy" :disabled="!valid" />
    <button
      type="button"
      class="mt-3 w-full rounded-lg py-2 text-[13px] text-muted transition-colors hover:text-ink"
      @click="emit('back')"
    >
      {{ $t("common.back") }}
    </button>
  </LicenseCard>
</template>
