<script setup lang="ts">
import type { BootStatus } from "~/composables/usePharmacy";

const props = defineProps<{ status: BootStatus }>();
defineEmits<{ retry: [] }>();
const reload = () => window.location.reload();

const content = computed(() => {
  switch (props.status) {
    case "invalid":
      return {
        title: "boot.invalidTitle",
        body: "boot.invalidBody",
        retry: false,
      };
    case "not-found":
      return {
        title: "boot.notFoundTitle",
        body: "boot.notFoundBody",
        retry: true,
      };
    case "error":
      return { title: "boot.errorTitle", body: "boot.errorBody", retry: true };
    default:
      return null;
  }
});
</script>

<template>
  <div class="grid min-h-screen place-items-center bg-surface p-6">
    <DashLoader v-if="!content" :label="$t('boot.loading')" />
    <div
      v-else
      v-reveal
      class="card flex max-w-[440px] flex-col items-center gap-3 text-center"
    >
      <span
        class="grid size-11 place-items-center rounded-full bg-paper text-warning"
        ><AppIcon name="lucide:triangle-alert" :size="22"
      /></span>
      <h1 class="display text-[28px]">{{ $t(content.title) }}</h1>
      <p class="mb-2 text-muted">{{ $t(content.body) }}</p>

      <div class="flex flex-wrap gap-2 w-full">
        <a
          class="flex items-center gap-3 flex-1 btn rounded-md"
          href="https://trueemit.dev/contact"
          target="_blank"
          rel="noopener"
        >
          <img src="/trueemit-icon.svg" alt="" class="h-4.5 w-auto" />{{
            $t("boot.contact")
          }}
        </a>
        <button class="tool justify-center flex-1 group" @click="reload">
          <AppIcon
            name="lucide:refresh-cw"
            class="group-hover:duration-300 group-hover:-rotate-180 group-focus:duration-300 group-focus:-rotate-180"
            :size="16"
          />

          <span> {{ $t("boot.reload") }} </span>
        </button>
      </div>
    </div>
  </div>
</template>
