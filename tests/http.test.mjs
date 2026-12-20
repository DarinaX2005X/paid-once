import { test, before, after, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startServers } from '../tools/server.mjs'
import { sign } from '../packages/test-wallet/storage.js'
import { client, newHolder, ok, denied } from './http-client.mjs'

const day = 86_400_000
const ports = { fieldwork: 14211, folio: 14212, wallet: 14213, site: 14210 }
const offer = { fieldwork: 'alpine-echoes', folio: 'reading-pass' }
const resource = path => readFile(new URL('../merchants/' + path, import.meta.url))
let servers, dataDir, now
const start = () => startServers({ ports, dataDir, mode: 'sandbox', now: () => now })

// Never open the developer's operator key in a test, even when the launcher restarts.
const previousKeyDir = process.env.PAID_ONCE_KEY_DIR
let keyDir
before(async () => {
  keyDir = await mkdtemp(join(tmpdir(), 'paid-once-http-keys-'))
  process.env.PAID_ONCE_KEY_DIR = keyDir
})

after(async () => {
  if (previousKeyDir === undefined) delete process.env.PAID_ONCE_KEY_DIR
  else process.env.PAID_ONCE_KEY_DIR = previousKeyDir
  if (keyDir) await rm(keyDir, { recursive: true, force: true, maxRetries: 3 })
})

beforeEach(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'paid-once-http-'))
  now = Date.UTC(2026, 10, 28, 12)
  servers = await start()
})

afterEach(async () => {
  await servers?.close()
  servers = undefined
  if (dataDir) await rm(dataDir, { recursive: true, force: true, maxRetries: 3 })
  dataDir = undefined
})

const browser = name => client(servers.origins[name])
const wallet = name => client(servers.origins[name], { wallet: true })
const exchange = (site, requestId) => site.post('exchange', { requestId })
const finish = (site, requestId, finishCode) => site.post('finish', { requestId, finishCode })

async function approve(order, { proof }) {
  const reply = ok(await order.phone.post('approve', { proof }))
  assert.ok(typeof reply.finishCode === 'string' && /^\d{8}$/.test(reply.finishCode),
    'Wallet approval must include an eight-digit finish code')
  return reply
}

async function needsCode(site, requestId) {
  const reply = ok(await exchange(site, requestId))
  assert.deepEqual(Object.keys(reply).sort(), ['ok', 'status'])
  assert.equal(reply.status, 'finishRequired')
  await locked(site)
}

async function challenge(site, phone, sku, path) {
  const published = ok(await site.post(path, { sku })).challenge
  const { requestId } = published
  const current = ok(await phone.post('challenge', { requestId })).challenge
  assert.deepEqual(current, published)
  assert.equal(current.origin, site.origin)
  assert.equal(current.sku, sku)
  assert.equal(current.network, 'sandbox')
  assert.equal(current.expiresAt, now + 120_000)
  assert.match(current.matchCode, /^\d{3} \d{3}$/)
  assert.equal(current.purpose, path === 'checkout' ? 'enroll' : 'restore')
  assert.equal(Object.hasOwn(current, 'orderId'), path === 'checkout')
  const fields = ['v', 'purpose', 'origin', 'requestId', 'matchCode', 'sku', 'title',
    'amountZat', 'durationDays', 'network', 'expiresAt']
  if (path === 'checkout') fields.push('orderId')
  assert.deepEqual(Object.keys(current).sort(), fields.sort())
  return current
}

async function enroll(name) {
  const site = browser(name)
  const phone = wallet(name)
  const key = newHolder()
  const sku = offer[name]
  const checkout = await challenge(site, phone, sku, 'checkout')
  const { requestId, orderId } = checkout
  const proof = key.prove(checkout, { publicKey: key.publicKey })
  const { invoice } = ok(await phone.post('enroll', { proof }))
  assert.equal(invoice.orderId, orderId)
  assert.equal(invoice.origin, site.origin)
  assert.equal(invoice.amountZat, name === 'folio' ? '125000' : '200000')
  assert.deepEqual(invoice.publicKey, key.publicKey)
  assert.equal(ok(await exchange(site, requestId)).status, 'pending')
  return { site, phone, key, sku, checkout, requestId, orderId, invoice, proof, name }
}

async function purchase(name) {
  const saved = await enroll(name)
  const { site, requestId } = saved
  assert.equal(ok(await site.post('simulate', { requestId })).status, 'paid')
  assert.equal(ok(await exchange(site, requestId)).status, 'paid')
  return saved
}

async function access(saved, site = browser(saved.name)) {
  const { phone, sku, key, orderId } = saved
  const request = await challenge(site, phone, sku, 'requests')
  const proof = key.prove(request, { orderId })
  return { site, request, requestId: request.requestId, proof }
}

