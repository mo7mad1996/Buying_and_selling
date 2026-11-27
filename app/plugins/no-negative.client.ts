/**
 * Number fields whose min is zero or more never accept a negative value:
 * the minus key is blocked, and pasted or typed negatives are reset to the minimum.
 */
export default defineNuxtPlugin(() => {
  const guarded = (el: EventTarget | null): el is HTMLInputElement =>
    el instanceof HTMLInputElement && el.type === 'number' && el.min !== '' && Number(el.min) >= 0

  document.addEventListener(
    'keydown',
    (e) => {
      if (guarded(e.target) && (e.key === '-' || e.key === 'Subtract')) e.preventDefault()
    },
    true,
  )

  document.addEventListener(
    'input',
    (e) => {
      const el = e.target
      if (!guarded(el) || el.value === '' || Number(el.value) >= 0) return
      el.value = el.min
      el.dispatchEvent(new Event('input', { bubbles: true })) // keep v-model in sync
    },
    true,
  )
})
