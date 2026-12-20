import { createServer } from 'node:http'
import { once } from 'node:events'
import { randomBytes } from 'node:crypto'
import { createIssuer } from '../packages/issuer/index.mjs'
import { client, newHolder, ok } from '../tests/http-client.mjs'

// Short-lived, independent merchant. The test clients each have their own cookie jar.
// Only this process simulates the payer, wallet and clock. No transaction is broadcast.
export async function exercise(service, offer, decision, { returnDay = 22, state = 'active' } = {}) {
  if (!['approve', 'decline', 'timeout'].includes(decision)) throw Error('Invalid wallet decision')
  if (!Number.isSafeInteger(returnDay) || returnDay < 0 || returnDay > 36500)
    throw Error('Invalid return day')
  if (!['active', 'pending', 'revoked', 'refund', 'legacy'].includes(state))
    throw Error('Invalid order state')
  const day = 86400000
  let now = Date.UTC(2026, 10, 28, 12)
  let issuer
  const server = createServer(async (req, res) => {
    try {
      if (!issuer) {
        res.writeHead(503)
        return res.end()
      }
      if (await issuer.handle(req, res)) return
      if (req.url !== '/resource' || req.method !== 'GET') {
        res.writeHead(404)
        return res.end()
      }
      const session = issuer.read(req, offer.sku)
      res.writeHead(session ? 200 : 403, { 'Cache-Control': 'no-store' })
      res.end(session ? 'Access granted' : 'Locked')
    } catch {
      res.destroy()
    }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    const origin = 'http://127.0.0.1:' + server.address().port
    issuer = createIssuer({
      origin,
      network: 'sandbox',
      dbPath: ':memory:',
      now: () => now,
      offers: [offer],
      reserveReceiver: () => 'sim_' + randomBytes(16).toString('hex'),
    })
    const store = client(origin),
      wallet = client(origin, { wallet: true }),
      key = newHolder()
    const sku = offer.sku
    const start = ok(await store.post('checkout', { sku })).challenge
    const { orderId, requestId } = start
    if (state === 'legacy') {
      // A checkout that never bound a key cannot produce a wallet proof.
      const browser = client(origin)
      const locked = await browser.send('/resource')
      return {
        ok: true,
        service,
        decision,
        before: 'locked',
        status: 'notEnrolled',
        access: null,
        daysLeft: null,
        deadlinePreserved: true,
        resourceStatus: locked.status,
      }
    }
    const proof = key.prove(start, { publicKey: key.publicKey })
    ok(await wallet.post('enroll', { proof }))
    if (state !== 'pending') ok(await store.post('simulate', { requestId }))

    async function authorize(browser, answer) {
      const issued = ok(await browser.post('requests', { sku })).challenge
      const { requestId } = issued
      const challenge = ok(await wallet.post('challenge', { requestId })).challenge
      if (
        challenge.origin !== origin ||
        challenge.sku !== sku ||
        challenge.matchCode !== issued.matchCode
      )
        throw Error('Request does not match')
      if (answer === 'decline') ok(await wallet.post('decline', { requestId }))
      else {
        if (answer === 'timeout') now = challenge.expiresAt
        const approval = await wallet.post('approve', { proof: key.prove(challenge, { orderId }) })
        if (!approval.ok) return approval
        // This controlled example plays both actors. An actual buyer reads this
        // value on the wallet and enters it on the original browser.
        const waiting = ok(await browser.post('exchange', { requestId }))
        if (waiting.status !== 'finishRequired' || (await browser.send('/resource')).status !== 403)
          throw Error('The browser opened before the finish step')
        return browser.post('finish', {requestId, finishCode: approval.finishCode})
      }
      return browser.post('exchange', { requestId })
    }
    const initial = state === 'pending' ? null : ok(await authorize(store, 'approve')).session
    if (initial) ok(await store.post('logout', { sku }))
    if (state === 'refund' || state === 'revoked') ok(issuer.setStatus(orderId, state))
    now += returnDay * day
    const fresh = client(origin)
    const before = (await fresh.post('session', { sku })).code
    const result = await authorize(fresh, decision)
    const status = result.status ?? result.code
    const resourceStatus = (await fresh.send('/resource')).status
    const check = ok(await wallet.post('status-request', { orderId })).challenge
    const current = ok(await wallet.post('status', { proof: key.prove(check) }))
    const ends = current.entitlementEndsAt
    return {
      ok: true,
      service,
      decision,
      before,
      status,
      access: result.ok ? (ends === null ? 'permanent' : 'timed') : null,
      daysLeft: result.ok && ends !== null ? Math.ceil((ends - now) / day) : null,
      deadlinePreserved: (initial?.entitlementEndsAt ?? null) === ends,
      resourceStatus,
    }
  } finally {
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
    issuer?.close()
  }
}
