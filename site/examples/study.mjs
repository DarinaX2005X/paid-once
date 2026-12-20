// Offline model only. Object identity stands in for authenticated actors.
// No wallet, payment, real credentials, transport or cryptography is implemented.
export const REQUEST_MS = 120_000
export const SESSION_MS = 900_000

const proofs = new WeakMap()
const holders = new WeakSet()
let serial = 0
const pass = (code, fields) => ({ ok: true, code, ...fields })
const fail = (code) => ({ ok: false, code })

export function createHolder() {
  const identity = Object.freeze({})
  holders.add(identity)
  return {
    identity,
    prove(request, orderId) {
      const proof = Object.freeze({ request, orderId })
      proofs.set(proof, identity)
      return proof
    },
  }
}

export function createIssuer(adapter, now = Date.now) {
  const orders = new Map()
  const receipts = new Map()
  const requests = new Map()
  const latest = new Map()
  const sessions = new Map()

  function invalidate(browser) {
    const previous = latest.get(browser)
    if (previous) previous.state = 'closed'
    latest.delete(browser)
  }

  function current(order, at) {
    if (order.status !== 'active') return fail(order.status)
    if (order.expiresAt !== null && at >= order.expiresAt) return fail('ended')
    return pass('active')
  }

  function read(browser) {
    const session = sessions.get(browser)
    if (!session) return fail('locked')
    const at = now()
    const verdict = current(session.order, at)
    if (!verdict.ok) return verdict
    if (at >= session.until) return fail('sessionExpired')
    const expiresAt = session.order.expiresAt
    return pass('granted', {
      access: adapter.fulfill({ expiresAt, now: at }),
      expiresAt,
      sessionUntil: session.until,
    })
  }

  return {
    enroll(orderId, identity) {
      if (!orderId || !holders.has(identity)) return fail('missingKey')
      if (orders.get(orderId)?.identity === identity) return pass('enrolled')
      if (orders.has(orderId)) return fail('alreadyBound')
      orders.set(orderId, { identity, status: 'pending', expiresAt: null })
      return pass('enrolled')
    },

    // Trusted merchant observer only. A receipt string labels a matched fixture.
    observe(orderId, receiptId) {
      const order = orders.get(orderId)
      if (!order || !receiptId) return fail('unmatched')
      if (receipts.has(receiptId)) {
        if (receipts.get(receiptId) !== order) return fail('receiptUsed')
        return pass('duplicate', { expiresAt: order.expiresAt })
      }
      if (order.status !== 'pending') return fail('alreadySettled')
      receipts.set(receiptId, order)
      order.status = 'active'
      order.expiresAt = adapter.expiresAt(now())
      return pass('confirmed', { expiresAt: order.expiresAt })
    },

    setStatus(orderId, status) {
      const order = orders.get(orderId)
      if (order?.status !== 'active' || !['refund', 'revoked'].includes(status))
        return fail('invalidChange')
      order.status = status
      return pass(status)
    },

    // The browser has no purchase identifier. The wallet selects a matching order.
    request(browser) {
      if (!browser || typeof browser !== 'object') throw new TypeError('Browser fixture required')
      const id = ++serial
      const digits = String(100000 + ((282409 + 73429 * (id - 1)) % 900000))
      const request = Object.freeze({
        origin: adapter.origin,
        sku: adapter.sku,
        requestId: 'request-' + id,
        matchCode: digits.slice(0, 3) + ' ' + digits.slice(3),
        expiresAt: now() + REQUEST_MS,
      })
      invalidate(browser)
      const row = { request, browser, state: 'open' }
      latest.set(browser, row)
      requests.set(request.requestId, row)
      return request
    },

    cancel(requestId, browser) {
      const row = requests.get(requestId)
      if (!row || browser !== row.browser) return fail('wrongBrowser')
      if (!['open', 'approved'].includes(row.state)) return fail('replay')
      row.finishCode = null
      row.state = 'closed'
      return fail('declined')
    },

    accept(proof) {
      if (!proofs.has(proof)) return fail('invalidProof')
      const { request, orderId } = proof
      if (request?.origin !== adapter.origin) return fail('wrongIssuer')
      const row = requests.get(request.requestId)
      if (row?.request !== request) return fail('invalidProof')
      if (row.state !== 'open') return fail('replay')
      const at = now()
      if (at >= request.expiresAt) return fail('expired')
      const order = orders.get(orderId)
      if (!order || order.identity !== proofs.get(proof)) return fail('missingKey')
      row.state = 'closed'
      const verdict = current(order, at)
      if (!verdict.ok) return verdict
      row.order = order
      row.state = 'approved'
      // Only the simulated wallet receives this field. Never add it to request().
      row.finishCode = String(crypto.getRandomValues(new Uint32Array(1))[0] % 100000000).padStart(8, '0')
      row.attempts = 3
      return pass('approved', { finishCode: row.finishCode })
    },

    claim(requestId, browser, input) {
      const row = requests.get(requestId)
      if (!row || browser !== row.browser) return fail('wrongBrowser')
      if (row.state === 'claimed') {
        if (input !== undefined) return fail('replay')
        if (sessions.get(browser)?.requestId !== requestId) return fail('replay')
        if (now() >= row.request.expiresAt) return fail('expired')
        return read(browser)
      }
      if (row.state !== 'approved') return fail('locked')
      const at = now()
      if (at >= row.request.expiresAt) return fail('expired')
      const verdict = current(row.order, at)
      if (!verdict.ok) return verdict
      if (input === undefined) return fail('finishRequired')
      const entered = typeof input === 'string' ? input.replace(/\s/g, '') : ''
      if (entered !== row.finishCode) {
        if (--row.attempts > 0) return { ...fail('invalidCode'), attemptsLeft: row.attempts }
        row.state = 'closed'
        row.finishCode = null
        return fail('attemptsExceeded')
      }
      row.finishCode = null
      row.state = 'claimed'
      const until = Math.min(at + SESSION_MS, row.order.expiresAt ?? Infinity)
      sessions.set(browser, { requestId, order: row.order, until })
      return read(browser)
    },

    endSession(browser) {
      invalidate(browser)
      sessions.delete(browser)
      return pass('signedOut')
    },

    read,
  }
}
