/**
 * Number fields (AppNumber, built on ui-sdk's NumberInput) take only digits and ".":
 * - letters, "e", "+" and the like are blocked; "-" only where the field allows negatives (no min, or min < 0)
 * - Arabic digits (٠-٩) are turned into 0-9 at the caret as they are typed
 * - phones show a decimal number pad
 * ui-sdk clamps to min/max and snaps to the step when the value is committed.
 */
const ARABIC = '٠١٢٣٤٥٦٧٨٩'

export default defineNuxtPlugin(() => {
  const isNumber = (el: EventTarget | null): el is HTMLInputElement =>
    el instanceof HTMLInputElement && el.dataset.slot === 'number-input-control'
  const allowsNegative = (el: HTMLInputElement) => {
    const min = el.getAttribute('aria-valuemin')
    return min === null || Number(min) < 0
  }

  document.addEventListener(
    'keydown',
    (e) => {
      const el = e.target
      if (!isNumber(el) || e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return
      const arabic = ARABIC.indexOf(e.key)
      if (arabic >= 0) {
        e.preventDefault()
        el.setRangeText(String(arabic), el.selectionStart ?? el.value.length, el.selectionEnd ?? el.value.length, 'end')
        el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: String(arabic) }))
        return
      }
      if (/[0-9.]/.test(e.key)) return
      if (e.key === '-' && allowsNegative(el)) return
      e.preventDefault()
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
})
