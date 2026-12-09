/** GET /api/auth/me - the signed-in user and permissions, or `{ user: null }`. */
export default defineEventHandler(async (event) => {
  const auth = await getAuth(event)
  return auth ? { user: auth.user, permissions: auth.permissions } : { user: null, permissions: [] }
})
