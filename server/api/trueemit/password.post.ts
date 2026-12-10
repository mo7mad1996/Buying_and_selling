import { z } from 'zod'

const schema = z.object({ password: z.string().min(1).max(200) })

/**
 * POST /api/trueemit/password - checks the activation password (first step of both forms).
 * While activation is pending it is compared with the secret file, later with the stored hash.
 * A wrong answer is `wrong-password` with `remaining` attempts before the install wipes itself.
 */
export default defineEventHandler(async (event) => {
  const { password } = await readValid(event, schema)
  await requireLicensePassword(password)
  return { ok: true }
})
