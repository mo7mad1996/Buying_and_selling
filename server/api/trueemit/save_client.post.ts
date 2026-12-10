import { z } from 'zod'
import { Business } from '../../models'

const schema = z.object({
  password: z.string().min(1).max(200),
  expired: z.coerce.number().int().positive(),
  name: zText(200).min(1),
  logo: zText(1000).default(''),
  phone: zText(80).default(''),
  cr: zText(80).default(''),
  address: zText(500).default(''),
  website_url: zText(300).default(''),
  tiktok: zText(300).default(''),
  twitter: zText(300).default(''),
})

/**
 * POST /api/trueemit/save_client - finishes activation: fills the initial organization (created
 * at startup from the secret file) with its details and subscription end. Only possible once.
 */
export default defineEventHandler(async (event) => {
  const { password, ...data } = await readValid(event, schema)
  const { state } = await licenseState(true)
  if (state !== 'setup') throw apiError('license', 'Already activated', { state })
  await requireLicensePassword(password)

  const doc = await Business.findOne().sort({ createdAt: 1 })
  doc!.set({ ...data, activated: true })
  await doc!.save()
  forgetBusiness()
  return { saved: true, business: doc!.toJSON() as BusinessInfo }
})
