import { randomBytes, randomInt, createHmac, timingSafeEqual } from 'node:crypto'
import { openStore } from './database.mjs'
import { handler, cookieJar, hash, validateOrigin } from './http.mjs'
import { unpack } from './signatures.mjs'
import { state, validAmount, ok, fail, sandboxReceipt, processReceipt } from './payments.mjs'

const REQUEST = 120_000
const SESSION = 900_000
const INVOICE = 1_800_000
const id = () => randomBytes(24).toString('base64url')
const validId = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,96}$/.test(value)
const code = () => String(randomInt(1000000)).padStart(6, '0').replace(/^.../, '$& ')
const deny = () => fail('denied')

function catalog(offers) {
  if (!Array.isArray(offers) || !offers.length) throw new TypeError('An issuer needs offers')
  const result = new Map()
  for (const { sku, title, durationDays, amountZat } of offers) {
    if (!validId(sku) || result.has(sku) || !validAmount(amountZat) ||
        typeof title !== 'string' || !title.trim() || title.length > 120 || /[\x00-\x1f\x7f]/.test(title) ||
        (durationDays !== null && (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 36500)))
      throw new TypeError('Invalid or repeated offer')
    result.set(sku, { sku, title, durationDays, amountZat })
  }
  return result
}

const sessionInfo = (order, ends) => ({
  sku: order.sku, title: order.title, sessionEndsAt: ends, entitlementEndsAt: order.ends
})

