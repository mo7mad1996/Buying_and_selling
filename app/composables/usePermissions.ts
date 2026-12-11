import type { Permission } from '#shared/permissions'

// Keys and rules are shared with the API (server/), which enforces them.
export { ALL_PERMISSIONS, normalizePermissions, effectivePermissions, type Permission } from '#shared/permissions'

export interface PermissionGroup {
  key: string
  label: string
  icon: string
  children: Permission[]
}

/** Permissions grouped the same way as the sidebar, shown as a tree in the roles editor. */
export const PERMISSION_TREE: PermissionGroup[] = [
  { key: 'sales', label: 'nav.groups.sales', icon: 'lucide:shopping-cart', children: ['sales_create', 'sales_view', 'treasury_view', 'returns_manage', 'quotes_manage'] },
  { key: 'customers', label: 'nav.groups.customers', icon: 'lucide:users', children: ['customers_view', 'customers_create', 'customers_edit', 'customers_pay'] },
  { key: 'inventory', label: 'nav.groups.inventory', icon: 'lucide:package', children: ['products_manage', 'products_movement', 'suppliers_manage', 'purchases_manage'] },
  { key: 'admin', label: 'nav.groups.admin', icon: 'lucide:shield', children: ['users_manage', 'pharmacy_edit', 'app_update'] },
]

export interface NavItem {
  to: string
  label: string
  icon: string
  permission?: Permission
}

export interface NavGroup {
  label: string
  items: NavItem[]
}

export const NAV: NavGroup[] = [
  { label: 'nav.groups.main', items: [{ to: '/', label: 'nav.dashboard', icon: 'lucide:house' }] },
  {
    label: 'nav.groups.sales',
    items: [
      { to: '/sales/new', label: 'nav.salesNew', icon: 'lucide:shopping-cart', permission: 'sales_create' },
      { to: '/sales', label: 'nav.sales', icon: 'lucide:receipt', permission: 'sales_view' },
      { to: '/sales/returns', label: 'nav.returns', icon: 'lucide:undo-2', permission: 'returns_manage' },
      { to: '/quotes', label: 'nav.quotes', icon: 'lucide:file-check-2', permission: 'quotes_manage' },
    ],
  },
  {
    label: 'nav.groups.customers',
    items: [{ to: '/customers', label: 'nav.customers', icon: 'lucide:users', permission: 'customers_view' }],
  },
  {
    label: 'nav.groups.inventory',
    items: [
      { to: '/products', label: 'nav.products', icon: 'lucide:package', permission: 'products_manage' },
      { to: '/products/movement', label: 'nav.movement', icon: 'lucide:arrow-left-right', permission: 'products_movement' },
      { to: '/products/categories', label: 'nav.categories', icon: 'lucide:tag', permission: 'products_manage' },
      { to: '/suppliers', label: 'nav.suppliers', icon: 'lucide:truck', permission: 'suppliers_manage' },
      { to: '/purchases', label: 'nav.purchases', icon: 'lucide:file-text', permission: 'purchases_manage' },
    ],
  },
  {
    label: 'nav.groups.admin',
    items: [
      { to: '/users', label: 'nav.users', icon: 'lucide:user', permission: 'users_manage' },
      { to: '/settings', label: 'nav.settings', icon: 'lucide:settings' },
    ],
  },
]
