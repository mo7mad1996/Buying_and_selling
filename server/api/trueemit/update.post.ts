import { spawn, execFile } from 'node:child_process'
import { cpSync, createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { promisify } from 'node:util'

const REPO = 'https://github.com/mo7mad1996/Buying_and_selling'

// Settings and data of this install that the new version must not replace.
const KEEP = ['.env', 'secret', 'uploads', '.cert', '.output', 'node_modules']

/**
 * POST /api/trueemit/update - installs the latest version of the branch named in .env (BRANCH).
 * Downloads the branch zip from GitHub, swaps the code in place (keeping .env, secret, uploads
 * and the certificate), then runs install.bat in its own window, which builds and restarts the
 * dashboard, and stops this server.
 */
export default defineEventHandler(async (event) => {
  await requireAuth(event, 'app_update')

  const root = process.cwd()
  const branch = readBranch(root)
  if (import.meta.dev) return { ok: true, dev: true, branch }

  // The desktop app is updated by installing its new version, not in place.
  if (process.env.TRUEEMIT_DESKTOP === '1') throw apiError('forbidden', 'Desktop app', { reason: 'desktop' })
  // A source checkout (git repository) is never overwritten: that is a developer's copy.
  if (existsSync(join(root, '.git'))) throw apiError('forbidden', 'Not a deployed copy', { reason: 'source' })

  const zipPath = join(root, 'update.zip')
  const tmp = join(root, '.update')
  try {
    await download(`${REPO}/archive/refs/heads/${encodeURIComponent(branch)}.zip`, zipPath)

    rmSync(tmp, { recursive: true, force: true })
    mkdirSync(tmp, { recursive: true })
    // Windows 10+ ships bsdtar, which reads zip files and refuses paths outside the target.
    await promisify(execFile)('tar', ['-xf', zipPath, '-C', tmp])
    const [folder] = readdirSync(tmp)
    const source = folder && join(tmp, folder)
    if (!source || !existsSync(join(source, 'install.bat'))) throw new Error('The downloaded version has no install.bat')

    for (const name of readdirSync(root)) {
      if (KEEP.includes(name) || name === '.update') continue
      rmSync(join(root, name), { recursive: true, force: true, maxRetries: 3 })
    }
    cpSync(source, root, { recursive: true, force: true })
  } catch (err) {
    rmSync(tmp, { recursive: true, force: true })
    rmSync(zipPath, { force: true })
    throw createError({ statusCode: 500, statusMessage: 'Update failed', data: { code: 'update-failed', reason: (err as Error).message } })
  }
  rmSync(tmp, { recursive: true, force: true })
  rmSync(zipPath, { force: true })

  // Detached: install.bat ends by starting the new server, so it must outlive this process.
  const child = spawn(`start "TRUEEMIT Update" /D "${root}" install.bat`, { cwd: root, shell: true, detached: true, stdio: 'ignore' })
  child.unref()
  setTimeout(() => process.exit(0), 1500)
  return { ok: true, branch }
})

/** BRANCH from .env, read at run time: the built server does not load .env by itself. */
function readBranch(root: string) {
  let branch = process.env.BRANCH
  try {
    const m = readFileSync(resolve(root, '.env'), 'utf8').match(/^\s*BRANCH\s*=\s*["']?([^"'\r\n#]+)/m)
    if (m) branch = m[1]!.trim()
  } catch {}
  return branch?.trim() || 'main'
}

async function download(url: string, file: string) {
  const res = await fetch(url, { redirect: 'follow' })
  if (!res.ok || !res.body) throw new Error(`Download failed: ${res.status} ${res.statusText}`)
  await pipeline(Readable.fromWeb(res.body as never), createWriteStream(file))
  if (!statSync(file).size) throw new Error('The downloaded file is empty')
}
