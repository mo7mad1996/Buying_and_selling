import { z } from 'zod'
import { UserModel } from '../../models'

const schema = z.object({ username: z.string().trim().toLowerCase().min(1), password: z.string().min(1) })

/** POST /api/auth/login - checks the password and starts a cookie session. */
export default defineEventHandler(async (event) => {
  const { username, password } = await readValid(event, schema)
  const user = await UserModel.findOne({ username })
  // Same answer for an unknown user and a wrong password.
  if (!user || !(await verifyPassword(password, user.passwordHash))) throw apiError('unauthorized', 'Invalid credentials')
  if (!user.active) throw apiError('inactive')

  const session = await getAppSession(event)
  await session.update({ userId: user.id })
  event.context.auth = undefined
  const auth = await requireAuth(event)
  return { user: auth.user, permissions: auth.permissions }
})
