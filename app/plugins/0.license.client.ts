/**
 * Reads the activation state and the business before anything else (the "0." prefix runs it
 * before auth.client.ts), so the route middleware already knows whether to open the
 * activation form, the expired screen or the dashboard.
 */
export default defineNuxtPlugin(async () => {
  await usePharmacy().load()
})