export function createIssuer({
  dbPath, dbKey, origin, network, offers, reserveReceiver, now = Date.now, walletOrigin,
  requireFinishCode = true, finishKey = randomBytes(32)
}) {
  const { host } = validateOrigin(origin)
  if (walletOrigin) validateOrigin(walletOrigin)
  if (!['testnet', 'sandbox'].includes(network) || typeof reserveReceiver !== 'function' ||
      typeof now !== 'function' || typeof dbPath !== 'string' || !dbPath)
    throw new TypeError('Invalid issuer configuration')
  if (requireFinishCode !== true || !Buffer.isBuffer(finishKey) || finishKey.length !== 32)
    throw new TypeError('A mandatory finish step and a 32-byte finish key are required')
  const verificationKey = Buffer.from(finishKey)
  const keyId = createHmac('sha256', verificationKey).update('paid-once/finish-key/v1/' + origin).digest('base64url')
  const codeTag = (requestId, digits) => createHmac('sha256', verificationKey)
    .update('paid-once/finish/v1/' + requestId + '/' + digits).digest()
  const products = catalog(offers)
  const db = openStore(dbPath, origin, network, dbKey)
  const orderById = orderId => db.get('SELECT * FROM orders WHERE id=?', orderId)
  const mark = (requestId, value) => db.run('UPDATE requests SET state=? WHERE id=?', value, requestId)
  const invoice = order => ({
    orderId: order.id, sku: order.sku, origin, receiver: order.receiver,
    amountZat: order.amount, network, expiresAt: order.invoiceUntil, publicKey: JSON.parse(order.publicKey)
  })

  function time() {
    const t = now()
    if (!Number.isSafeInteger(t) || t < 0 || t > 8e15) throw new TypeError('Invalid issuer time')
    return t
  }

  function saveRequest(challenge, flow = null) {
    db.run(`INSERT INTO requests (id,body,flow,state,deadline,purgeAt)
      VALUES(?,?,?,'open',?,?)`, challenge.requestId, JSON.stringify(challenge),
      flow, challenge.expiresAt, challenge.expiresAt + INVOICE)
    return ok({ challenge })
  }

  function findRequest(requestId) {
    if (!validId(requestId)) return null
    const row = db.get('SELECT * FROM requests WHERE id=?', requestId)
    if (!row) return null
    // A verifier exists only after approval. Never include it in a signed
    // challenge or in a challenge fetched by a second caller.
    const { _finish, ...challenge } = JSON.parse(row.body)
    row.challenge = challenge
    row.finish = _finish
    return row
  }

  function supersede(cookies, sku, signOut = false) {
    const previous = cookies.read('flow', sku)
    if (!previous) return
    const flow = hash(previous)
    // A lost exchange response can leave the browser holding only its flow
    // cookie. Signing out must revoke that grant too, even if it was claimed.
    db.run(`DELETE FROM sessions WHERE (token IS NULL OR ?=1) AND
      requestId IN (SELECT id FROM requests WHERE flow=?)`, Number(signOut), flow)
    db.run("UPDATE requests SET state='closed' WHERE flow=?", flow)
  }

  function start(sku, purpose, cookies, t) {
    const product = products.get(sku)
    if (!product) return fail('unsupported')
    supersede(cookies, sku)
    const secret = randomBytes(32).toString('base64url')
    cookies.set('flow', sku, secret, Math.ceil((REQUEST + INVOICE) / 1000))
    const challenge = {
      v: 1, purpose, origin, requestId: id(), matchCode: code(), ...product,
      network, expiresAt: t + REQUEST
    }
    if (purpose === 'enroll') challenge.orderId = id()
    return saveRequest(challenge, hash(secret))
  }

  function enroll(row, signed, t) {
    const c = row.challenge
    const publicKey = signed.payload.publicKey
    if (!signed.authentic({ ...c, publicKey }, publicKey)) return deny()
    const { kty, crv, x, y } = publicKey
    const key = JSON.stringify({ kty, crv, x, y })
    if (row.state === 'enrolled') {
      const saved = orderById(c.orderId)
      if (saved.publicKey !== key) return deny()
      return saved.state === 'pending' ? ok({ invoice: invoice(saved) }) : fail('replay')
    }
    if (row.state !== 'open') return fail('replay')
    if (db.get('SELECT id FROM orders WHERE publicKey=?', key)) return deny()
    const receiver = reserveReceiver({ orderId: c.orderId, sku: c.sku })
    const pattern = network === 'sandbox' ? /^sim_[0-9a-f]{32}$/ : /^utest1[0-9a-z]{40,500}$/
    // Actual testnet address decoding, selection and reservation live in the
    // trusted observer adapter. This check rejects wrong-network fallbacks.
    if (typeof receiver !== 'string' || !pattern.test(receiver)) return fail('unavailable')
    const until = t + INVOICE
    db.run(`INSERT INTO orders(id,sku,title,amount,days,publicKey,receiver,invoiceUntil,state)
      VALUES(?,?,?,?,?,?,?,?,'pending')`, c.orderId, c.sku, c.title, c.amountZat,
      c.durationDays, key, receiver, until)
    mark(row.id, 'enrolled')
    return ok({ invoice: invoice(orderById(c.orderId)) })
  }

  function walletProof(path, proof, t) {
    const purpose = path === 'approve' ? 'restore' : path
    const signed = unpack(proof, purpose)
    if (!signed) return deny()
    const row = findRequest(signed.payload.requestId)
    if (!row || row.challenge.purpose !== purpose) return deny()
    if (row.deadline <= t) return fail('expired')
    if (purpose === 'enroll') return enroll(row, signed, t)
    const orderId = signed.payload.orderId
    if (!validId(orderId)) return deny()
    const order = orderById(orderId)
    const c = row.challenge
    const expected = purpose === 'restore' ? { ...c, orderId } : c
    if (!order || !signed.authentic(expected, JSON.parse(order.publicKey))) return deny()
    if (row.state !== 'open') return fail('replay')
    mark(row.id, 'closed')
    const status = state(order, t)
    if (purpose === 'status') {
      const data = { status, entitlementEndsAt: order.ends }
      if (status === 'pending') data.invoice = invoice(order)
      return ok(data)
    }
    if (purpose === 'close') {
      const session = db.get('SELECT requestId FROM sessions WHERE id=? AND orderId=?', c.sessionId, orderId)
      if (!session) return deny()
      mark(session.requestId, 'closed')
      db.run('DELETE FROM sessions WHERE id=?', c.sessionId)
      return ok()
    }
    if (order.sku !== c.sku || !products.has(order.sku)) return deny()
    if (status !== 'active') return fail(status)
    const sessionId = id()
    db.run('INSERT INTO sessions(id,orderId,requestId,ends) VALUES(?,?,?,?)',
      sessionId, orderId, c.requestId, c.expiresAt)
    const result = { sessionId, entitlementEndsAt: order.ends }
    const digits = String(randomInt(100_000_000)).padStart(8, '0')
    const verifier = { keyId, tag: codeTag(c.requestId, digits).toString('base64url'), remaining: 3 }
    db.run("UPDATE requests SET state='approved',body=? WHERE id=?",
      JSON.stringify({ ...c, _finish: verifier }), c.requestId)
    result.finishCode = digits
    return ok(result)
  }

  function purchase(cookies, sku, t) {
    const secret = cookies.read('session', sku)
    if (!secret || !products.has(sku)) return null
    const row = db.get(`SELECT o.id,o.sku,o.title,o.state,o.ends,s.ends AS sessionUntil FROM sessions s
      JOIN orders o ON s.orderId=o.id WHERE s.token=? AND o.sku=? AND s.ends>?`, hash(secret), sku, t)
    if (!row || state(row, t) !== 'active') return null
    return { orderId: row.id, session: sessionInfo(row, row.sessionUntil) }
  }

  // The order reference is a merchant-side fulfillment key. Project only the
  // public session into read() and HTTP responses.
  function resolvePurchase(req, sku) {
    if (req.headers.host !== host) return null
    return purchase(cookieJar(req, origin), sku, time())
  }

  function grant(row, flow, cookies, t, digits) {
    const session = db.get('SELECT * FROM sessions WHERE requestId=? AND ends>?', row.id, t)
    if (!session) return deny()
    const order = orderById(session.orderId)
    if (state(order, t) !== 'active' || !products.has(order.sku)) return deny()
    if (session.token === null) {
      const verifier = row.finish
      // Reject legacy pending approvals on a secure issuer, and pending
      // approvals issued under a retired or ephemeral verification key.
      if (!verifier || verifier.keyId !== keyId || verifier.remaining <= 0) return deny()
      if (digits === undefined) return ok({ status: 'finishRequired' })
      if (!/^\d{8}$/.test(digits) ||
          !timingSafeEqual(codeTag(row.id, digits), Buffer.from(verifier.tag, 'base64url'))) {
        if (--verifier.remaining === 0) {
          db.run('DELETE FROM sessions WHERE requestId=?', row.id)
          db.run("UPDATE requests SET state='closed',body=? WHERE id=?", JSON.stringify(row.challenge), row.id)
          return fail('attemptsExceeded')
        }
        db.run('UPDATE requests SET body=? WHERE id=?',
          JSON.stringify({ ...row.challenge, _finish: verifier }), row.id)
        return fail('invalidCode')
      }
    } else if (digits !== undefined) return deny()
    // Reissue exactly the same opaque cookie after a lost exchange response.
    // Neither the database alone nor the wallet's session ID yields the token.
    const token = createHmac('sha256', flow).update('paid-once/session/v1/' + session.id).digest('base64url')
    if (session.token === null) {
      const old = cookies.read('session', order.sku)
      if (old) db.run('DELETE FROM sessions WHERE token=?', hash(old))
      session.ends = Math.min(t + SESSION, order.ends ?? Infinity)
      db.run('UPDATE sessions SET token=?,ends=? WHERE id=?', hash(token), session.ends, session.id)
      db.run("UPDATE requests SET state='claimed',body=? WHERE id=?", JSON.stringify(row.challenge), row.id)
    } else if (session.token !== hash(token)) return deny()
    cookies.set('session', order.sku, token, Math.ceil((session.ends - t) / 1000))
    return ok({ status: 'granted', session: sessionInfo(order, session.ends) })
  }

  function attempt(path, { requestId, finishCode }, cookies, t) {
    const row = findRequest(requestId)
    if (!row?.flow) return deny()
    const c = row.challenge
    const flow = cookies.read('flow', c.sku)
    if (path !== 'challenge' && path !== 'decline' && (!flow || hash(flow) !== row.flow)) return deny()
    if (path === 'finish' && row.state !== 'approved') return deny()
    // A response can set its cookie before the SDK sees the body. The initiator
    // must still be able to cancel that grant, even if the browser lost the reply.
    if (path === 'cancel' && row.state === 'claimed') {
      db.run('DELETE FROM sessions WHERE requestId=?', row.id)
      mark(row.id, 'declined')
      cookies.set('session', c.sku, '', 0)
      return ok()
    }
    if (path === 'cancel' && row.state === 'declined') return ok()
    if (row.state === 'closed') return deny()
    if (row.state === 'declined') return fail('declined')
    if (row.state === 'enrolled' && (path === 'exchange' || path === 'simulate')) {
      const order = orderById(c.orderId)
      if (order.activated !== null) return ok({ status: 'paid' })
      if (order.invoiceUntil <= t) return fail('expired')
      if (path === 'exchange') return ok({ status: 'pending' })
      const result = processReceipt(db, network, sandboxReceipt(order), t)
      return result.ok ? ok({ status: 'paid' }) : deny()
    }
    if (row.deadline <= t) return fail('expired')
    if (path === 'challenge') return row.state === 'open' ? ok({ challenge: c }) : fail('replay')
    if (path === 'simulate') return deny()
    if (path === 'decline' || path === 'cancel') {
      if (row.state !== 'open' && !(path === 'cancel' && row.state === 'approved')) return fail('replay')
      mark(row.id, 'declined')
      db.run('DELETE FROM sessions WHERE requestId=?', row.id)
      return ok()
    }
    if (row.state === 'open') return ok({ status: 'waiting' })
    return grant(row, flow, cookies, t, finishCode)
  }

  function dispatch(path, body, cookies) {
    return db.tx(() => {
      const t = time()
      db.run('DELETE FROM sessions WHERE ends<=?', t)
      db.run('DELETE FROM requests WHERE purgeAt<=?', t)
      switch (path) {
        case 'checkout':
        case 'requests':
          return start(body.sku, path === 'checkout' ? 'enroll' : 'restore', cookies, t)
        case 'status-request':
        case 'close-request': {
          if (!validId(body.orderId) || (path === 'close-request' && !validId(body.sessionId)))
            return fail('badRequest')
          // Uniform shape, even for an unknown order or session. A later
          // signature check must succeed before any private state is returned.
          return saveRequest({
            v: 1, purpose: path.split('-')[0], origin, requestId: id(),
            ...body, expiresAt: t + REQUEST
          })
        }
        case 'status':
        case 'close':
        case 'enroll':
        case 'approve':
          return walletProof(path, body.proof, t)
        case 'session': {
          const session = purchase(cookies, body.sku, t)?.session
          return session ? ok({ session }) : fail('locked')
        }
        case 'logout': {
          if (!products.has(body.sku)) return fail('unsupported')
          supersede(cookies, body.sku, true)
          const secret = cookies.read('session', body.sku)
          if (secret) db.run('DELETE FROM sessions WHERE token=?', hash(secret))
          cookies.set('flow', body.sku, '', 0)
          cookies.set('session', body.sku, '', 0)
          return ok()
        }
        default:
          return attempt(path, body, cookies, t)
      }
    })
  }

  return {
    handle: handler({ origin, network, walletOrigin, dispatch }),
    resolvePurchase,
    read(req, sku) {
      return resolvePurchase(req, sku)?.session ?? null
    },
    observe(event) {
      return db.tx(() => processReceipt(db, network, event, time()))
    },
    setStatus(orderId, status) {
      if (!validId(orderId) || !['refund', 'revoked'].includes(status)) return fail('invalidChange')
      return db.tx(() => {
        const order = orderById(orderId)
        if (order?.state === status) return ok()
        if (!order || !['active','suspended'].includes(order.state)) return fail('invalidChange')
        db.run('UPDATE orders SET state=? WHERE id=?', status, orderId)
        db.run('DELETE FROM sessions WHERE orderId=?', orderId)
        return ok()
      })
    },
    close: db.close
  }
}
