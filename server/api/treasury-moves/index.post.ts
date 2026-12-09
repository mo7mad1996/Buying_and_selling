import { z } from 'zod'
import { TreasuryMove, UserModel } from '../../models'

const schema = z.object({
  type: z.enum(['receive', 'transfer']),
  fromUserId: zId,
  toUserId: zId,
  amount: zMoney.positive(),
  note: zOptText(),
})

/** POST /api/treasury-moves - moves cash between two drawers. Never more than the source drawer holds. */
export default defineEventHandler(async (event) => {
  const auth = await requireAuth(event, 'users_manage', 'treasury_view')
  const body = await readValid(event, schema)
  if (body.fromUserId === body.toUserId) throw apiError('invalid', 'Same drawer')
  // Moves always involve the signed-in user's own drawer.
  if (![body.fromUserId, body.toUserId].includes(auth.user.id)) throw apiError('forbidden')
  if ((await UserModel.countDocuments({ _id: { $in: [body.fromUserId, body.toUserId] } })) !== 2) throw apiError('not-found')

  const from = await adjustTreasury(body.fromUserId, -body.amount, true)
  if (!from) throw apiError('insufficient')
  const to = await adjustTreasury(body.toUserId, body.amount)
  const doc = await TreasuryMove.create({ ...body, byUserId: auth.user.id, date: new Date().toISOString() })
  return { data: doc.toJSON(), changes: { upserted: { 'treasury-moves': [doc.toJSON()], users: [from, to!] } } }
})
