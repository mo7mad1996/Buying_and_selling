/**
 * start.bat opens the app with ?kiosk=1 (and &paper=58|80|a4). That browser profile is
 * the till, so it turns on automatic receipt printing there and remembers it. Any other
 * browser keeps printing manual, so nobody gets a print dialog after every sale.
 */
export default defineNuxtPlugin(() => {
  const params = new URLSearchParams(window.location.search)
  if (params.get('kiosk') !== '1') return

  localStorage.setItem('te:receipt-auto', '1')
  const paper = params.get('paper')
  if (paper === '58' || paper === '80' || paper === 'a4') localStorage.setItem('te:receipt-width', paper)

  // Clean the address so the flags don't linger in links or history.
  params.delete('kiosk')
  params.delete('paper')
  const query = params.toString()
  window.history.replaceState(window.history.state, '', window.location.pathname + (query ? `?${query}` : '') + window.location.hash)
})
