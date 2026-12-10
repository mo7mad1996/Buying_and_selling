<script setup lang="ts">
/** Full width submit button with a spinner and a nudging arrow. */
defineProps<{ label: string; busy?: boolean; disabled?: boolean }>();
</script>

<template>
  <button
    class="btn group/btn relative mt-8 w-full overflow-hidden py-2.5!"
    type="submit"
    :disabled="busy || disabled"
    :aria-busy="busy"
  >
    <span
      v-if="busy"
      class="size-4 animate-spin rounded-full border-2 border-current border-t-transparent"
      :aria-label="$t('common.saving')"
    />
    <template v-else>
      <span>{{ label }}</span>
      <AppIcon
        name="lucide:chevron-right"
        :size="15"
        class="transition-transform duration-300 group-hover/btn:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover/btn:-translate-x-0.5"
      />
    </template>
  </button>
</template>
