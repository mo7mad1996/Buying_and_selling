export type Theme = 'light' | 'dark'
const KEY = 'te:theme'

export function initialTheme(): Theme {
  const saved = localStorage.getItem(KEY)
  if (saved === 'light' || saved === 'dark') return saved
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function useTheme() {
  const theme = useState<Theme>('theme', initialTheme)

  function set(t: Theme) {
    theme.value = t
    localStorage.setItem(KEY, t)
    document.documentElement.dataset.theme = t
  }

  return { theme, set, toggle: () => set(theme.value === 'dark' ? 'light' : 'dark') }
}
