/** API requests wait for the database (and get a clear 503 if it's down) instead of hanging. */
export default defineEventHandler(async (event) => {
  if (!event.path.startsWith('/api/')) return
  try {
    await connectMongo()
  } catch {
    throw createError({ statusCode: 503, statusMessage: 'Database unavailable', data: { code: 'db-down' } })
  }
})
