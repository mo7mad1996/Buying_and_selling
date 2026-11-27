/**
 * Permission keys. Today they come from the local role; later the login
 * response will carry them and `useAuth().permissions` is the only place to change.
 */
export const ALL_PERMISSIONS = [
  'pharmacy_edit',
  'users_manage',
  'products_manage',
  'suppliers_manage',
  'purchases_manage',
  'sales_create',
  'sales_view',
  'treasury_view',
  'returns_manage',
  'quotes_manage',
  'customers_view',
  'customers_create',
  'customers_edit',
  'customers_pay',
] as const

export type Permission = (typeof ALL_PERMISSIONS)[number]

/**
 * Older saved users and roles may still carry keys that were later split up.
 * Expand them so nobody silently loses access after an update.
 */
const LEGACY: Record<string, Permission[]> = {
  customers_manage: ['customers_view', 'customers_create', 'customers_edit', 'customers_pay'],
}
export function normalizePermissions(list: readonly string[]): Permission[] {
  const out = new Set<Permission>()
  for (const p of list) {
    if (p in LEGACY) LEGACY[p]!.forEach((x) => out.add(x))
    else if ((ALL_PERMISSIONS as readonly string[]).includes(p)) out.add(p as Permission)
  }
  return ALL_PERMISSIONS.filter((p) => out.has(p))
}

export interface PermissionGroup {
  key: string
  label: string
  icon: string
  children: Permission[]
}

/** Permissions grouped the same way as the sidebar, shown as a tree in the roles editor. */
export const PERMISSION_TREE: PermissionGroup[] = [
  { key: 'sales', label: 'nav.groups.sales', icon: 'cart', children: ['sales_create', 'sales_view', 'treasury_view', 'returns_manage', 'quotes_manage'] },
  { key: 'customers', label: 'nav.groups.customers', icon: 'people', children: ['customers_view', 'customers_create', 'customers_edit', 'customers_pay'] },
  { key: 'inventory', label: 'nav.groups.inventory', icon: 'box', children: ['products_manage', 'suppliers_manage', 'purchases_manage'] },
  { key: 'admin', label: 'nav.groups.admin', icon: 'shield', children: ['users_manage', 'pharmacy_edit'] },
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
  { label: 'nav.groups.main', items: [{ to: '/', label: 'nav.dashboard', icon: 'home' }] },
  {
    label: 'nav.groups.sales',
    items: [
      { to: '/sales/new', label: 'nav.salesNew', icon: 'cart', permission: 'sales_create' },
      { to: '/sales', label: 'nav.sales', icon: 'receipt', permission: 'sales_view' },
      { to: '/sales/returns', label: 'nav.returns', icon: 'undo', permission: 'returns_manage' },
      { to: '/quotes', label: 'nav.quotes', icon: 'quote', permission: 'quotes_manage' },
    ],
  },
  {
    label: 'nav.groups.customers',
    items: [{ to: '/customers', label: 'nav.customers', icon: 'people', permission: 'customers_view' }],
  },
  {
    label: 'nav.groups.inventory',
    items: [
      { to: '/products', label: 'nav.products', icon: 'box', permission: 'products_manage' },
      { to: '/suppliers', label: 'nav.suppliers', icon: 'truck', permission: 'suppliers_manage' },
      { to: '/purchases', label: 'nav.purchases', icon: 'invoice', permission: 'purchases_manage' },
    ],
  },
  {
    label: 'nav.groups.admin',
    items: [
      { to: '/users', label: 'nav.users', icon: 'user', permission: 'users_manage' },
      { to: '/settings', label: 'nav.settings', icon: 'gear' },
    ],
  },
]
