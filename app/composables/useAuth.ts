import type { Permission } from '#shared/permissions'
import type { User } from '#shared/models'

interface Me {
  user: User
  permissions: Permission[]
}

/** Session state. The server owns the session (http-only cookie); this mirrors who is signed in. */
export function useAuth() {
  const { users, sync } = useDb()
  const me = useState<Me | null>('auth:me', () => null)

  // The live record from the users list, so drawer balances update after every sale.
  const user = computed(() => (me.value ? (users.get(me.value.user.id) ?? me.value.user) : null))
  const permissions = computed<Permission[]>(() => me.value?.permissions ?? [])
  const isLoggedIn = computed(() => !!me.value)
  const can = (p?: Permission) => !p || permissions.value.includes(p)

  /** Loads all data for the current session; signs out locally if the session is gone. */
  async function restore() {
    try {
      const { user, permissions } = await sync()
      me.value = { user, permissions }
    } catch {
      me.value = null
    }
    return isLoggedIn.value
  }

  async function login(username: string, password: string): Promise<'ok' | 'invalid' | 'inactive' | 'network'> {
    try {
      await api('/auth/login', { method: 'POST', body: { username, password } })
    } catch (err) {
      const code = apiErrorCode(err)
      return code === 'inactive' || code === 'network' ? code : 'invalid'
    }
    return (await restore()) ? 'ok' : 'invalid'
  }

  async function logout() {
    await api('/auth/logout', { method: 'POST' }).catch(() => {})
    me.value = null
    clearCollections()
    return navigateTo('/login')
  }

  /** Own name, username and password. A new password needs the current one. */
  async function updateProfile(data: { name: string; username: string; currentPassword?: string; password?: string }) {
    try {
      const res = await api<Mutation<User>>('/auth/profile', { method: 'PATCH', body: data })
      applyChanges(res.changes)
      return 'ok' as const
    } catch (err) {
      const code = apiErrorCode(err)
      if (code === 'wrong-password' || code === 'username-taken') return code
      useNotify().apiError(err)
      return 'invalid' as const
    }
  }

  return { user, permissions, isLoggedIn, can, restore, login, logout, updateProfile }
}
