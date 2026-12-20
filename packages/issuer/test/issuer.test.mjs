import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { generateKeyPairSync, randomBytes, sign } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createIssuer } from '../index.mjs'

const day = 86400000
const offer = { sku: 'atlas-pro', title: 'Atlas Pro', durationDays: 30, amountZat: '100000' }
const second = { ...offer, sku: 'atlas-pro-forever', durationDays: null }
const origin = 'https://store.example'
const walletOrigin = 'https://wallet.example'
const browser = () => new Map()
const encoded = s => Buffer.from(s).toString('base64url')

function keyPair() {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  const jwk = publicKey.export({ format: 'jwk' })
  const proof = (challenge, extra = {}, overrides = {}) => {
    const head = overrides.head ?? JSON.stringify({ alg: 'ES256', typ: 'paid-once-' + challenge.purpose + '+jws' })
    const data = overrides.data ?? JSON.stringify({ ...challenge, ...extra })
    const input = encoded(head) + '.' + encoded(data)
    return input + '.' + sign('sha256', Buffer.from(input),
      { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url')
  }
  return { jwk, proof }
}

function fixture(t, options = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'issuer-test-'))
  let now = Date.UTC(2026, 10, 28, 12)
  const base = {
    dbPath: join(dir, 'merchant.sqlite'), network: 'sandbox', origin, walletOrigin,
    offers: [offer, second], now: () => now,
    reserveReceiver: () => 'sim_' + randomBytes(16).toString('hex'), ...options
  }
  let issuer = createIssuer(base)
  t.after(() => {
    issuer.close()
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
  })

  function request(jar, extra = {}) {
    const cookie = jar && [...jar].map(([k,v]) => k + '=' + v).join('; ')
    return { host: 'store.example', 'content-type': 'application/json',
      ...(jar ? { origin, cookie } : {}), ...extra }
  }
  async function http(path, body, jar, headers) {
    const raw = typeof body === 'string' ? body : JSON.stringify(body)
    const req = Readable.from([Buffer.from(raw)])
    req.method = 'POST'
    req.url = '/paid-once/v1/' + path
    req.headers = request(jar, headers)
    const res = {
      headers: {},
      setHeader(k,v) { this.headers[k] = v },
      writeHead(status) { this.status = status },
      end(data) { this.body = JSON.parse(data) }
    }
    assert.equal(await issuer.handle(req, res), true)
    assert.equal(res.headers['Cache-Control'], 'private, no-store')
    for (const line of res.headers['Set-Cookie'] ?? []) {
      assert.ok(jar)
      assert.match(line, /^__Host-po_[^;]+; Path=\/; HttpOnly; SameSite=Strict; Max-Age=\d+; Secure$/)
      const [k,v] = line.split(';')[0].split('=')
      if (v) jar.set(k,v)
      else jar.delete(k)
    }
    return res
  }
  const post = async (...args) => (await http(...args)).body
  const start = async (jar, { sku } = offer, path = 'requests') => {
    const result = await post(path, { sku }, jar)
    assert.equal(result.ok, true, result.code)
    return result.challenge
  }
  async function enroll(product = offer) {
    const jar = browser()
    const c = await start(jar, product, 'checkout')
    const key = keyPair()
    const proof = key.proof(c, { publicKey: key.jwk })
    const response = await post('enroll', { proof })
    assert.equal(response.ok, true, response.code)
    const event = {
      orderId: c.orderId, receiver: response.invoice.receiver, network: base.network,
      pool: 'orchard', txid: randomBytes(32).toString('hex'), outputIndex: 0,
      amountZat: c.amountZat, blockHash: 'ad'.repeat(32), blockHeight: 20, tipHeight: 22, synced: true
    }
    return { jar, c, key, event, invoice: response.invoice, orderId: c.orderId }
  }
  async function authorize(saved, jar = browser(), product = offer) {
    const c = await start(jar, product)
    const proof = saved.key.proof(c, { orderId: saved.orderId })
    const approval = await post('approve', { proof })
    const exchange = (who = jar) => post('exchange', { requestId: c.requestId }, who)
    return { approval, jar, exchange, c, proof }
  }
  async function status(saved) {
    const { challenge } = await post('status-request', { orderId: saved.orderId })
    return post('status', { proof: saved.key.proof(challenge) })
  }
  return {
    post, http, start, enroll, authorize, status,
    observe: e => issuer.observe(e),
    setStatus: (order, status) => issuer.setStatus(order, status),
    read: (jar, sku = offer.sku) => issuer.read({ headers: request(jar) }, sku),
    resolve: (jar, sku = offer.sku, extra) => issuer.resolvePurchase({ headers: request(jar, extra) }, sku),
    restart: () => { issuer.close(); issuer = createIssuer(base) },
    open: overrides => createIssuer({ ...base, ...overrides }),
    now: () => now,
    advance: ms => { now += ms }
  }
}

