/**
 * Restores the session and loads the data before the first route is resolved,
 * so the auth middleware already knows who is signed in.
 * Coming back to the tab refreshes the data (other tills may have sold in the meantime).
 */
export default defineNuxtPlugin(async () => {
  const { restore, isLoggedIn } = useAuth()
  await restore()

  let last = Date.now()
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !isLoggedIn.value || Date.now() - last < 30_000) return
    last = Date.now()
    useDb().sync().catch(() => {})
  })
})