async function restore(saved) {
  const request = await access(saved)
  const { site, requestId } = request
  const { sessionId, finishCode } = await approve(saved, request)
  await needsCode(site, requestId)
  const result = ok(await finish(site, requestId, finishCode))
  assert.equal(result.status, 'granted')
  assert.equal(result.session.sku, saved.sku)
  assert.equal(result.session.sessionEndsAt,
    Math.min(now + 900_000, result.session.entitlementEndsAt ?? Infinity))
  return { site, requestId, sessionId, session: result.session }
}

async function status(saved) {
  const { phone, key, orderId } = saved
  const { challenge } = ok(await phone.post('status-request', { orderId }))
  return ok(await phone.post('status', { proof: key.prove(challenge) }))
}

async function locked(site, path = '/content') {
  const reply = await site.send(path)
  assert.ok([401, 403].includes(reply.status), `Expected protected ${path}, got ${reply.status}`)
}

test('Fieldwork requires explicit approval after payment and reopens only in the chosen browser', async () => {
  const order = await purchase('fieldwork')
  await locked(order.site)
  await locked(order.site, '/content?track=summit-bells')
  const original = await access(order, order.site)
  const { phone, orderId } = order
  const initial = await approve(order, original)
  await needsCode(order.site, original.requestId)
  assert.equal(ok(await finish(order.site, original.requestId, initial.finishCode)).status, 'granted')
  const next = browser('fieldwork')
  await locked(next)
  const { proof, requestId } = await access(order, next)
  const { sessionId, finishCode } = await approve(order, { proof })
  denied(await exchange(browser('fieldwork'), requestId))
  await needsCode(next, requestId)
  const grant = ok(await finish(next, requestId, finishCode))
  assert.equal(grant.session.entitlementEndsAt, null)
  const pack = await next.send('/content')
  assert.equal(pack.status, 200)
  assert.equal(pack.bytes.subarray(0, 4).toString('hex'), '504b0304')
  assert.ok(pack.bytes.equals(await resource('fieldwork/private/alpine-echoes.zip')))
  assert.match(pack.headers['cache-control'] ?? '', /no-store/)
  const partial = { headers: { range: 'bytes=0-43' } }
  const wave = await next.send('/content?track=summit-bells', partial)
  assert.equal(wave.status, 206)
  assert.equal(wave.bytes.length, 44)
  assert.equal(wave.bytes.subarray(8, 12).toString(), 'WAVE')
  const close = ok(await phone.post('close-request', { orderId, sessionId })).challenge
  denied(await phone.post('close', { proof: newHolder().prove(close) }))
  ok(await phone.post('close', { proof: order.key.prove(close) }))
  await locked(next)
  await locked(next, '/content?track=summit-bells')
  assert.ok([401, 403].includes((await next.send('/content?track=summit-bells', partial)).status))
  denied(await exchange(next, requestId))
  assert.equal(ok(await order.site.post('session', { sku: order.sku })).session.sku, order.sku)
})

test('Folio preserves the original term across a restart, duplicate receipt, rollback and final read', async () => {
  const order = await enroll('folio')
  await locked(order.site)
  const { invoice, orderId } = order
  const receipt = {
    orderId, network: 'sandbox', receiver: invoice.receiver, amountZat: invoice.amountZat,
    pool: 'orchard', txid: 'ab'.repeat(32), outputIndex: 1, blockHeight: 500,
    blockHash: 'cd'.repeat(32), tipHeight: 502, synced: true, removed: false
  }
  const observe = event => servers.issuers.folio.observe(event)
  denied(await observe({ ...receipt, synced: false }))
  assert.equal(ok(await observe({ ...receipt, tipHeight: 501 })).status, 'pending')
  assert.equal((await status(order)).status, 'pending')
  assert.equal(ok(await observe(receipt)).status, 'confirmed')
  const end = now + 30 * day
  await servers.close()
  servers = undefined
  now += 22 * day
  servers = await start()
  assert.equal(ok(await observe(receipt)).status, 'duplicate')
  assert.equal((await status(order)).entitlementEndsAt, end)
  const first = await restore(order)
  assert.equal(first.session.entitlementEndsAt - now, 8 * day)
  const article = await first.site.send('/content')
  assert.equal(article.status, 200)
  assert.ok(article.bytes.equals(await resource('folio/private/article.html')))
  assert.match(article.headers['content-type'] ?? '', /^text\/html/)
  assert.match(article.headers['cache-control'] ?? '', /no-store/)
  assert.equal(ok(await observe({ ...receipt, removed: true })).status, 'suspended')
  await locked(first.site)
  assert.equal((await status(order)).status, 'suspended')
  ok(await observe({ ...receipt, blockHash: 'ee'.repeat(32) }))
  await locked(first.site)
  assert.equal((await restore(order)).session.entitlementEndsAt, end)
  now = end - 1
  const last = await restore(order)
  assert.equal(last.session.sessionEndsAt, end)
  now = end
  await locked(last.site)
  assert.equal((await status(order)).status, 'ended')
  const { proof } = await access(order)
  denied(await order.phone.post('approve', { proof }), 'ended')
})

