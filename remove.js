// Deploy cleanup, run by install.bat after a successful build.
// Removes the source code and everything only development needs, leaving the built app:
//   .output/                   the server and the dashboard (self-contained, no node_modules needed)
//   start.bat, install.bat     start the dashboard / the install itself (still running while this runs)
//   scripts/start-kiosk.ps1    opens the browser with automatic receipt printing
//   scripts/lan-cert.cjs       https certificate for phones on the LAN (bundled, no node_modules)
//   .env, secret, uploads/, .cert/
import { existsSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()

// Never clean a folder without a finished build: the source would be gone with nothing to run.
for (const need of ['.output/server/index.mjs', 'scripts/start-kiosk.ps1', 'scripts/lan-cert.cjs']) {
  if (!existsSync(join(root, need))) {
    console.error(`[remove] ${need} is missing, nothing was removed.`)
    process.exit(1)
  }
}

const files = [
  // source
  'app',
  'server',
  'shared',
  'i18n',
  'public', // copied into .output/public by the build
  'nuxt.config.ts',
  'tsconfig.json',
  'package.json',
  'package-lock.json',
  'scripts/lan-cert.mjs',
  // dependencies and build caches
  'node_modules',
  '.nuxt',
  '.nitro',
  '.cache',
  '.data',
  'dist',
  // repository, editors and notes
  '.git',
  '.gitignore',
  '.agents',
  '.claude',
  '.vscode',
  '.idea',
  'AGENTS.md',
  'DESIGN.md',
  'README.md',
  'skills-lock.json',
  '.env.example',
  'remove.js',
]

// leftover extracted folders from a downloaded zip: <repo>-<branch>
for (const name of readdirSync(root)) if (/^Buying_and_selling-/i.test(name) || name === '.update' || name === 'update.zip') files.push(name)

for (const name of files) {
  const path = join(root, name)
  if (!existsSync(path)) continue
  try {
    rmSync(path, { recursive: true, force: true, maxRetries: 3 })
    console.log(`[remove] ${name}`)
  } catch (err) {
    console.warn(`[remove] could not remove ${name}: ${err.message}`)
  }
}
