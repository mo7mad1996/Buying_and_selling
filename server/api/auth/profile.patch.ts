import { z } from 'zod'
import { UserModel } from '../../models'

const schema = z.object({
  name: z.string().trim().min(1).max(120),
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{1,40}$/),
  currentPassword: z.string().optional(),
  password: z.string().min(6).max(200).optional(),
})

/** PATCH /api/auth/profile - any user edits their own name, username and password. */
export default defineEventHandler(async (event) => {
  const auth = await requireAuth(event)
  const body = await readValid(event, schema)
  const user = (await UserModel.findById(auth.user.id))!

  user.set({ name: body.name, username: body.username })
  if (body.password) {
    if (!body.currentPassword || !(await verifyPassword(body.currentPassword, user.passwordHash))) throw apiError('wrong-password')
    user.passwordHash = await hashPassword(body.password)
  }
  try {
    await user.save()
  } catch (err) {
    fromMongoError(err)
  }
  return { data: user.toJSON(), changes: { upserted: { users: [user.toJSON()] } } }
})