test('Durable binding, two SKU policies and fixed session after an interrupted exchange', async t => {
  const f = fixture(t)
  const a = await f.enroll()
  const b = await f.enroll(second)
  assert.deepEqual((await f.status(a)).invoice, a.invoice)
  assert.equal(f.observe(a.event).status, 'confirmed')
  assert.equal(f.observe(b.event).status, 'confirmed')
  const deadline = f.now() + 30 * day
  f.advance(22 * day)
  const browserA = browser()
  assert.equal((await f.authorize(b, browserA)).approval.code, 'denied')
  const intent = await f.authorize(a, browserA)
  const oldCookies = new Map(browserA)
  const result = await intent.exchange()
  assert.equal(result.session.entitlementEndsAt, deadline)
  assert.equal(result.session.sessionEndsAt, f.now() + 900_000)
  assert.equal(f.read(browserA, second.sku), null)
  f.restart()
  f.advance(10_000)
  assert.deepEqual(await intent.exchange(oldCookies), result)
  assert.deepEqual([...oldCookies], [...browserA])
  const lifetime = await f.authorize(b, browserA, second)
  assert.equal((await lifetime.exchange()).session.entitlementEndsAt, null)
  assert.deepEqual(f.read(browserA), result.session)
  f.advance(110_000)
  assert.equal((await intent.exchange()).code, 'expired')
  assert.deepEqual(f.read(browserA), result.session)
  await f.post('logout', { sku: offer.sku }, browserA)
  assert.equal(f.read(oldCookies), null)
  assert.equal(f.read(browserA, second.sku).entitlementEndsAt, null)
  assert.throws(() => f.open({ network: 'testnet' }), /cannot change/)
  assert.throws(() => f.open({ origin: 'https://another.example' }), /cannot change/)
})

test('Receipts require fresh data, exact output and sufficient chain depth. Reorgs preserve term', async t => {
  const f = fixture(t)
  const { event, ...saved } = await f.enroll()
  for (const change of [
    { network: 'testnet' }, { outputIndex: -1 }, { txid: 'address' }, { amountZat: 100000 },
    { synced: false }, { tipHeight: 19 }, { receiver: 'x' }, { orderId: 'missing' }, { pool: 'transparent' }
  ]) assert.equal(f.observe({ ...event, ...change }).ok, false)
  assert.equal(f.observe({ ...event, amountZat: '12', outputIndex: 3 }).code, 'wrongAmount')
  assert.equal(f.observe({ ...event, tipHeight: 21 }).status, 'pending')
  assert.equal((await f.status(saved)).status, 'pending')
  f.advance(31 * 60_000)
  assert.equal(f.observe(event).status, 'confirmed')
  const deadline = f.now() + 30 * day
  const { jar, exchange } = await f.authorize(saved)
  assert.equal((await exchange()).status, 'granted')
  assert.equal(f.observe(event).status, 'duplicate')
  assert.equal(f.observe({ ...event, removed: true }).status, 'suspended')
  assert.equal(f.read(jar), null)
  assert.equal((await exchange()).code, 'denied')
  f.advance(day)
  const replacement = { ...event, blockHash: 'ab'.repeat(32) }
  assert.equal(f.observe(replacement).status, 'confirmed')
  assert.equal(f.observe({ ...event, removed: true }).code, 'unknownBlock')
  assert.equal((await f.status(saved)).entitlementEndsAt, deadline)
  assert.equal(f.read(jar), null)
  assert.equal(f.setStatus(saved.orderId, 'refund').ok, true)
  f.observe({ ...replacement, removed: true })
  f.observe(replacement)
  assert.equal((await f.status(saved)).status, 'refund')
})

