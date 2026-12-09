<script setup lang="ts">
/**
 * App icon. Takes a full Iconify name
 * from https://icones.js.org, e.g. "openmoji:flag-egypt" or "lucide:star".
 * Sets used here are installed locally (@iconify-json/*), so icons work offline.
 */
const props = withDefaults(defineProps<{ name: string; size?: number }>(), { size: 18 })

</script>

<template>
  <Icon :name="props.name" :size="props.size" class="shrink-0" aria-hidden="true" />
</template>
