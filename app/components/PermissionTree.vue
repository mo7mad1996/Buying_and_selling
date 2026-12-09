<script setup lang="ts">
import gsap from 'gsap'
import { ALL_PERMISSIONS, PERMISSION_TREE, type Permission } from '~/composables/usePermissions'

/**
 * Permissions as a tree: All → group → permission.
 * Editable mode has tri-state checkboxes; readonly mode only lists what is granted.
 */
const props = defineProps<{ readonly?: boolean; collapsedByDefault?: boolean }>()
const model = defineModel<Permission[]>({ default: () => [] })

const has = (p: Permission) => model.value.includes(p)
const countIn = (list: readonly Permission[]) => list.filter(has).length
const stateOf = (list: readonly Permission[]) => {
  const n = countIn(list)
  return n === 0 ? 'none' : n === list.length ? 'all' : 'some'
}

function setMany(list: readonly Permission[], on: boolean) {
  const rest = model.value.filter((p) => !list.includes(p))
  // Keep the canonical order so saved roles stay tidy.
  model.value = on ? ALL_PERMISSIONS.filter((p) => rest.includes(p) || list.includes(p)) : rest
}
const toggle = (p: Permission) => setMany([p], !has(p))

const groups = computed(() =>
  props.readonly ? PERMISSION_TREE.filter((g) => countIn(g.children)) : PERMISSION_TREE,
)

/* collapse / expand */
const collapsed = ref<Record<string, boolean>>(
  Object.fromEntries(PERMISSION_TREE.map((g) => [g.key, !!props.collapsedByDefault])),
)
const allCollapsed = computed(() => groups.value.every((g) => collapsed.value[g.key]))
const setAll = (v: boolean) => groups.value.forEach((g) => (collapsed.value[g.key] = v))
const onEnter = (el: Element, done: () => void) =>
  gsap.fromTo(el, { height: 0, opacity: 0 }, { height: 'auto', opacity: 1, duration: 0.25, ease: 'power2.out', onComplete: done })
const onLeave = (el: Element, done: () => void) =>
  gsap.to(el, { height: 0, opacity: 0, duration: 0.2, ease: 'power2.in', onComplete: done })

// Connector: vertical rail on the branch, short horizontal tick into each node.
const branch = 'ms-[13px] border-s border-line ps-4'
const tick = 'relative before:absolute before:-start-4 before:top-1/2 before:w-3 before:border-t before:border-line'
</script>

<template>
  <div class="text-sm" role="tree">
    <!-- Root -->
    <div v-if="groups.length" class="flex items-center gap-1">
    <label v-if="!readonly" class="check flex-1 rounded-md px-1.5 py-1.5 font-semibold hover:bg-surface" role="treeitem">
      <input
        type="checkbox"
        :checked="stateOf(ALL_PERMISSIONS) === 'all'"
        :indeterminate.prop="stateOf(ALL_PERMISSIONS) === 'some'"
        @change="setMany(ALL_PERMISSIONS, stateOf(ALL_PERMISSIONS) !== 'all')"
      />
      <span>{{ $t('roles.allPermissions') }}</span>
      <span class="ms-auto text-xs font-normal text-muted tabular-nums">{{ countIn(ALL_PERMISSIONS) }}/{{ ALL_PERMISSIONS.length }}</span>
    </label>
    <span v-else class="flex-1 text-xs text-muted tabular-nums">{{ $t('roles.grantedCount', { n: countIn(ALL_PERMISSIONS), total: ALL_PERMISSIONS.length }) }}</span>
    <button type="button" class="tool py-1! text-xs" @click="setAll(!allCollapsed)">
      <AppIcon name="lucide:chevron-right" :size="13" class="transition-transform" :class="allCollapsed ? 'rtl:-scale-x-100' : 'rotate-90 rtl:-rotate-90'" />
      {{ allCollapsed ? $t('roles.expandAll') : $t('roles.collapseAll') }}
    </button>
    </div>

    <ul :class="readonly ? '' : branch" class="m-0 list-none p-0" role="group">
      <li v-for="g in groups" :key="g.key" :class="readonly ? '' : tick" role="treeitem" :aria-expanded="!collapsed[g.key]">
        <!-- Group -->
        <div class="flex items-center gap-1 rounded-md py-1 pe-1.5 hover:bg-surface" :class="readonly ? 'ps-0' : 'ps-0.5'">
          <button
            type="button"
            class="grid size-6 place-items-center rounded text-muted hover:text-ink"
            :aria-label="$t(g.label)"
            @click="collapsed[g.key] = !collapsed[g.key]"
          >
            <AppIcon name="lucide:chevron-right" :size="14" class="transition-transform duration-200 rtl:-scale-x-100" :class="{ 'rotate-90 rtl:-rotate-90': !collapsed[g.key] }" />
          </button>
          <label class="check flex-1 gap-2 font-medium" :class="{ 'cursor-default!': readonly }">
            <input
              v-if="!readonly"
              type="checkbox"
              :checked="stateOf(g.children) === 'all'"
              :indeterminate.prop="stateOf(g.children) === 'some'"
              @change="setMany(g.children, stateOf(g.children) !== 'all')"
            />
            <AppIcon :name="g.icon" :size="15" class="text-muted" />
            <span>{{ $t(g.label) }}</span>
          </label>
          <span
            class="badge tabular-nums"
            :class="stateOf(g.children) === 'all' ? 'green' : stateOf(g.children) === 'some' ? 'blue' : ''"
          >{{ countIn(g.children) }}/{{ g.children.length }}</span>
        </div>

        <!-- Permissions -->
        <Transition :css="false" @enter="onEnter" @leave="onLeave">
          <ul v-show="!collapsed[g.key]" :class="branch" class="m-0 list-none overflow-hidden p-0" role="group">
            <template v-for="p in g.children" :key="p">
              <li v-if="!readonly || has(p)" :class="tick" role="treeitem">
                <label
                  class="check w-full rounded-md px-1.5 py-1.5"
                  :class="readonly ? 'cursor-default! text-ink-2' : has(p) ? 'text-ink hover:bg-surface' : 'text-ink-2 hover:bg-surface'"
                >
                  <input v-if="!readonly" type="checkbox" :checked="has(p)" @change="toggle(p)" />
                  <span v-else class="size-1.5 rounded-full bg-accent" />
                  <span>{{ $t(`perms.${p}`) }}</span>
                </label>
              </li>
            </template>
          </ul>
        </Transition>
      </li>
    </ul>

    <p v-if="readonly && !groups.length" class="m-0 text-muted">{{ $t('roles.none') }}</p>
  </div>
</template>
