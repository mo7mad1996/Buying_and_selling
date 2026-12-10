import { z } from 'zod'
import { Business } from '../../models'

const schema = z.object({
  name: zText(200).min(1).optional(),
  logo: zText(1000).optional(),
  phone: zText(80).optional(),
  cr: zText(80).optional(),
  address: zText(500).optional(),
  website_url: zText(300).optional(),
  tiktok: zText(300).optional(),
  twitter: zText(300).optional(),
})

/**
 * PATCH /api/trueemit/shop - edit the business details from Settings (permission: pharmacy_edit).
 * The subscription end and the password are not editable here.
 */
export default defineEventHandler(async (event) => {
  const { state } = await licenseState()
  if (state !== 'active') throw apiError('license', `Subscription ${state}`, { state })
  await requireAuth(event, 'pharmacy_edit')
  const body = await readValid(event, schema)

  const doc = await Business.findOne().sort({ createdAt: 1 })
  if (!doc) throw apiError('not-found')
  for (const key of BUSINESS_EDITABLE) if (body[key] !== undefined) doc.set(key, body[key])
  await doc.save()
  forgetBusiness()
  return { item: doc.toJSON() as BusinessInfo }
})
