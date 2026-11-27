export default defineNuxtPlugin(() => {
  document.documentElement.dataset.theme = useTheme().theme.value
})