test('Testnet has no simulation endpoint and refuses a new late receipt', async t => {
  // Marker stands in for the trusted receiver adapter. No Zcash I/O.
  const f = fixture(t, { network: 'testnet', reserveReceiver: () => 'utest1' + 'x'.repeat(60) })
  const saved = await f.enroll()
  const { c, jar } = saved
  assert.equal((await f.http('simulate', { requestId: c.requestId }, jar)).status, 404)
  assert.equal((await f.http('challenge', { requestId: c.requestId }, null, { origin: walletOrigin })).status, 403)
  f.advance(30 * 60_000)
  assert.equal(f.observe(saved.event).code, 'latePayment')
  assert.equal((await f.status(saved)).status, 'pending')
})

test('Exact payloads, unique JSON keys, operation-specific signatures and identity checks', async t => {
  const f = fixture(t)
  const { c, key, invoice } = await f.enroll()
  const signed = extra => key.proof(c, { publicKey: key.jwk }, extra)
  const nested = JSON.stringify({ ...c, publicKey: key.jwk })
    .replace('"crv":', '"crv":"P-256","\\u0063rv":')
  const malformed = [
    signed({ data: nested }),
    signed({ head:'{"alg":"ES256","typ":"paid-once-close+jws"}' }),
    signed({ head:'{"alg":"ES256","typ":"paid-once-enroll+jws","kid":"foreign"}' }),
    signed({ head:'{"alg":"ES256","typ":"paid-once-enroll+jws","alg":"ES256"}' }),
    key.proof(c, { publicKey: { ...key.jwk, d: 'unwanted' } }),
    key.proof(c, { publicKey: key.jwk, amountZat: '0' }),
    key.proof(c, { publicKey: key.jwk, requestId: 1 }),
    key.proof(c, { publicKey: keyPair().jwk }),
    'abc', 'abc.d.e', signed({}) + '='
  ]
  for (const proof of malformed) {
    assert.deepEqual(await f.post('enroll', { proof }), { ok:false, code:'denied' })
  }
  assert.deepEqual((await f.post('enroll', { proof: signed({}) })).invoice, invoice)
  const newOrder = await f.start(browser(), offer, 'checkout')
  assert.equal((await f.post('enroll', { proof: key.proof(newOrder, { publicKey: key.jwk }) })).code, 'denied')
  f.advance(120_000)
  assert.equal((await f.post('enroll', { proof: signed({}) })).code, 'expired')
})

test('Close requires the exact holder, order and session, even before exchange', async t => {
  const f = fixture(t)
  const a = await f.enroll()
  const b = await f.enroll()
  f.observe(a.event)
  f.observe(b.event)
  const { approval, exchange } = await f.authorize(a)
  async function close(saved) {
    const { challenge } = await f.post('close-request', { orderId: saved.orderId, sessionId: approval.sessionId })
    const proof = saved.key.proof(challenge)
    return () => f.post('close', { proof })
  }
  assert.equal((await (await close(b))()).code, 'denied')
  const finish = await close(a)
  assert.equal((await finish()).ok, true)
  assert.equal((await finish()).code, 'replay')
  assert.equal((await exchange()).code, 'denied')
  const fresh = await f.authorize(a)
  assert.equal((await fresh.exchange()).status, 'granted')
  f.setStatus(a.orderId, 'revoked')
  assert.equal(f.read(fresh.jar), null)
  assert.equal((await fresh.exchange()).code, 'denied')
  assert.equal(f.setStatus(a.orderId, 'active').ok, false)
})

test('Strict HTTP envelope, untrusted origins and opaque challenge responses', async t => {
  const f = fixture(t)
  const data = { sku: offer.sku }
  const jar = browser()
  assert.equal((await f.http('requests', data, null)).status, 403)
  assert.equal((await f.http('requests', data, jar, { host: 'elsewhere.example' })).status, 403)
  assert.equal((await f.http('requests', data, jar, { origin: 'null' })).status, 403)
  assert.equal((await f.http('requests', data, jar, { origin: walletOrigin })).status, 403)
  for (const body of ['{"sku":"x","sku":"atlas-pro"}', '{"sku":"x","value":1}', 'x'.repeat(17000), '[]', 'not-json'])
    assert.equal((await f.http('requests', body, jar)).status, 400)
  const c = await f.start(jar)
  const visible = await f.http('challenge', { requestId:c.requestId }, null, { origin: walletOrigin })
  assert.equal(visible.headers['Access-Control-Allow-Origin'], walletOrigin)
  assert.deepEqual(visible.body.challenge, c)
  assert.equal((await f.http('challenge', { requestId:c.requestId }, jar)).status, 403)
  const empty = await f.post('status-request', { orderId: 'unknown' })
  assert.equal(empty.ok, true)
  assert.equal((await f.post('status', { proof: keyPair().proof(empty.challenge) })).code, 'denied')
  await f.start(jar)
  assert.equal((await f.post('challenge', { requestId: c.requestId })).code, 'denied')
})

