/** The app starts in Arabic. A language the user picks is remembered on this device. */
const KEY = 'te:lang'

export default defineNuxtPlugin(async (nuxtApp) => {
  const i18n = nuxtApp.$i18n
  const saved = localStorage.getItem(KEY)
  if ((saved === 'ar' || saved === 'en') && saved !== i18n.locale.value) await i18n.setLocale(saved)
  nuxtApp.hook('i18n:localeSwitched', ({ newLocale }) => localStorage.setItem(KEY, newLocale))
})
