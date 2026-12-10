import { existsSync, readFileSync, readdirSync, rmSync, unlinkSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { Business } from '../models'

/**
 * Activation and subscription of this install:
 *
 * 1. When the server starts and no organization exists, it looks for the `secret` file in the
 *    project folder (its text is the activation password):
 *    - found: an initial organization is created with that password (stored as a hash) and the
 *      file is deleted. The organization is not activated yet.
 *    - missing: the install was copied without activation. The server stops and removes the project.
 * 2. While the organization is not activated, the dashboard opens the activation form
 *    (/trueemit/new_client): the password, the subscription end and the organization details.
 * 3. From then on the organization decides: active until `expired`, then locked until the
 *    period is extended (/trueemit/new_period) with that same password.
 *    Ten wrong passwords in a row remove the project too.
 */

export type LicenseState = 'setup' | 'active' | 'expired' | 'missing'

/** Public view of the organization (no password hash). */
export interface BusinessInfo {
  id: string
  name: string
  expired: number
  activated?: boolean
  logo: string
  phone: string
  cr: string
  address: string
  website_url: string
  tiktok: string
  twitter: string
  createdAt?: string
  updatedAt?: string
}

/** Fields the organization itself can change from Settings. The subscription end is not one of them. */
export const BUSINESS_EDITABLE = ['name', 'logo', 'phone', 'cr', 'address', 'website_url', 'tiktok', 'twitter'] as const

/** Wrong passwords allowed in a row before the install removes itself. */
export const MAX_PASSWORD_ATTEMPTS = 10

const root = () => process.cwd()
const secretPath = () => resolve(root(), 'secret')

function readSecret() {
  try {
    return readFileSync(secretPath(), 'utf8').trim()
  } catch {
    return ''
  }
}

function removeSecret() {
  try {
    unlinkSync(secretPath())
  } catch (err) {
    console.error('[license] could not delete the secret file', err)
  }
}

/* ------------------------------------------------ startup */

/**
 * Runs once when the server starts, right after the database connects (plugins/mongo.ts).
 * No organization: the secret file creates the initial one, or, without the file, the server
 * stops and the project is removed.
 */
export async function bootLicense() {
  if (await Business.exists({})) {
    // Already set up: a secret file left behind is no longer needed.
    if (existsSync(secretPath())) removeSecret()
    return
  }

  const secret = existsSync(secretPath()) ? readSecret() : ''
  if (secret) {
    await Business.create({ name: '', expired: 0, activated: false, passwordHash: await hashPassword(secret) })
    removeSecret()
    forgetBusiness()
    console.info('[license] initial organization created from the secret file; finish activation in the dashboard')
    return
  }

  terminate('no organization and no secret file')
}

/** Removes the project (deployed copies only, see wipeInstall) and stops the server. */
export function terminate(reason: string) {
  const wiped = wipeInstall(reason)
  if (import.meta.dev && !wiped) {
    // In development the server keeps running so the code can be fixed; the API stays locked.
    console.error(`[license] ${reason}: the server would stop here. Add a "secret" file and restart.`)
    return
  }
  console.error(`[license] ${reason}: stopping the server`)
  setTimeout(() => process.exit(1), 200)
}

/* ------------------------------------------------ organization record (cached briefly: the guard reads it on every API call) */

let cached: { value: BusinessInfo | null; at: number } | null = null
const CACHE_MS = 15_000

export async function getBusiness(fresh = false): Promise<BusinessInfo | null> {
  if (!fresh && cached && Date.now() - cached.at < CACHE_MS) return cached.value
  const doc = await Business.findOne().sort({ createdAt: 1 })
  const value = doc ? (doc.toJSON() as BusinessInfo) : null
  cached = { value, at: Date.now() }
  return value
}

/** Call after any write to the organization record. */
export function forgetBusiness() {
  cached = null
}

/** Where this install stands. `setup`: the initial organization still waits for activation. */
export async function licenseState(fresh = false): Promise<{ state: LicenseState; business: BusinessInfo | null }> {
  const business = await getBusiness(fresh)
  if (!business) return { state: 'missing', business: null }
  if (business.activated === false) return { state: 'setup', business: null }
  return { state: Number(business.expired) > Date.now() ? 'active' : 'expired', business }
}

/* ------------------------------------------------ password */

let failures = 0

export type PasswordCheck = { ok: true } | { ok: false; remaining: number }

/**
 * Checks the password against the stored hash. Wrong attempts are counted once the organization
 * is activated, and the last allowed one removes the project.
 */
export async function checkLicensePassword(password: string): Promise<PasswordCheck> {
  const doc = await Business.findOne().sort({ createdAt: 1 }).lean<{ passwordHash?: string; activated?: boolean }>()
  if (!doc?.passwordHash) throw apiError('license', 'No organization', { state: 'missing' })

  if (await verifyPassword(password, doc.passwordHash)) {
    failures = 0
    return { ok: true }
  }
  // Activation (from the secret file) never counts attempts.
  if (doc.activated === false) return { ok: false, remaining: MAX_PASSWORD_ATTEMPTS }

  failures++
  const remaining = Math.max(0, MAX_PASSWORD_ATTEMPTS - failures)
  if (!remaining) {
    failures = 0
    terminate('too many wrong passwords')
  }
  return { ok: false, remaining }
}

/** Throws `wrong-password` (with the attempts left) unless the password is right. */
export async function requireLicensePassword(password: string) {
  const res = await checkLicensePassword(password)
  if (!res.ok) throw apiError('wrong-password', 'Wrong password', { remaining: res.remaining })
}

/* ------------------------------------------------ wipe */

/**
 * Deletes everything in the install folder. Only for a deployed copy: the folder holds the build
 * (.output/server/index.mjs) and no source code or repository (install.bat removed them).
 * Never in development, never from the source folder (e.g. `npm run preview`), never anywhere else.
 */
export function wipeInstall(reason: string) {
  const dir = root()
  const deployed =
    existsSync(join(dir, '.output', 'server', 'index.mjs')) &&
    !['nuxt.config.ts', 'package.json', '.git', 'app', 'server'].some((name) => existsSync(join(dir, name)))
  if (import.meta.dev || !deployed) {
    console.warn(`[license] wipe skipped (${reason}): not a deployed install`)
    return false
  }
  console.warn(`[license] wiping the install (${reason})`)
  for (const name of readdirSync(dir)) {
    try {
      rmSync(join(dir, name), { recursive: true, force: true })
    } catch {}
  }
  return true
}

/* ------------------------------------------------ uploads */

/** Uploaded files (logos) live in the project folder, next to .output, so a rebuild keeps them. */
export const uploadsDir = () => resolve(root(), 'uploads')
