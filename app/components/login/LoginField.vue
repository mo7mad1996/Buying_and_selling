<script setup lang="ts">
/** Underline input with a floating label and leading icon (elfa7s login style). */
const props = defineProps<{ label: string; icon: string; type?: string; autocomplete?: string; autofocus?: boolean }>()
const model = defineModel<string>({ default: '' })
const reveal = ref(false)
const id = useId()
const inputType = computed(() => (props.type === 'password' && reveal.value ? 'text' : props.type || 'text'))
</script>

<template>
  <div class="group relative pt-5">
    <!-- Input and the reveal button share one flex row, so the button keeps its place in the layout. -->
    <div class="flex items-center gap-1 border-b border-ink/25 transition-colors group-focus-within:border-ink/40">
      <input
        :id="id"
        v-model="model"
        :type="inputType"
        :autocomplete="autocomplete"
        :autofocus="autofocus"
        placeholder=" "
        required
        dir="auto"
        class="block min-w-0 flex-1 border-0 bg-transparent pt-1.5 pb-2.5 text-[15px] text-ink outline-none placeholder:text-transparent"
      />
      <button
        v-if="type === 'password'"
        type="button"
        class="grid size-7 shrink-0 place-items-center rounded-md text-muted transition-colors hover:text-ink"
        :aria-label="$t('users.showPassword')"
        :aria-pressed="reveal"
        @click="reveal = !reveal"
      >
        <AppIcon :name="reveal ? 'lucide:lock' : 'lucide:eye'" :size="15" />
      </button>
    </div>
    <label
      :for="id"
      class="pointer-events-none absolute start-0 top-6.5 flex items-center gap-2 text-[15px] text-muted transition-all duration-300 ease-out group-focus-within:top-0 group-focus-within:text-xs group-focus-within:text-ink group-has-[input:not(:placeholder-shown)]:top-0 group-has-[input:not(:placeholder-shown)]:text-xs"
    >
      <AppIcon :name="icon" :size="15" />
      {{ label }}
    </label>
    <!-- Accent underline grows from the reading start when focused. -->
    <span
      class="pointer-events-none absolute inset-x-0 bottom-0 h-px scale-x-0 bg-accent transition-transform duration-500 ease-out group-focus-within:scale-x-100 ltr:origin-left rtl:origin-right"
      aria-hidden="true"
    />
  </div>
</template>
