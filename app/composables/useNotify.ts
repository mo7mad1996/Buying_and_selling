export interface Notice {
  id: number
  text: string
  kind: 'error' | 'success'
}

/** Small global toasts (shown by AppToaster). Errors from the API land here when a page doesn't handle them itself. */
export function useNotify() {
  const notices = useState<Notice[]>('notices', () => [])
  let seq = Date.now()

  function dismiss(id: number) {
    notices.value = notices.value.filter((n) => n.id !== id)
  }
  function push(text: string, kind: Notice['kind'] = 'error', ms = 4500) {
    const id = ++seq
    notices.value = [...notices.value.slice(-2), { id, text, kind }]
    setTimeout(() => dismiss(id), ms)
  }
  /** Shows the translated message for an API error. */
  function apiError(err: unknown) {
    const { t, te } = useNuxtApp().$i18n
    const key = `errors.${apiErrorCode(err)}`
    push(te(key) ? t(key) : t('errors.invalid'))
  }

  return { notices, push, dismiss, apiError }
}
