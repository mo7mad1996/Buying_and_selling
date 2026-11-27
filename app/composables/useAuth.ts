import { ALL_PERMISSIONS, normalizePermissions, type Permission } from './usePermissions'

const SESSION_KEY = 'te:session'

export function useAuth() {
  const { users, roles } = useDb()
  const userId = useState<string | null>('auth:user', () => localStorage.getItem(SESSION_KEY))

  const user = computed(() => {
    const u = users.get(userId.value)
    return u?.active ? u : null
  })
  const role = computed(() => roles.get(user.value?.roleId))
  // A user's own permissions win; users saved before that existed fall back to their role.
  // The built-in admin role always has every permission, including ones added later.
  const permissions = computed<Permission[]>(() =>
    normalizePermissions(user.value?.permissions ?? (role.value?.system ? [...ALL_PERMISSIONS] : role.value?.permissions) ?? []),
  )
  const isLoggedIn = computed(() => !!user.value)

  const can = (p?: Permission) => !p || permissions.value.includes(p)

  /** Local check for now; replace with the login API call (which will also return permissions). */
  function login(username: string, password: string): 'ok' | 'invalid' | 'inactive' {
    const u = users.items.value.find((x) => x.username.toLowerCase() === username.trim().toLowerCase())
    if (!u || u.password !== password) return 'invalid'
    if (!u.active) return 'inactive'
    userId.value = u.id
    localStorage.setItem(SESSION_KEY, u.id)
    return 'ok'
  }

  function logout() {
    userId.value = null
    localStorage.removeItem(SESSION_KEY)
    return navigateTo('/login')
  }

  return { user, role, permissions, isLoggedIn, can, login, logout }
}
