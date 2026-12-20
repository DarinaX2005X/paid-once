import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { mkdir } from 'node:fs/promises'
import { once } from 'node:events'
import { createIssuer } from '../packages/issuer/index.mjs'
import { localKey } from '../packages/issuer/vault.mjs'
import { root, headers, reply, json, asset, qrBundle, androidNotes } from './static.mjs'
import runLicense from '../lab/fieldwork.mjs'
import runMembership from '../lab/folio.mjs'
import { validateProfile } from '../lab/profile.mjs'
import { exercise } from '../lab/run.mjs'

// Use only local fixtures. Never execute submitted code or connect to a submitted URL.
async function lab(req, res, origin) {
  if (
    req.method !== 'POST' ||
    req.headers.origin !== origin ||
    !/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? '')
  ) {
    req.resume()
    return json(res, 403, { ok: false })
  }
  const chunks = []
  let size = 0
  for await (const part of req.iterator({ destroyOnReturn: false })) {
    size += part.length
    if (size > 2048) {
      req.resume()
      return json(res, 413, { ok: false })
    }
    chunks.push(part)
  }
  let body
  try {
    body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    return json(res, 400, { ok: false })
  }
  if (req.url === '/lab/verify') {
    if (
      !body ||
      Object.keys(body).length !== 4 ||
      !['active', 'pending', 'revoked', 'refund', 'legacy'].includes(body.state) ||
      !['approve', 'decline', 'timeout'].includes(body.decision) ||
      !Number.isSafeInteger(body.returnDay) ||
      body.returnDay < 0 ||
      body.returnDay > 36500
    )
      return json(res, 400, { ok: false })
    let profile
    try {
      profile = validateProfile(body.profile)
    } catch {
      return json(res, 400, { ok: false })
    }
    const outcome = await exercise('custom', profile.offer, body.decision, body)
    return json(res, 200, outcome)
  }
  if (
    !body ||
    Object.keys(body).length !== 2 ||
    !['approve', 'decline'].includes(body.decision) ||
    !['fieldwork', 'folio'].includes(body.service)
  )
    return json(res, 400, { ok: false })
  const run = body.service === 'fieldwork' ? runLicense : runMembership
  return json(res, 200, await run(body.decision))
}

