<script setup lang="ts">
import type { PharmacyEditable } from "~/composables/usePharmacy";

/**
 * Step 3 of activation: the business details. The logo is saved in the project's uploads
 * folder as soon as it is picked, so the preview is the real file.
 */
defineProps<{ busy?: boolean; error?: string }>();
const emit = defineEmits<{ submit: [data: PharmacyEditable]; back: [] }>();
const { uploadLogo } = usePharmacy();

const form = reactive({ name: "", phone: "", cr: "", address: "", website_url: "", logo: "" });
const uploading = ref(false);
const uploadError = ref("");
const fileInput = ref<HTMLInputElement>();

async function onLogo(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (!file) return;
  uploadError.value = "";
  if (file.size > 5 * 1024 * 1024) return (uploadError.value = "license.tooLarge");
  uploading.value = true;
  try {
    form.logo = await uploadLogo(file);
  } catch {
    uploadError.value = "settings.uploadFailed";
  } finally {
    uploading.value = false;
    if (fileInput.value) fileInput.value.value = "";
  }
}

function submit() {
  if (!form.name.trim() || uploading.value) return;
  emit("submit", { ...form, name: form.name.trim() });
}
</script>

<template>
  <LicenseCard
    icon="lucide:house"
    :title="$t('license.businessTitle')"
    :hint="$t('license.businessHint')"
    @submit="submit"
  >
    <!-- Logo -->
    <div class="mb-2 flex items-center gap-4">
      <button
        type="button"
        class="group/logo relative grid h-16 min-w-16 max-w-md place-items-center overflow-hidden rounded-xl border border-dashed border-ink/25 bg-surface/70 text-faint transition-colors hover:border-ink/45 hover:text-ink"
        :aria-label="$t('settings.uploadLogo')"
        :disabled="uploading"
        @click="fileInput?.click()"
      >
        <img v-if="form.logo" :src="form.logo" alt="" class="h-16 w-auto max-w-full object-contain" />
        <AppIcon v-else name="lucide:upload" :size="18" />
        <span
          v-if="uploading"
          class="absolute inset-0 grid place-items-center bg-card/70 backdrop-blur-sm"
        >
          <span class="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
        </span>
      </button>
      <div class="min-w-0 text-start">
        <p class="m-0 text-sm font-medium">{{ $t("settings.fields.logo") }}</p>
        <p class="m-0 mt-0.5 text-xs text-muted">
          {{ uploading ? $t("settings.uploading") : $t("license.logoHint") }}
        </p>
        <button
          v-if="form.logo && !uploading"
          type="button"
          class="mt-1 text-xs text-muted underline-offset-2 hover:text-danger hover:underline"
          @click="form.logo = ''"
        >
          {{ $t("common.remove") }}
        </button>
      </div>
      <input
        ref="fileInput"
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp,image/x-icon,.png,.jpg,.jpeg,.jfif,.webp,.gif,.avif,.bmp,.ico"
        hidden
        @change="onLogo"
      />
    </div>
    <p v-if="uploadError" class="error-box mt-2 mb-0" role="alert">{{ $t(uploadError) }}</p>

    <div class="flex flex-col gap-3">
      <LoginField v-model="form.name" :label="$t('settings.fields.name')" icon="lucide:house" autofocus />
      <LoginField v-model="form.phone" :label="$t('settings.fields.phone')" icon="lucide:phone" autocomplete="tel" />
      <LoginField v-model="form.cr" :label="$t('settings.fields.cr')" icon="lucide:shield" />
      <LoginField v-model="form.address" :label="$t('settings.fields.address')" icon="lucide:map-pin" />
      <LoginField v-model="form.website_url" :label="$t('settings.fields.website_url')" icon="lucide:globe" type="url" />
    </div>

    <p v-if="error" class="error-box mt-5 mb-0" role="alert">{{ $t(error) }}</p>

    <LicenseSubmit :label="$t('license.activate')" :busy="busy" :disabled="!form.name.trim() || uploading" />
    <button
      type="button"
      class="mt-3 w-full rounded-lg py-2 text-[13px] text-muted transition-colors hover:text-ink"
      @click="emit('back')"
    >
      {{ $t("common.back") }}
    </button>
  </LicenseCard>
</template>