test('A valid registration is idempotent and an unpaid or unrelated order cannot grant access', async () => {
  const a = await enroll('fieldwork')
  const b = await purchase('fieldwork')
  assert.deepEqual(ok(await a.phone.post('enroll', { proof: a.proof })).invoice, a.invoice)
  const unbound = newHolder()
  const other = unbound.prove(a.checkout, { publicKey: unbound.publicKey })
  denied(await a.phone.post('enroll', { proof: other }))
  denied(await browser('fieldwork').post('simulate', { requestId: a.requestId }))
  const pending = await access(a)
  denied(await a.phone.post('approve', { proof: pending.proof }), 'pending')
  denied(await exchange(pending.site, pending.requestId), 'denied')
  const wrong = await access(b)
  denied(await a.phone.post('approve', {
    proof: a.key.prove(wrong.request, { orderId: b.orderId })
  }), 'denied')
  await locked(wrong.site)
  assert.equal((await status(a)).status, 'pending')
})

test('An order reference alone reveals no status and a signed lookup is single-use', async () => {
  const { phone, orderId, key } = await purchase('folio')
  const query = async id => ok(await phone.post('status-request', { orderId: id })).challenge
  const real = await query(orderId)
  const unknown = await query('a'.repeat(orderId.length))
  assert.deepEqual(Object.keys(real).sort(), ['expiresAt', 'orderId', 'origin', 'purpose', 'requestId', 'v'])
  assert.deepEqual(Object.keys(unknown).sort(), Object.keys(real).sort())
  const wrong = newHolder()
  for (const request of [real, unknown]) {
    denied(await phone.post('status', { proof: wrong.prove(request) }), 'denied')
  }
  const proof = key.prove(real)
  assert.equal(ok(await phone.post('status', { proof })).status, 'active')
  denied(await phone.post('status', { proof }), 'replay')
})

test('Proof, cookie and item cannot cross storefronts. Modified approvals never grant access', async () => {
  const a = await purchase('fieldwork')
  const b = await purchase('folio')
  const fieldwork = await restore(a)
  const reading = await access(b)
  denied(await a.phone.post('approve', { proof: reading.proof }))
  denied(await browser('fieldwork').post('requests', { sku: b.sku }))
  denied(await browser('folio').post('session', { sku: b.sku }, { cookie: fieldwork.site.cookie() }))
  const { request, proof } = reading
  const parts = proof.split('.')
  const sig = Buffer.from(parts[2], 'base64url')
  sig[0] ^= 1
  parts[2] = sig.toString('base64url')
  for (const invalid of [
    parts.join('.'),
    b.key.prove(request, { orderId: b.orderId, origin: a.site.origin }),
    b.key.prove(request, { orderId: b.orderId, amountZat: '1' }),
    b.key.prove(request, { orderId: b.orderId, unknown: true }),
    b.key.prove(request, { orderId: a.orderId }),
    b.proof
  ]) denied(await b.phone.post('approve', { proof: invalid }))
  await locked(reading.site)
  const { finishCode } = await approve(b, reading)
  assert.equal(ok(await finish(reading.site, reading.requestId, finishCode)).status, 'granted')
})

test('Concurrent approvals, lost finish reply, retry limit and fixed session deadline', async () => {
  const order = await purchase('folio')
  const { site, proof, requestId } = await access(order)
  const submit = () => order.phone.post('approve', { proof })
  const replies = await Promise.all([submit(), submit()])
  assert.equal(replies.filter(r => r.ok).length, 1)
  denied(replies.find(r => !r.ok), 'replay')
  const { finishCode } = replies.find(r => r.ok)
  await needsCode(site, requestId)
  const oldCookie = site.cookie()
  const grant = ok(await finish(site, requestId, finishCode))
  assert.equal(grant.status, 'granted')
  now += 30_000
  // The response (including Set-Cookie) was lost. The original flow cookie can recover the same grant.
  const replay = browser('folio')
  const repeat = ok(await replay.post('exchange', { requestId }, { cookie: oldCookie }))
  assert.deepEqual(repeat, grant)
  assert.ok(replay.cookie() && site.cookie().split('; ').includes(replay.cookie()),
    'Exchange must reissue the same session cookie')
  assert.equal(ok(await replay.post('session', { sku: order.sku })).session.sessionEndsAt, grant.session.sessionEndsAt)
  now += 90_000
  denied(await exchange(site, requestId))
  ok(await site.post('session', { sku: order.sku }))
  now = grant.session.sessionEndsAt
  await locked(site)
  await locked(replay)
})

