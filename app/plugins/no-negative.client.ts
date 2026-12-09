/**
 * Every number field behaves like a plain text field that only takes digits and ".":
 * - letters, "e", "+" and the like are blocked; "-" only where the field allows negatives (no min, or min < 0)
 * - Arabic digits (٠-٩) are turned into 0-9 as they are typed
 * - the mouse wheel never changes the value, the phone shows a number pad
 * - pasted or typed negatives in a min >= 0 field are reset to the minimum
 * The look (no spin buttons) is in main.css.
 */
const ARABIC = '٠١٢٣٤٥٦٧٨٩'

export default defineNuxtPlugin(() => {
  const isNumber = (el: EventTarget | null): el is HTMLInputElement => el instanceof HTMLInputElement && el.type === 'number'
  const noNegative = (el: HTMLInputElement) => el.min !== '' && Number(el.min) >= 0

  const sync = (el: HTMLInputElement) => el.dispatchEvent(new Event('input', { bubbles: true })) // keep v-model in sync

  document.addEventListener(
    'keydown',
    (e) => {
      const el = e.target
      if (!isNumber(el) || e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return
      const arabic = ARABIC.indexOf(e.key)
      if (arabic >= 0) {
        // Number inputs have no caret API, so the digit is appended.
        e.preventDefault()
        el.value = el.value + arabic
        sync(el)
        return
      }
      if (/[0-9.]/.test(e.key)) return
      if (e.key === '-' && !noNegative(el)) return
      e.preventDefault()
    },
    true,
  )

  document.addEventListener(
    'input',
    (e) => {
      const el = e.target
      if (!isNumber(el) || !noNegative(el) || el.value === '' || Number(el.value) >= 0) return
      el.value = el.min
      sync(el)
    },
    true,
  )

  document.addEventListener(
    'focusin',
    (e) => {
      if (isNumber(e.target) && !e.target.hasAttribute('inputmode')) e.target.inputMode = 'decimal'
    },
    true,
  )

  // A focused number field changes its value on scroll: keep the page scrolling instead.
  document.addEventListener('wheel', (e) => {
    if (isNumber(e.target) && document.activeElement === e.target) e.target.blur()
  }, { passive: true })
})
