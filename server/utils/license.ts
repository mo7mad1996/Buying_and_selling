import { existsSync, readFileSync, readdirSync, rmSync, unlinkSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { Business } from '../models'

/**
 * Activation and subscription of this install (same flow as the elfa7s app):
 *
 * 1. A fresh install ships with a `secret` file in the project folder. Its text is the
 *    activation password.
 * 2. While the file is there and no business exists, the dashboard opens the activation
 *    form (/trueemit/new_client): the password from the file, the subscription end and the
 *    business details. Saving creates the business (password stored as a hash) and deletes the file.
 * 3. From then on the business record decides: active until `expired`, then locked until the
 *    period is extended (/trueemit/new_period) with that same password.
 * 4. No file and no business means the install was copied without activation: it wipes itself.
 *    Ten wrong passwords in a row do the same.
 */

export type LicenseState = 'setup' | 'active' | 'expired' | 'missing'

/** Public view of the business (no password hash). */
export interface BusinessInfo {
  id: string
  name: string
  expired: number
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

/** Fields the business itself can change from Settings. The subscription end is not one of them. */
export const BUSINESS_EDITABLE = ['name', 'logo', 'phone', 'cr', 'address', 'website_url', 'tiktok', 'twitter'] as const

/** Wrong passwords allowed in a row before the install wipes itself. */
export const MAX_PASSWORD_ATTEMPTS = 10

const root = () => process.cwd()
const secretPath = () => resolve(root(), 'secret')

export const secretExists = () => existsSync(secretPath())

function readSecret() {
  try {
    return readFileSync(secretPath(), 'utf8').trim()
  } catch {
    return ''
  }
}

export function removeSecret() {
  try {
    unlinkSync(secretPath())
  } catch (err) {
    console.error('[license] could not delete the secret file', err)
  }
}

/* ------------------------------------------------ business record (cached briefly: the guard reads it on every API call) */

let cached: { value: BusinessInfo | null; at: number } | null = null
const CACHE_MS = 15_000

export async function getBusiness(fresh = false): Promise<BusinessInfo | null> {
  if (!fresh && cached && Date.now() - cached.at < CACHE_MS) return cached.value
  const doc = await Business.findOne().sort({ createdAt: 1 })
  const value = doc ? (doc.toJSON() as BusinessInfo) : null
  cached = { value, at: Date.now() }
  return value
}

/** Call after any write to the business record. */
export function forgetBusiness() {
  cached = null
}

/**
 * Where this install stands. Also finishes a half-done activation: when the business exists
 * the secret file is no longer needed and is removed.
 */
export async function licenseState(fresh = false): Promise<{ state: LicenseState; business: BusinessInfo | null }> {
  const business = await getBusiness(fresh)
  if (secretExists()) {
    if (!business) return { state: 'setup', business: null }
    removeSecret()
  } else if (!business) {
    return { state: 'missing', business: null }
  }
  return { state: Number(business!.expired) > Date.now() ? 'active' : 'expired', business }
}

/* ------------------------------------------------ password */

let failures = 0

export type PasswordCheck = { ok: true } | { ok: false; remaining: number }

/**
 * Checks the activation password: against the secret file while activation is pending,
 * otherwise against the stored hash. Wrong stored-password attempts are counted, and the
 * last allowed one wipes the install.
 */
export async function checkLicensePassword(password: string): Promise<PasswordCheck> {
  if (secretExists() && !(await getBusiness(true))) {
    const secret = readSecret()
    return secret && password === secret ? { ok: true } : { ok: false, remaining: MAX_PASSWORD_ATTEMPTS }
  }

  const doc = await Business.findOne().sort({ createdAt: 1 }).lean<{ passwordHash?: string }>()
  if (!doc?.passwordHash) throw apiError('license', 'No business', { state: 'missing' })

  if (await verifyPassword(password, doc.passwordHash)) {
    failures = 0
    return { ok: true }
  }
  failures++
  const remaining = Math.max(0, MAX_PASSWORD_ATTEMPTS - failures)
  if (!remaining) {
    failures = 0
    wipeInstall('too many wrong passwords')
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
