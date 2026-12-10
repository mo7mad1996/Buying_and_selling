import { z } from 'zod'
import { Business } from '../../models'

const schema = z.object({
  password: z.string().min(1).max(200),
  expired: z.coerce.number().int().positive(),
})

/**
 * POST /api/trueemit/update_client - sets a new subscription end (the renewal page).
 * The password is checked again here, so the new date can't be sent without it.
 */
export default defineEventHandler(async (event) => {
  const { password, expired } = await readValid(event, schema)
  const { state } = await licenseState(true)
  if (state !== 'active' && state !== 'expired') throw apiError('license', 'Not activated', { state })
  await requireLicensePassword(password)

  const doc = await Business.findOne().sort({ createdAt: 1 })
  doc!.expired = expired
  await doc!.save()
  forgetBusiness()
  return { updated: true, business: doc!.toJSON() as BusinessInfo }
})
