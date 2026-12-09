/**
 * The business logo as an embedded data URL, for printouts and PDFs.
 * Printing from a hidden frame (or html2pdf's canvas) can miss a remote image that is
 * still loading or blocked by CORS; an embedded copy is always there at print time.
 * Fetched once per URL; if it cannot be fetched, the plain URL is used instead.
 */
const cache = new Map<string, Promise<string>>()

export function printLogo(url?: string | null): Promise<string> {
  if (!url) return Promise.resolve('')
  if (url.startsWith('data:')) return Promise.resolve(url)
  let job = cache.get(url)
  if (!job) {
    job = fetch(url, { mode: 'cors' })
      .then((r) => (r.ok ? r.blob() : Promise.reject(r.status)))
      .then(
        (blob) =>
          new Promise<string>((resolve, reject) => {
            const reader = new FileReader()
            reader.onload = () => resolve(String(reader.result))
            reader.onerror = reject
            reader.readAsDataURL(blob)
          }),
      )
      .catch(() => {
        cache.delete(url) // try again next time
        return url
      })
    cache.set(url, job)
  }
  return job
}

/** Waits until every image in a print frame has loaded (or failed), so nothing prints blank. */
export function imagesReady(doc: Document | null | undefined) {
  const imgs = Array.from(doc?.images ?? [])
  return Promise.all(imgs.map((img) => (img.complete ? null : img.decode().catch(() => null))))
}