test('A withheld code keeps the original browser locked and a forwarded code cannot open another browser', async () => {
  const order = await purchase('fieldwork')
  const request = await access(order)
  const { site, requestId } = request
  const { finishCode } = await approve(order, request)
  denied(await order.phone.post('challenge', { requestId }), 'replay')
  const other = browser('fieldwork')
  for (let i = 0; i < 3; i++) {
    denied(await finish(other, requestId, finishCode), 'denied')
    await needsCode(site, requestId)
  }
  await locked(other)
  denied(await site.post('session', { sku: order.sku }), 'locked')
  const grant = ok(await finish(site, requestId, finishCode))
  assert.equal(grant.status, 'granted')
  denied(await finish(site, requestId, finishCode))
  denied(await finish(other, requestId, finishCode))
  assert.deepEqual(ok(await exchange(site, requestId)), grant)
  await locked(other)
})

test('A server restart preserves a pending finish, its original deadline and its attempt counter', async () => {
  const order = await purchase('folio')
  const first = await access(order)
  const second = await access(order)
  const late = await access(order)
  const valid = await approve(order, first)
  const limited = await approve(order, second)
  const expired = await approve(order, late)
  const wrong = limited.finishCode === '00000000' ? '00000001' : '00000000'
  denied(await finish(second.site, second.requestId, wrong), 'invalidCode')
  await servers.close()
  servers = undefined
  now += 119_000
  servers = await start()
  await needsCode(first.site, first.requestId)
  const result = ok(await finish(first.site, first.requestId, valid.finishCode))
  assert.equal(result.status, 'granted')
  assert.equal(result.session.sessionEndsAt, now + 900_000)
  denied(await finish(second.site, second.requestId, wrong), 'invalidCode')
  denied(await finish(second.site, second.requestId, wrong), 'attemptsExceeded')
  denied(await finish(second.site, second.requestId, limited.finishCode))
  now += 1_000
  denied(await finish(late.site, late.requestId, expired.finishCode), 'expired')
  await locked(second.site)
  await locked(late.site)
  assert.equal((await first.site.send('/content')).status, 200)
})

test('Three incorrect entries exhaust this request without ending the purchase', async () => {
  const order = await purchase('folio')
  const attempt = await access(order)
  const { site, requestId } = attempt
  const { finishCode } = await approve(order, attempt)
  const incorrect = finishCode === '00000000' ? '00000001' : '00000000'
  for (const error of ['invalidCode', 'invalidCode', 'attemptsExceeded']) {
    denied(await finish(site, requestId, incorrect), error)
    await locked(site)
  }
  denied(await finish(site, requestId, finishCode))
  denied(await exchange(site, requestId))
  assert.equal((await status(order)).status, 'active')
  assert.equal((await restore(order)).session.sku, order.sku)
})

test('A late finish cannot survive cancellation, expiry, wallet closure or a superseding request', async () => {
  const order = await purchase('folio')
  for (const stop of ['cancel', 'expire', 'close', 'replace', 'logout']) {
    const attempt = await access(order)
    const { site, requestId } = attempt
    const { finishCode, sessionId } = await approve(order, attempt)
    await needsCode(site, requestId)
    if (stop === 'expire') now += 120_000
    if (stop === 'cancel') ok(await site.post('cancel', { requestId }))
    if (stop === 'replace') await access(order, site)
    if (stop === 'logout') ok(await site.post('logout', { sku: order.sku }))
    if (stop === 'close') {
      const { challenge } = ok(await order.phone.post('close-request', { orderId: order.orderId, sessionId }))
      ok(await order.phone.post('close', { proof: order.key.prove(challenge) }))
    }
    denied(await finish(site, requestId, finishCode), stop === 'expire' ? 'expired' : undefined)
    denied(await exchange(site, requestId))
    await locked(site)
  }
  assert.equal((await status(order)).status, 'active')
})

