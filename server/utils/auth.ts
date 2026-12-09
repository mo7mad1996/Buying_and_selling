import bcrypt from 'bcryptjs'
import type { H3Event } from 'h3'
import { effectivePermissions, type Permission } from '#shared/permissions'
import type { User } from '#shared/models'
import { Role, UserModel } from '../models'

interface SessionData {
  userId?: string
}

/** Signed, encrypted, http-only cookie session. */
export function getAppSession(event: H3Event) {
  const { sessionSecret } = useRuntimeConfig()
  return useSession<SessionData>(event, {
    name: 'te_session',
    password: sessionSecret,
    maxAge: 60 * 60 * 24 * 30,
    cookie: { httpOnly: true, sameSite: 'lax', secure: false, path: '/' },
  })
}

export const hashPassword = (plain: string) => bcrypt.hash(plain, 10)
export const verifyPassword = (plain: string, hash: string) => bcrypt.compare(plain, hash)

export interface AuthContext {
  user: User
  permissions: Permission[]
  can: (p: Permission) => boolean
}

/** The signed-in, active user with their permissions, or null. Cached per request. */
export async function getAuth(event: H3Event): Promise<AuthContext | null> {
  if (event.context.auth !== undefined) return event.context.auth
  const session = await getAppSession(event)
  const doc = session.data.userId ? await UserModel.findById(session.data.userId) : null
  let auth: AuthContext | null = null
  if (doc?.active) {
    const role = doc.roleId ? await Role.findById(doc.roleId).lean() : null
    const permissions = effectivePermissions(doc, role)
    auth = { user: doc.toJSON() as User, permissions, can: (p) => permissions.includes(p) }
  }
  event.context.auth = auth
  return auth
}

/**
 * Requires a signed-in user. With permissions given, the user needs at least one of them.
 * `requireAuth(event)` = any user; `requireAuth(event, 'sales_create')` = only cashiers etc.
 */
export async function requireAuth(event: H3Event, ...anyOf: Permission[]): Promise<AuthContext> {
  const auth = await getAuth(event)
  if (!auth) throw apiError('unauthorized')
  if (anyOf.length && !anyOf.some(auth.can)) throw apiError('forbidden')
  return auth
}

declare module 'h3' {
  interface H3EventContext {
    auth?: AuthContext | null
  }
}
