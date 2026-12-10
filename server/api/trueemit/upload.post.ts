import { randomUUID } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

/** Accepted images and the extension each one is saved with. SVG is left out: it can carry scripts. */
const TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/pjpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'image/bmp': 'bmp',
  'image/x-icon': 'ico',
  'image/vnd.microsoft.icon': 'ico',
}
const MAX_BYTES = 5 * 1024 * 1024

/**
 * POST /api/trueemit/upload - multipart, field `file`. Saves an image (the business logo) in the
 * project's uploads/logos folder and answers `{ url }`, served by server/routes/uploads.
 * Allowed during activation (no user exists yet to sign in) and, afterwards, to users who
 * can edit the business details.
 */
export default defineEventHandler(async (event) => {
  const { state } = await licenseState()
  if (state === 'active') await requireAuth(event, 'pharmacy_edit')
  else if (state !== 'setup') throw apiError('license', `Subscription ${state}`, { state })

  const parts = (await readMultipartFormData(event)) ?? []
  const file = parts.find((p) => p.name === 'file' && p.filename)
  if (!file) throw apiError('invalid', 'No file')
  const ext = TYPES[String(file.type || '').toLowerCase()]
  if (!ext) throw apiError('invalid', 'Not a supported image')
  if (file.data.length > MAX_BYTES) throw apiError('too-large')

  const dir = join(uploadsDir(), 'logos')
  await mkdir(dir, { recursive: true })
  const name = `${randomUUID()}.${ext}`
  await writeFile(join(dir, name), file.data)
  return { url: `/uploads/logos/${name}` }
})
