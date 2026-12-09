<script setup lang="ts">
/** Camera button for search fields: opens the scanner and hands back the code it reads. */
const emit = defineEmits<{ scan: [code: string] }>()
const open = ref(false)
</script>

<template>
  <button type="button" class="icon-btn shrink-0" :title="$t('scan.button')" :aria-label="$t('scan.button')" @click="open = true">
    <AppIcon name="iconoven:scan-gun" :size="18" />
  </button>
  <CameraScanner v-model="open" @detected="(code) => emit('scan', code)" />
</template>
