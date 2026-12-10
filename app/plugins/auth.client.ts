/**
 * Restores the session and loads the data before the first route is resolved,
 * so the auth middleware already knows who is signed in.
 * Coming back to the tab refreshes the data (other tills may have sold in the meantime).
 */
export default defineNuxtPlugin(async () => {
  const { restore, isLoggedIn } = useAuth()
  const { status, isExpired } = usePharmacy()
  // The API is closed until the install is activated and while the subscription is over.
  if (status.value !== 'ready' || isExpired.value) return
  await restore()

  let last = Date.now()
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !isLoggedIn.value || Date.now() - last < 30_000) return
    last = Date.now()
    useDb().sync().catch(() => {})
  })
})
