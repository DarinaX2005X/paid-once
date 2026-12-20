// A merchant owns its license mapping. The browser never chooses the order.
import { createServer } from 'node:http'
import { once } from 'node:events'
import { randomBytes, createHash } from 'node:crypto'
import { mkdir, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { openVault, localKey } from '../packages/issuer/vault.mjs'
import { createIssuer } from '../packages/issuer/index.mjs'
import { asset, headers, json, reply, qrBundle } from '../tools/static.mjs'
import { validateProfile } from './profile.mjs'

const storeFiles = new Map([
  ['/', ['lab/merchant-public', 'index.html']],
  ['/merchant.css', ['lab/merchant-public', 'merchant.css']],
  ['/checkout.js', ['lab/merchant-public', 'checkout.js']],
  ['/sdk/index.js', ['packages/browser', 'index.js']],
  ['/sdk/styles.css', ['packages/browser', 'styles.css']],
])
const walletFiles = new Map(
  ['index.html', 'index.js', 'styles.css', 'storage.js'].map((file) => [
    file === 'index.html' ? '/' : '/' + file,
    ['packages/test-wallet', file],
  ]),
)

function validPort(port) {
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new TypeError('Use a valid local port')
  return port
}

export async function startMerchant(
  profile,
  {
    dataDir = join(homedir(), '.paid-once', 'merchant-lab'),
    port = 4244,
    walletPort = 4245,
    now = Date.now,
  } = {},
) {
  // No origin, callback, receiver or path is derived from the supplied domain.
  const validated = validateProfile(profile)
  const { offer } = validated
  validPort(port)
  validPort(walletPort)
  const qr = await qrBundle()
  const servers = []
  let origin, walletOrigin, issuer, licenses, getLicense, insertLicense
  let ready = false

  function deliver(req, res) {
    const purchase = issuer.resolvePurchase(req, offer.sku)
    if (!purchase) return json(res, 403, { ok: false, code: 'locked' })
    const { orderId } = purchase
    let row = getLicense.get(orderId)
    if (!row) {
      const candidate = randomBytes(16).toString('hex').toUpperCase().match(/.{4}/g).join('-')
      insertLicense.run(orderId, candidate)
      row = getLicense.get(orderId)
    }
    return json(res, 200, { ok: true, license: row.license })
  }

  async function handle(req, res, wallet) {
    if (!ready) return reply(res, 503, 'Starting sandbox')
    headers(res, wallet ? [origin] : [])
    const host = new URL(wallet ? walletOrigin : origin).host
    if (req.headers.host !== host) return reply(res, 403, 'Invalid host')
    if (!wallet && (await issuer.handle(req, res))) return
    if (req.method !== 'GET' && req.method !== 'HEAD') return reply(res, 405, 'Method not allowed')
    if (wallet && req.url === '/trusted-origins.json') return json(res, 200, { origins: [origin] })
    if (!wallet) {
      if (req.url === '/config.json') return json(res, 200, { ...offer, mode: 'sandbox', walletOrigin })
      if (req.url === '/license') return deliver(req, res)
      if (req.url === '/vendor/qr.js') return reply(res, 200, qr, 'text/javascript; charset=utf-8')
    }
    const file = (wallet ? walletFiles : storeFiles).get(req.url)
    if (!file) return reply(res, 404, 'Not found')
    return asset(req, res, ...file)
  }

  async function bind(host, port, wallet) {
    const server = createServer({ requestTimeout: 12000, headersTimeout: 10000 }, (req, res) => {
      handle(req, res, wallet).catch(() => {
        if (res.headersSent) res.destroy()
        else reply(res, 500, 'Service unavailable')
      })
    })
    server.listen(port, host)
    await once(server, 'listening')
    servers.push(server)
    return 'http://' + host + ':' + server.address().port
  }
  async function close() {
    ready = false
    await Promise.all(
      servers.splice(0).map(
        (server) =>
          new Promise((resolve) => {
            server.close(resolve)
            server.closeAllConnections()
          }),
      ),
    )
    licenses?.close()
    issuer?.close()
    licenses = issuer = undefined
  }

  try {
    origin = await bind('127.0.0.4', port, false)
    walletOrigin = await bind('127.0.0.5', walletPort, true)
    const namespace = createHash('sha256')
      .update(JSON.stringify({ origin, walletOrigin, validated }))
      .digest('hex')
    const location = join(dataDir, namespace)
    await mkdir(location, { recursive: true, mode: 0o700 })
    issuer = createIssuer({
      origin,
      walletOrigin,
      network: 'sandbox',
      offers: [offer],
      now,
      dbPath: join(location, 'issuer.sqlite'),
      finishKey: localKey(join(location, 'issuer.sqlite'), 'finish'),
      requireFinishCode: true,
      reserveReceiver: () => 'sim_' + randomBytes(16).toString('hex'),
    })
    licenses = openVault(join(location, 'licenses.sqlite'))
    licenses.exec(
      'PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=5000; ' +
        'CREATE TABLE IF NOT EXISTS licenses(orderId TEXT PRIMARY KEY, license TEXT UNIQUE NOT NULL) STRICT',
    )
    insertLicense = licenses.prepare(
      'INSERT INTO licenses VALUES (?,?) ON CONFLICT(orderId) DO NOTHING',
    )
    getLicense = licenses.prepare('SELECT license FROM licenses WHERE orderId=?')
    ready = true
    return { origin, walletOrigin, close, issuer }
  } catch (e) {
    await close()
    throw e
  }
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      port: { type: 'string' },
      'wallet-port': { type: 'string' },
      'data-dir': { type: 'string' },
    },
  })
  if (positionals.length !== 1)
    throw Error(
      'Usage: node lab/merchant.mjs offer.json [--port 4244] [--wallet-port 4245] [--data-dir DIR]',
    )
  const path = positionals[0]
  if (/^(?:[a-z]+:)?[\\/]{2}/i.test(path)) throw Error('Use a local offer.json file')
  const portOption = (name) => {
    if (values[name] === undefined) return undefined
    if (!/^\d{1,5}$/.test(values[name])) throw Error('Invalid port')
    return validPort(Number(values[name]))
  }
  const profile = JSON.parse((await readFile(path, 'utf8')).replace(/^\uFEFF/, ''))
  const merchant = await startMerchant(profile, {
    port: portOption('port'),
    walletPort: portOption('wallet-port'),
    dataDir: values['data-dir'],
  })
  console.log('Sandbox checkout', merchant.origin)
  console.log('Local test wallet', merchant.walletOrigin)
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => merchant.close())
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch((error) => {
    console.error(error instanceof SyntaxError ? 'Invalid offer.json' : error.message)
    process.exitCode = 1
  })
}