test('Unique assignments and origin-local output IDs prevent a second grant', async t => {
  const f = fixture(t)
  const a = await f.enroll()
  const b = await f.enroll()
  const event = { ...a.event, pool:'ironwood' }
  assert.equal(f.observe(event).status, 'confirmed')
  assert.equal(f.observe({ ...event, orderId:b.orderId, receiver:b.invoice.receiver }).code, 'receiptUsed')
  assert.equal(f.observe({ ...event, outputIndex:1 }).code, 'alreadySettled')
  assert.equal((await f.status(b)).status, 'pending')
})

test('A logout racing a lost exchange reply revokes the token that may still arrive', async t => {
  const f = fixture(t)
  const a = await f.enroll()
  f.observe(a.event)
  const { jar, exchange } = await f.authorize(a)
  const beforeReply = new Map(jar)
  assert.equal((await exchange()).status, 'granted')
  assert.ok(f.read(jar))
  await f.post('logout', { sku: offer.sku }, beforeReply)
  assert.equal(f.read(jar), null)
  assert.equal((await exchange()).code, 'denied')
})

test('Cancelling while the exchange response is in flight also closes a committed session', async t => {
  const f = fixture(t)
  const order = await f.enroll()
  f.observe(order.event)
  const other = await f.authorize(order)
  await other.exchange()
  for (const cancelFirst of [true,false]) {
    const current = await f.authorize(order)
    const request = { requestId: current.c.requestId }
    const beforeReply = new Map(current.jar)
    if (!cancelFirst) {
      assert.equal((await current.exchange()).status, 'granted')
      assert.ok(f.read(current.jar))
    }
    assert.equal((await f.post('cancel', request, other.jar)).code, 'denied')
    assert.equal((await f.post('cancel', request, beforeReply)).ok, true)
    assert.equal((await f.post('cancel', request, beforeReply)).ok, true)
    f.restart()
    assert.equal((await current.exchange()).code, 'declined')
    assert.equal(f.read(current.jar), null)
    assert.ok(f.read(other.jar))
  }
})

test('Private fulfillment selects the exact order when buyers hold the same SKU', async t => {
  const f = fixture(t)
  const a = await f.enroll()
  const b = await f.enroll()
  f.observe(a.event)
  f.observe(b.event)
  const bundle = new Map([[a.orderId, 'first license'], [b.orderId, 'second license']])
  const first = await f.authorize(a)
  const secondBuyer = await f.authorize(b)
  assert.equal(f.resolve(first.jar), null)
  for (const [attempt, saved, value] of [[first, a, 'first license'], [secondBuyer, b, 'second license']]) {
    const grant = await attempt.exchange()
    const internal = f.resolve(attempt.jar)
    assert.deepEqual(internal, { orderId: saved.orderId, session: grant.session })
    assert.equal(bundle.get(internal.orderId), value)
    assert.equal(f.resolve(attempt.jar, second.sku), null)
    assert.equal(f.resolve(attempt.jar, offer.sku, { host: 'other.example' }), null)
    const visible = await f.http('session', { sku: offer.sku }, attempt.jar)
    assert.deepEqual(visible.body, { ok:true, session:f.read(attempt.jar) })
    assert.deepEqual(Object.keys(grant.session).sort(), ['entitlementEndsAt','sessionEndsAt','sku','title'])
    const exposed = JSON.stringify([grant, visible.body, visible.headers, [...attempt.jar], f.read(attempt.jar)])
    for (const secret of [a.orderId,b.orderId]) assert.ok(!exposed.includes(secret))
  }
  f.restart()
  assert.equal(f.resolve(first.jar).orderId, a.orderId)
  f.setStatus(a.orderId, 'revoked')
  assert.equal(f.resolve(first.jar), null)
  assert.equal(f.resolve(secondBuyer.jar).orderId, b.orderId)
  f.advance(900_000)
  assert.equal(f.resolve(secondBuyer.jar), null)
  f.advance(30 * day - 900_001)
  const last = await f.authorize(b)
  await last.exchange()
  assert.equal(f.resolve(last.jar).orderId, b.orderId)
  f.advance(1)
  assert.equal(f.resolve(last.jar), null)
})
