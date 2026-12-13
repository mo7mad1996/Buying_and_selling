// TRUEEMIT desktop: runs the built Nuxt server (.output) with Electron's own Node and shows the
// dashboard in an app window. MongoDB still has to be installed on the computer, as for start.bat.
const { app, BrowserWindow, dialog, ipcMain, Menu, session, shell } = require('electron')
const { spawn } = require('node:child_process')
const crypto = require('node:crypto')
const fs = require('node:fs')
const http = require('node:http')
const net = require('node:net')
const path = require('node:path')

const PACKAGED = app.isPackaged
// %APPDATA%\TRUEEMIT (Electron would otherwise name it after package.json's "name").
app.setName('TRUEEMIT')
app.setPath('userData', path.join(app.getPath('appData'), 'TRUEEMIT'))
// The built server: .output in the project, or resources/app-server in the installed app.
const SERVER_ENTRY = PACKAGED
  ? path.join(process.resourcesPath, 'app-server', 'server', 'index.mjs')
  : path.join(__dirname, '..', '.output', 'server', 'index.mjs')
// The server's working folder holds .env, the `secret` file and uploads/. It must never be the folder
// that holds the build: on a missing license the server wipes a deployed copy's folder
// (server/utils/license.ts). The project root has source code, so it is never wiped.
const DATA_DIR = PACKAGED ? app.getPath('userData') : path.join(__dirname, '..')
const ICON = path.join(__dirname, 'build', process.platform === 'win32' ? 'icon.ico' : 'icon.png')
const PREFERRED_PORT = Number(process.env.TRUEEMIT_PORT) || 3000
// Receipt paper for the first start: 80 (default), 58 or a4. `--paper=58` on the command line.
const PAPER = (process.argv.find((a) => a.startsWith('--paper=')) || '').split('=')[1] || process.env.TRUEEMIT_PAPER || '80'

let win = null
let server = null
let serverLog = ''
let quitting = false
let appOrigin = ''

/* ------------------------------------------------ one window only */
if (!app.requestSingleInstanceLock()) app.quit()
app.on('second-instance', () => {
  if (!win) return
  if (win.isMinimized()) win.restore()
  win.focus()
})

/* ------------------------------------------------ settings (.env in the data folder) */
function readEnv(file) {
  const out = {}
  if (!fs.existsSync(file)) return out
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/)
    if (!m) continue
    out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2')
  }
  return out
}

/**
 * Installed app: the person setting up the till drops `secret` (and optionally `.env`) next to
 * TRUEEMIT.exe; they move into the data folder on the next start. A session secret is created once.
 */
function prepareDataDir() {
  fs.mkdirSync(DATA_DIR, { recursive: true })
  if (!PACKAGED) return
  const exeDir = path.dirname(process.execPath)
  for (const name of ['secret', '.env']) {
    const from = path.join(exeDir, name)
    const to = path.join(DATA_DIR, name)
    if (!fs.existsSync(from)) continue
    try {
      fs.copyFileSync(from, to)
      if (name === 'secret') fs.unlinkSync(from)
    } catch (err) {
      console.error(`[desktop] could not move ${name}`, err)
    }
  }
  const envFile = path.join(DATA_DIR, '.env')
  const env = readEnv(envFile)
  if (!env.SESSION_SECRET || env.SESSION_SECRET.startsWith('change-me')) {
    const line = `SESSION_SECRET=${crypto.randomBytes(32).toString('hex')}\n`
    const text = fs.existsSync(envFile) ? fs.readFileSync(envFile, 'utf8').replace(/^SESSION_SECRET=.*\r?\n?/m, '') : ''
    fs.writeFileSync(envFile, (text && !text.endsWith('\n') ? text + '\n' : text) + line)
  }
}

