import mongoose from 'mongoose'
import { ALL_PERMISSIONS } from '#shared/permissions'
import { ADMIN_ROLE_ID, CASHIER_ROLE_ID, GENERAL_CATEGORY_ID, WALK_IN_ID } from '#shared/models'
import { Category, Customer, Role, UserModel } from '../models'

/**
 * Connects to MongoDB when the server starts and makes sure the records the app relies on
 * exist: the two roles, the walk-in customer, the general category, and a first admin
 * (only when there are no users at all).
 */
export default defineNitroPlugin(async () => {
  try {
    await connectMongo()
    await seed()
    // No organization: create it from the secret file, or stop and remove the project.
    await bootLicense()
    console.info('[db] connected to MongoDB, database:', mongoose.connection.name)
  } catch (err) {
    console.error('[db] MongoDB is not reachable. Check MONGODB_URI in .env.', err)
  }
})

async function seed() {
  const upsert = (model: any, id: string, doc: Record<string, unknown>) =>
    model.updateOne({ _id: id }, { $setOnInsert: doc }, { upsert: true, timestamps: true })

  await upsert(Role, ADMIN_ROLE_ID, { name: 'Admin', permissions: [...ALL_PERMISSIONS], system: true })
  await upsert(Role, CASHIER_ROLE_ID, { name: 'Cashier', permissions: ['sales_create', 'sales_view', 'customers_view', 'customers_create'] })
  await upsert(Customer, WALK_IN_ID, { name: 'Walk-in', phone: '', type: 'cash', openingBalance: 0, system: true })
  await upsert(Category, GENERAL_CATEGORY_ID, { name: 'General', system: true })

  if (!(await UserModel.estimatedDocumentCount())) {
    const { adminUsername, adminPassword } = useRuntimeConfig()
    await UserModel.create({
      name: 'Administrator',
      username: adminUsername,
      passwordHash: await hashPassword(adminPassword),
      roleId: ADMIN_ROLE_ID,
      active: true,
      treasury: 0,
    })
    console.info(`[db] first admin created: ${adminUsername} (change the password from Settings)`)
  }
}
