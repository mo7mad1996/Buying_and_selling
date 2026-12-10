/**
 * The API only works while the subscription is active. Activation and renewal live under
 * /api/trueemit/ and stay open, so a locked install can still be activated or extended.
 * Runs after db.ts (alphabetical order), so the database is already connected here.
 */
export default defineEventHandler(async (event) => {
  if (!event.path.startsWith('/api/') || event.path.startsWith('/api/trueemit/')) return
  const { state } = await licenseState()
  if (state !== 'active') throw apiError('license', `Subscription ${state}`, { state })
})