/** .env keys mapped onto Nuxt's runtime overrides (the build bakes in the values of the build machine). */
function serverEnv(port) {
  const env = readEnv(path.join(DATA_DIR, '.env'))
  const runtime = {}
  if (env.MONGODB_URI) runtime.NUXT_MONGODB_URI = env.MONGODB_URI
  if (env.SESSION_SECRET) runtime.NUXT_SESSION_SECRET = env.SESSION_SECRET
  if (env.ADMIN_USERNAME) runtime.NUXT_ADMIN_USERNAME = env.ADMIN_USERNAME
  if (env.ADMIN_PASSWORD) runtime.NUXT_ADMIN_PASSWORD = env.ADMIN_PASSWORD
  return {
    ...process.env,
    ...env,
    ...runtime,
    ELECTRON_RUN_AS_NODE: '1',
    NODE_ENV: 'production',
    PORT: String(port),
    HOST: '127.0.0.1',
    NITRO_HOST: '127.0.0.1',
    NITRO_PORT: String(port),
    // Tells the server it runs inside the desktop app (the in-place updater does not apply here).
    TRUEEMIT_DESKTOP: '1',
  }
}

/* ------------------------------------------------ server */
const get = (port, urlPath) =>
  new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port, path: urlPath, timeout: 1500 }, (res) => {
      res.resume()
      resolve(res.statusCode)
    })
    req.on('error', () => resolve(0))
    req.on('timeout', () => { req.destroy(); resolve(0) })
  })

const portFree = (port) =>
  new Promise((resolve) => {
    const s = net.createServer()
    s.once('error', () => resolve(false))
    s.once('listening', () => s.close(() => resolve(true)))
    s.listen(port, '127.0.0.1')
  })

/** A TRUEEMIT server already running on this port (start.bat, or another copy): reuse it. */
const isOurs = async (port) => (await get(port, '/favicon.svg')) === 200 && (await get(port, '/api/trueemit/isvalid')) > 0

async function pickPort() {
  for (let port = PREFERRED_PORT; port < PREFERRED_PORT + 20; port++) {
    if (await portFree(port)) return { port, reuse: false }
    if (await isOurs(port)) return { port, reuse: true }
  }
  throw new Error('No free port between ' + PREFERRED_PORT + ' and ' + (PREFERRED_PORT + 19))
}

function startServer(port) {
  if (!fs.existsSync(SERVER_ENTRY)) throw new Error(`The app is not built (${SERVER_ENTRY} is missing). Run "npm run build" first.`)
  const logDir = path.join(DATA_DIR, 'logs')
  fs.mkdirSync(logDir, { recursive: true })
  const log = fs.createWriteStream(path.join(logDir, 'server.log'), { flags: 'a' })
  log.write(`\n--- ${new Date().toISOString()} port ${port}\n`)

  server = spawn(process.execPath, [SERVER_ENTRY], { cwd: DATA_DIR, env: serverEnv(port), stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
  const keep = (chunk) => {
    log.write(chunk)
    serverLog = (serverLog + chunk.toString()).slice(-4000)
  }
  server.stdout.on('data', keep)
  server.stderr.on('data', keep)
  server.on('exit', (code) => {
    log.end(`--- server exited with code ${code}\n`)
    server = null
    if (!quitting) fail('The server stopped.', code)
  })
}

async function waitReady(port) {
  const deadline = Date.now() + 45_000
  while (Date.now() < deadline) {
    if (!server) throw new Error('The server stopped while starting.')
    if ((await get(port, '/favicon.svg')) === 200) return
    await new Promise((r) => setTimeout(r, 300))
  }
  throw new Error('The server did not answer within 45 seconds.')
}

function stopServer() {
  if (!server) return
  const pid = server.pid
  server = null
  try {
    if (process.platform === 'win32') spawn('taskkill', ['/pid', String(pid), '/t', '/f'], { windowsHide: true })
    else process.kill(pid)
  } catch {}
}

function fail(message, code) {
  if (quitting) return
  quitting = true
  const tail = serverLog.trim().split(/\r?\n/).slice(-12).join('\n')
  const hints = []
  if (/mongo/i.test(serverLog)) hints.push('Make sure MongoDB is installed and running, and MONGODB_URI in .env is right.')
  if (/secret file/i.test(serverLog)) hints.push('Put the "secret" file you received in the data folder (or next to TRUEEMIT.exe) and start again.')
  const choice = dialog.showMessageBoxSync(win ?? undefined, {
    type: 'error',
    title: 'TRUEEMIT',
    message,
    detail: [hints.join('\n'), `Data folder: ${DATA_DIR}`, tail && `\n${tail}`, code != null && `(exit code ${code})`].filter(Boolean).join('\n'),
    buttons: ['Close', 'Open data folder'],
    defaultId: 0,
  })
  if (choice === 1) shell.openPath(DATA_DIR)
  stopServer()
  app.exit(1)
}

/* ------------------------------------------------ printing */
// The dashboard sends the receipt/invoice HTML here (see app/composables/useReceipt.ts). Auto-print
// goes straight to the default printer, like Chrome's --kiosk-printing; otherwise the print dialog opens.
ipcMain.handle('trueemit:print', async (_event, { html, silent }) => {
  const printer = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false } })
  try {
    // A logo that could not be inlined is a /uploads/... path: resolve it against the app.
    const doc = String(html).replace(/<head>/i, `<head><base href="${appOrigin}/">`)
    await printer.loadURL('data:text/html;charset=utf-8;base64,' + Buffer.from(doc).toString('base64'))
    return await new Promise((resolve) => {
      printer.webContents.print({ silent: !!silent, printBackground: true, margins: { marginType: 'none' } }, (ok, reason) => resolve({ ok, reason }))
    })
  } finally {
    printer.destroy()
  }
})

