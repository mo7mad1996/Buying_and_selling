<script setup lang="ts">
import type { BootStatus } from '~/composables/usePharmacy'

const props = defineProps<{ status: BootStatus }>()
defineEmits<{ retry: [] }>()

const content = computed(() => {
  switch (props.status) {
    case 'invalid': return { title: 'boot.invalidTitle', body: 'boot.invalidBody', retry: false }
    case 'not-found': return { title: 'boot.notFoundTitle', body: 'boot.notFoundBody', retry: true }
    case 'error': return { title: 'boot.errorTitle', body: 'boot.errorBody', retry: true }
    default: return null
  }
})
</script>

<template>
  <div class="grid min-h-screen place-items-center bg-surface p-6">
    <DashLoader v-if="!content" :label="$t('boot.loading')" />
    <div v-else v-reveal class="card flex max-w-[440px] flex-col items-center gap-3 text-center">
      <span class="grid size-11 place-items-center rounded-full bg-paper text-warning"><AppIcon name="alert" :size="22" /></span>
      <h1 class="display text-[28px]">{{ $t(content.title) }}</h1>
      <p class="mb-2 text-muted">{{ $t(content.body) }}</p>
      <button v-if="content.retry" class="btn" @click="$emit('retry')"><AppIcon name="refresh" :size="16" />{{ $t('common.retry') }}</button>
    </div>
  </div>
</template>