test('A completed finish followed by a cancellation cannot be replayed to regain access', async () => {
  const order = await purchase('fieldwork')
  const attempt = await access(order)
  const { site, requestId } = attempt
  const { finishCode } = await approve(order, attempt)
  const attempts = await Promise.all([finish(site, requestId, finishCode), finish(site, requestId, finishCode)])
  assert.equal(attempts.filter(reply => reply.ok && reply.status === 'granted').length, 1)
  denied(attempts.find(reply => !reply.ok))
  ok(await site.post('cancel', { requestId }))
  denied(await exchange(site, requestId))
  denied(await finish(site, requestId, finishCode))
  await locked(site)
})

test('Cancellation, refusal, expired attempt and logout leave the paid order recoverable', async () => {
  const order = await purchase('folio')
  for (const reason of ['decline', 'cancel', 'expired']) {
    const { site, proof, requestId } = await access(order)
    if (reason === 'expired') now += 120_000
    else ok(await (reason === 'decline' ? order.phone : site).post(reason, { requestId }))
    denied(await order.phone.post('approve', { proof }), reason === 'expired' ? 'expired' : undefined)
    denied(await exchange(site, requestId))
    await locked(site)
  }
  const { site, requestId } = await restore(order)
  ok(await site.post('logout', { sku: order.sku }))
  denied(await exchange(site, requestId))
  await locked(site)
  assert.equal((await status(order)).status, 'active')
})

for (const state of ['refund', 'revoked']) {
  test(`${state} takes effect between approval and delivery and after a previous grant`, async () => {
    const order = await purchase('folio')
    const first = await restore(order)
    const second = await access(order)
    const { finishCode } = await approve(order, second)
    await needsCode(second.site, second.requestId)
    await servers.issuers.folio.setStatus(order.orderId, state)
    assert.equal((await status(order)).status, state)
    denied(await finish(second.site, second.requestId, finishCode), 'denied')
    denied(await exchange(second.site, second.requestId), 'denied')
    await locked(first.site)
    await locked(second.site)
    const third = await access(order)
    denied(await order.phone.post('approve', { proof: third.proof }), state)
  })
}

test('Sandbox wallet WebCrypto signer interoperates with the issuer and origin checks', async () => {
  const site = browser('folio')
  const phone = wallet('folio')
  const sku = offer.folio
  const origin = servers.origins.wallet
  denied(await site.post('checkout', { sku }, { origin }))
  denied(await site.post('requests', { sku }, { origin: servers.origins.fieldwork }))
  const { challenge: input } = ok(await site.post('checkout', { sku }))
  const { requestId } = input
  const res = await phone.send('/paid-once/v1/challenge', {
    method: 'OPTIONS', headers: { origin, 'access-control-request-method': 'POST',
      'access-control-request-headers': 'content-type' }
  })
  assert.equal(res.headers['access-control-allow-origin'], origin)
  denied(await phone.post('challenge', { requestId }, { origin: servers.origins.site }))
  const enrollment = ok(await phone.post('challenge', { requestId }, { origin })).challenge
  const keys = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify'])
  const { kty, crv, x, y } = await crypto.subtle.exportKey('jwk', keys.publicKey)
  const proof = await sign(keys.privateKey, { ...enrollment, publicKey: { kty, crv, x, y } })
  ok(await phone.post('enroll', { proof }, { origin }))
  ok(await site.post('simulate', { requestId }))
  const request = ok(await site.post('requests', { sku })).challenge
  const approval = await sign(keys.privateKey, { ...request, orderId: enrollment.orderId })
  const { finishCode } = ok(await phone.post('approve', { proof: approval }, { origin }))
  await needsCode(site, request.requestId)
  denied(await site.post('finish', { requestId: request.requestId, finishCode }, { origin }))
  assert.equal(ok(await finish(site, request.requestId, finishCode)).status, 'granted')
})

test('Testnet configuration refuses simulation, sandbox records and browser wallet calls offline', async () => {
  const saved = await purchase('folio')
  const { site, requestId, phone, sku, orderId } = saved
  await servers.close()
  servers = undefined
  const options = { mode: 'testnet', dataDir, ports, now: () => now }
  await assert.rejects(startServers(options), /observer/i)
  // This stub has no network client, addresses, receipts or key material.
  servers = await startServers({
    ...options,
    createObserver: async () => ({
      reserveReceiver: () => assert.fail('No invoice should be reserved in this test'),
      scan: async () => {}
    })
  })
  denied(await site.post('simulate', { requestId }), 'unsupported')
  const fresh = ok(await site.post('requests', { sku })).challenge
  assert.equal(fresh.network, 'testnet')
  denied(await phone.post('challenge', { requestId: fresh.requestId }, { origin: servers.origins.wallet }))
  denied(await phone.post('approve', { proof: saved.key.prove(fresh, { orderId }) }), 'denied')
  await locked(site)
})
