// Creates (or reuses) a self-signed HTTPS certificate for this computer's LAN IP.
// Phones only allow the camera on https pages, so the LAN copy of the dashboard is served
// over https with this certificate. Usage: node scripts/lan-cert.mjs <ip>
// Prints the folder holding key.pem and cert.pem.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import selfsigned from 'selfsigned'

const ip = process.argv[2]
if (!ip) {
  console.error('usage: node scripts/lan-cert.mjs <ip>')
  process.exit(1)
}

const dir = join(process.cwd(), '.cert')
const keyFile = join(dir, 'key.pem')
const certFile = join(dir, 'cert.pem')
const ipFile = join(dir, 'ip.txt')

// No top-level await: install.bat bundles this file into a CommonJS lan-cert.cjs.
async function main() {
  const upToDate = existsSync(keyFile) && existsSync(certFile) && existsSync(ipFile) && readFileSync(ipFile, 'utf8').trim() === ip
  if (!upToDate) {
    mkdirSync(dir, { recursive: true })
    const notAfter = new Date()
    notAfter.setFullYear(notAfter.getFullYear() + 5)
    const pems = await selfsigned.generate([{ name: 'commonName', value: `TrueEmit ${ip}` }], {
      keySize: 2048,
      algorithm: 'sha256',
      notAfterDate: notAfter,
      extensions: [
        { name: 'basicConstraints', cA: false },
        { name: 'keyUsage', digitalSignature: true, keyEncipherment: true },
        { name: 'extKeyUsage', serverAuth: true },
        {
          name: 'subjectAltName',
          altNames: [
            { type: 7, ip },
            { type: 7, ip: '127.0.0.1' },
            { type: 2, value: 'localhost' },
          ],
        },
      ],
    })
    writeFileSync(keyFile, pems.private)
    writeFileSync(certFile, pems.cert)
    writeFileSync(ipFile, ip)
  }

  console.log(dir)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
