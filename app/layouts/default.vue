<script setup lang="ts">
const menuOpen = ref(false)
</script>

<template>
  <div class="flex min-h-screen">
    <AppSidebar v-model:open="menuOpen" />
    <div class="flex min-w-0 flex-1 flex-col">
      <AppTopbar @menu="menuOpen = true" />
      <main class="px-3 pt-5 pb-12 sm:px-6 sm:pt-8 sm:pb-16"><slot /></main>
    </div>
  </div>
</template>
