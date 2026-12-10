export default defineNuxtRouteMiddleware((to) => {
  const { status } = usePharmacy()

  // Activation (secret file present) and renewal pages: open without signing in.
  if (to.path.startsWith('/trueemit/')) {
    if (to.path === '/trueemit/new_client') return status.value === 'setup' ? undefined : navigateTo('/')
    if (to.path === '/trueemit/new_period') return status.value === 'ready' ? undefined : navigateTo('/')
    return navigateTo('/')
  }
  if (status.value === 'setup') return navigateTo('/trueemit/new_client')
  // Not activated, server down: app.vue shows the boot screen whatever the route.
  if (status.value !== 'ready') return

  const { isLoggedIn, can } = useAuth()

  if (to.path === '/login') return isLoggedIn.value ? navigateTo('/') : undefined
  if (!isLoggedIn.value) return navigateTo({ path: '/login', query: to.fullPath !== '/' ? { next: to.fullPath } : {} })
  if (!can(to.meta.permission)) return navigateTo('/')
})