const bindings = { site: '127.0.0.3', fieldwork: '127.0.0.1', folio: 'localhost', wallet: '127.0.0.2' }
const portsDefault = { site: 4210, fieldwork: 4211, folio: 4232, wallet: 4213 }
export const offers = {
  fieldwork: { sku: 'alpine-echoes', title: 'Alpine Echoes', amountZat: '200000', durationDays: null },
  folio: { sku: 'reading-pass', title: '30-day reading pass', amountZat: '125000', durationDays: 30 },
}
async function deliver(id, issuer, req, res) {
  const sku = offers[id].sku
  if (!issuer.read(req, sku)) return json(res, 403, { ok: false, code: 'locked' })
  const dir = 'merchants/' + id + '/private'
  if (id === 'folio' && req.url === '/content') return asset(req, res, dir, 'article.html')
  if (id === 'fieldwork') {
    if (req.url === '/content') {
      res.setHeader('Content-Disposition', 'attachment; filename="alpine-echoes.zip"')
      return asset(req, res, dir, 'alpine-echoes.zip', true)
    }
    const track = /^\/content\?track=(summit-bells|glacial-stream|snowline)$/.exec(req.url)
    if (track) return asset(req, res, dir, track[1] + '.wav', true)
  }
  return reply(res, 404, 'Not found')
}
export async function startServers({
  mode = 'sandbox',
  ports = {},
  dataDir = mode === 'testnet' ? join(homedir(), '.paid-once', 'vault') : join(root, '.runtime', 'vault'),
  now = Date.now,
  createObserver,
  observeIntervalMs = 25000,
} = {}) {
  if (mode !== 'sandbox' && mode !== 'testnet') throw Error('Unsupported network')
  if (mode === 'testnet' && typeof createObserver !== 'function')
    throw Error('A testnet observer is required')
  const map = { ...portsDefault, ...ports }
  const origins = Object.fromEntries(
    Object.keys(bindings).map((id) => [id, 'http://' + bindings[id] + ':' + map[id]]),
  )
  const qr = await qrBundle()
  const listeners = [],
    issuers = {},
    observers = {}
  let activeLabs = 0
  let interval,
    closed = false,
    scan
  async function close() {
    if (closed) return
    closed = true
    clearInterval(interval)
    await Promise.all(
      listeners.map(
        (server) =>
          new Promise((resolve) => {
            server.close(resolve)
            server.closeAllConnections()
          }),
      ),
    )
    await scan
    for (const issuer of Object.values(issuers)) issuer.close()
    for (const observer of Object.values(observers)) observer.close?.()
  }
  async function route(id, req, res) {
    const issuer = issuers[id]
    headers(res, id === 'wallet' ? [origins.fieldwork, origins.folio] : [])
    if (req.headers.host !== new URL(origins[id]).host) return reply(res, 403, 'Invalid origin')
    if (id === 'site' && (req.url === '/lab/run' || req.url === '/lab/verify')) {
      if (activeLabs >= 6) return json(res, 429, { ok: false })
      activeLabs++
      try {
        return await lab(req, res, origins.site)
      } finally {
        activeLabs--
      }
    }
    if (issuer && (await issuer.handle(req, res))) return
    if (req.method !== 'GET' && req.method !== 'HEAD') return reply(res, 405, 'Method not allowed')
    const file = req.url.split('?')[0].slice(1) || 'index.html'
    if (id === 'site') {
      if (['lab/fieldwork.mjs', 'lab/folio.mjs', 'lab/run.mjs'].includes(file))
        return asset(req, res, 'lab', file.slice(4))
      if (file === 'paid-once.zip') return asset(req, res, 'dist', file)
      if (file === 'docs/android.md') return androidNotes(res)
      if (file.startsWith('docs/')) return asset(req, res, 'docs', file.slice(5))
      return asset(req, res, 'site', file, true)
    }
    if (id === 'wallet') {
      if (file === 'trusted-origins.json')
        return json(res, 200, { origins: [origins.fieldwork, origins.folio] })
      return asset(req, res, 'packages/test-wallet', file)
    }
    if (file === 'config.json')
      return json(res, 200, {
        ...offers[id],
        mode,
        walletOrigin: mode === 'sandbox' ? origins.wallet : undefined,
      })
    if (file === 'content') return deliver(id, issuer, req, res)
    if (file.startsWith('sdk/')) return asset(req, res, 'packages/browser', file.slice(4))
    if (file === 'vendor/qr.js') return reply(res, 200, qr, 'text/javascript; charset=utf-8')
    return asset(req, res, 'merchants/' + id + '/public', file, true)
  }
  async function listen(id) {
    const server = createServer({ requestTimeout: 12000, headersTimeout: 10000 }, (req, res) => {
      route(id, req, res).catch(() => {
        if (!res.headersSent) reply(res, 500, 'Service unavailable')
        else res.destroy()
      })
    })
    listeners.push(server)
    server.listen(map[id], bindings[id] === 'localhost' ? '127.0.0.1' : bindings[id])
    await once(server, 'listening')
  }
  async function scanAll() {
    for (const [id, observer] of Object.entries(observers)) {
      if (closed) return
      try {
        await observer.scan((event) => {
          const result = issuers[id].observe(event)
          if (!result.ok || result.status !== 'duplicate')
            console.log(id, 'payment observation:', result.status ?? result.code)
          return result
        })
      } catch {
        console.warn(id, 'observer unavailable. No grant will be issued for unseen payments.')
      }
    }
  }
  try {
    for (const id of Object.keys(offers)) {
      const dir = mode === 'testnet' ? join(dataDir, id) : join(dataDir, mode, id + '-' + map[id])
      await mkdir(dir, { recursive: true, mode: 0o700 })
      if (mode === 'testnet') {
        const privateDir = dir

        observers[id] = await createObserver({
          merchant: id,
          dbPath: join(privateDir, 'observer.sqlite'),
        })
      }
      issuers[id] = createIssuer({
        origin: origins[id],
        offers: [offers[id]],
        network: mode,
        now,
        dbPath: join(dir, 'issuer.sqlite'),
        finishKey: localKey(join(dir, 'issuer.sqlite'), 'finish'),
        requireFinishCode: true,
        walletOrigin: mode === 'sandbox' ? origins.wallet : undefined,
        reserveReceiver:
          mode === 'sandbox'
            ? () => 'sim_' + randomBytes(16).toString('hex')
            : observers[id].reserveReceiver,
      })
    }
    for (const id of Object.keys(bindings)) if (mode === 'sandbox' || id !== 'wallet') await listen(id)
    if (mode === 'testnet') {
      const tick = () => {
        if (!scan)
          scan = scanAll().finally(() => {
            scan = null
          })
      }
      tick()
      interval = setInterval(tick, observeIntervalMs)
    }
    return { origins, issuers, close }
  } catch (error) {
    await close()
    throw error
  }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const mode = process.env.PAID_ONCE_MODE ?? 'sandbox'
  const createObserver =
    mode === 'testnet' ? (await import('../observer/index.mjs')).createObserver : undefined
  const running = await startServers({ mode, createObserver })
  console.log('Paid Once · ' + mode)
  for (const [id, origin] of Object.entries(running.origins))
    if (mode === 'sandbox' || id !== 'wallet') console.log(id, origin)
  for (const event of ['SIGINT', 'SIGTERM'])
    process.once(event, async () => {
      await running.close()
    })
}
