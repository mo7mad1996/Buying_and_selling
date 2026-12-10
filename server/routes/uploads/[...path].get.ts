import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'

const MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
  '.ico': 'image/x-icon',
}

/** GET /uploads/** - files saved by /api/trueemit/upload, from the project's uploads folder. */
export default defineEventHandler(async (event) => {
  const base = uploadsDir()
  const file = resolve(base, decodeURIComponent(getRouterParam(event, 'path') || ''))
  const type = MIME[extname(file).toLowerCase()]
  // Stay inside uploads/ and only serve the image types the upload accepts.
  if (!file.startsWith(base + sep) || !type) throw createError({ statusCode: 404 })
  const info = await stat(file).catch(() => null)
  if (!info?.isFile()) throw createError({ statusCode: 404 })

  setResponseHeaders(event, {
    'content-type': type,
    'content-length': info.size,
    'cache-control': 'public, max-age=31536000, immutable', // names are random and never reused
    'x-content-type-options': 'nosniff',
  })
  return sendStream(event, createReadStream(file))
})
