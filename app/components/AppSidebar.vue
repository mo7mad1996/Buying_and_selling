<script setup lang="ts">
import gsap from "gsap";
import { NAV } from "~/composables/usePermissions";

const open = defineModel<boolean>("open", { default: false });
const { can, user } = useAuth();
const { pharmacy } = usePharmacy();
const route = useRoute();

// Only show what the signed-in user is allowed to use; drop groups that end up empty.
const groups = computed(() =>
  NAV.map((g) => ({
    ...g,
    items: g.items.filter((i) => can(i.permission)),
  })).filter((g) => g.items.length),
);

// The active item is the longest nav path that matches the current route (so /sales/returns is not /sales).
const activeTo = computed(
  () =>
    NAV.flatMap((g) => g.items.map((i) => i.to))
      .filter(
        (to) =>
          route.path === to || (to !== "/" && route.path.startsWith(to + "/")),
      )
      .sort((a, b) => b.length - a.length)[0],
);

const nav = ref<HTMLElement>();
onMounted(() => {
  if (!nav.value) return;
  gsap.from(nav.value.querySelectorAll("[data-anim]"), {
    opacity: 0,
    x: () => (document.dir === "rtl" ? 12 : -12),
    duration: 0.4,
    stagger: 0.025,
    ease: "power2.out",
    clearProps: "all",
  });
});

watch(
  () => route.path,
  () => (open.value = false),
);
const logoOk = ref(true);
</script>

<template>
  <aside
    class="fixed inset-y-0 start-0 z-40 flex h-screen w-62 shrink-0 flex-col gap-2 border-e border-line bg-surface px-3 py-4 shadow-overlay transition-transform duration-250 lg:sticky lg:top-0 lg:translate-x-0 lg:shadow-none"
    :class="
      open
        ? 'translate-x-0'
        : '-translate-x-[105%] rtl:translate-x-[105%] lg:rtl:translate-x-0'
    "
  >
    <div class="flex items-center gap-2.5 px-2 py-1.5">
      <img
        v-if="pharmacy?.logo && logoOk"
        :src="pharmacy.logo"
        alt=""
        class="h-8.5 w-auto min-w-0 max-w-md rounded-lg object-contain"
        @error="logoOk = false"
      />
      <span
        v-else
        class="grid size-8.5 shrink-0 place-items-center rounded-lg bg-btn font-semibold text-btn-fg"
        >{{ pharmacy?.name?.[0] ?? "T" }}</span
      >
      <div class="flex min-w-0 flex-col leading-tight">
        <strong class="truncate text-[15px] font-semibold">
          {{ pharmacy?.name }}
        </strong>
      </div>
    </div>

    <nav ref="nav" class="mt-2 flex-1 overflow-y-auto">
      <div v-for="g in groups" :key="g.label" class="mb-3.5">
        <div data-anim class="px-2.5 py-1 text-xs text-faint">
          {{ $t(g.label) }}
        </div>
        <NuxtLink
          v-for="item in g.items"
          :key="item.to"
          :to="item.to"
          data-anim
          class="mb-px flex items-center gap-2.5 rounded-md border px-2.5 py-1.5 font-[450] hover:no-underline"
          :class="
            activeTo === item.to
              ? 'border-transparent bg-btn text-btn-fg shadow-pill'
              : 'border-transparent text-ink-2 hover:bg-board hover:text-ink'
          "
        >
          <AppIcon :name="item.icon" />
          <span>{{ $t(item.label) }}</span>
        </NuxtLink>
      </div>
    </nav>

    <div class="flex items-center gap-2.5 border-t border-line px-2 pt-3.5">
      <span
        class="grid size-8.5 shrink-0 place-items-center rounded-full bg-paper font-semibold"
        >{{ user?.name?.[0] }}</span
      >
      <div class="flex min-w-0 flex-col leading-tight text-start">
        <strong class="truncate text-[15px] font-semibold">{{
          user?.name
        }}</strong>
        <small class="mono text-xs! text-muted">{{ user?.username }}</small>
      </div>
    </div>
  </aside>
  <div
    v-if="open"
    class="fixed inset-0 z-39 bg-overlay lg:hidden"
    @click="open = false"
  />
</template>