/* ------------------------------------------------ window */
function createWindow(port) {
  const origin = (appOrigin = `http://localhost:${port}`)
  win = new BrowserWindow({
    width: 1400,
    height: 880,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    title: 'TRUEEMIT',
    icon: ICON,
    backgroundColor: '#fbfaf8',
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, spellcheck: false },
  })
  win.once('ready-to-show', () => {
    win.maximize()
    win.show()
  })
  win.on('closed', () => (win = null))

  // Links to other sites (WhatsApp, the website) open in the normal browser.
  const external = (url) => !url.startsWith(origin)
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (external(url) && /^https?:|^mailto:|^tel:/.test(url)) {
      shell.openExternal(url)
      return { action: 'deny' }
    }
    return { action: 'allow', overrideBrowserWindowOptions: { icon: ICON, autoHideMenuBar: true } }
  })
  win.webContents.on('will-navigate', (e, url) => {
    if (external(url)) {
      e.preventDefault()
      if (/^https?:/.test(url)) shell.openExternal(url)
    }
  })

  // First start only: make this window the till (automatic receipts on the chosen paper), the settings
  // start.bat's ?kiosk=1 gives the browser. Written straight to storage, because the login redirect
  // would drop a query string. Afterwards the settings saved in the app are kept.
  const firstRunFlag = path.join(DATA_DIR, 'desktop-first-run-done')
  if (!fs.existsSync(firstRunFlag)) {
    const paper = ['58', '80', 'a4'].includes(PAPER) ? PAPER : '80'
    win.webContents.once('did-finish-load', () => {
      win.webContents
        .executeJavaScript(`localStorage.setItem('te:receipt-auto', '1'); localStorage.setItem('te:receipt-width', '${paper}'); location.reload(); true`)
        .then(() => fs.writeFileSync(firstRunFlag, new Date().toISOString()))
        .catch((err) => console.error('[desktop] first-run settings', err))
    })
  }
  win.loadURL(origin)
}

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null) // no menu bar; also keeps F5 free for "complete sale"
  // Camera (barcode scanning) for the dashboard itself only.
  session.defaultSession.setPermissionRequestHandler((wc, permission, callback, details) => {
    const local = /^http:\/\/(localhost|127\.0\.0\.1):\d+/.test(details.requestingUrl || wc.getURL())
    callback(local && ['media', 'clipboard-sanitized-write', 'fullscreen'].includes(permission))
  })

  try {
    prepareDataDir()
    const { port, reuse } = await pickPort()
    if (!reuse) {
      startServer(port)
      await waitReady(port)
    }
    createWindow(port)
  } catch (err) {
    fail(err.message)
  }
})

app.on('window-all-closed', () => {
  quitting = true
  stopServer()
  app.quit()
})
app.on('before-quit', () => {
  quitting = true
  stopServer()
})
