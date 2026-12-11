/** Permission keys, shared by the dashboard (to show/hide) and the server (to enforce). */
export const ALL_PERMISSIONS = [
  'pharmacy_edit',
  'app_update',
  'users_manage',
  'products_manage',
  'products_movement',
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

/** A user's own list wins; users saved before that existed fall back to their role. The system role has everything. */
export function effectivePermissions(
  user: { permissions?: readonly string[] } | null | undefined,
  role: { permissions?: readonly string[]; system?: boolean } | null | undefined,
): Permission[] {
  if (!user) return []
  return normalizePermissions(user.permissions ?? (role?.system ? [...ALL_PERMISSIONS] : role?.permissions) ?? [])
}
