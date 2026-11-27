export default defineNuxtRouteMiddleware((to) => {
  const { isLoggedIn, can } = useAuth()

  if (to.path === '/login') return isLoggedIn.value ? navigateTo('/') : undefined
  if (!isLoggedIn.value) return navigateTo({ path: '/login', query: to.fullPath !== '/' ? { next: to.fullPath } : {} })
  if (!can(to.meta.permission)) return navigateTo('/')
})
