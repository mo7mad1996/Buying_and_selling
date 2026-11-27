import type { Permission } from '~/composables/usePermissions'

declare module '#app' {
  interface PageMeta {
    permission?: Permission
  }
}

export {}
