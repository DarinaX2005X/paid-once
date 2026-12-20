import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { format } from 'node:util'
import { offers, startServers } from '../tools/server.mjs'
import { client, newHolder, ok, denied } from './http-client.mjs'

const ports = { site: 14410, fieldwork: 14411, folio: 14412, wallet: 14413 }

// Fail without echoing the marker, the customer's data, or a captured message into CI logs.
function excludes(text, markers, label) {
  for (const value of markers) {
    assert.ok(value && !text.includes(value), 'Unexpected private marker in ' + label)
  }
}

function auditClient(origin, trace, wallet = false) {
  const agent = client(origin, { wallet })
  return async (endpoint, body) => {
    const path = '/paid-once/v1/' + endpoint
    const sentCookie = agent.cookie()
    const result = await agent.send(path, { method: 'POST', body })
    assert.match(result.headers['cache-control'], /no-store/)
    assert.equal(result.headers['referrer-policy'], 'no-referrer')
    const reply = JSON.parse(result.bytes)
    trace.push(JSON.stringify([origin, path, sentCookie, body, result.headers, reply]))
    if (body.proof) {
      // Compact JWS can carry a marker without its literal bytes appearing on the wire.
      trace.push(Buffer.from(body.proof.split('.')[1], 'base64url').toString('utf8'))
    }
    return reply
  }
}

async function exercise(origin, sku) {
  const browser = [], wallet = []
  const checkout = auditClient(origin, browser)
  const fresh = auditClient(origin, browser)
  const phone = auditClient(origin, wallet, true)
  const holder = newHolder()
  const invalid = 'discard-' + randomUUID()
  denied(await phone('challenge', { requestId: invalid, additional: invalid }), 'badRequest')

  const { challenge } = ok(await checkout('checkout', { sku }))
  const { orderId, requestId } = challenge
  const enrollment = holder.prove(challenge, { publicKey: holder.publicKey })
  const { invoice } = ok(await phone('enroll', { proof: enrollment }))
  assert.equal(ok(await checkout('simulate', { requestId })).status, 'paid')
  denied(await fresh('session', { sku }), 'locked')

  const refused = ok(await fresh('requests', { sku })).challenge.requestId
  ok(await phone('decline', { requestId: refused }))
  denied(await fresh('exchange', { requestId: refused }), 'declined')
  const restore = ok(await fresh('requests', { sku })).challenge
  const proof = holder.prove(restore, { orderId })
  const { sessionId } = ok(await phone('approve', { proof }))
  const granted = ok(await fresh('exchange', { requestId: restore.requestId }))
  assert.equal(granted.status, 'granted')
  assert.equal(granted.session.sku, sku)
  assert.equal(ok(await fresh('session', { sku })).session.sku, sku)

  const siteTrace = browser.join('\n')
  const cookies = [...new Set([...siteTrace.matchAll(/po_(?:flow|session)_[\w-]+=([\w-]{43});/g)].map(m => m[1]))]
  assert.equal(cookies.length, 4, 'Expected three flow cookies and one session cookie')
  const privateValues = [holder.publicKey.x, holder.publicKey.y, invoice.receiver, sessionId]
  excludes(siteTrace, privateValues, 'browser responses')
  excludes(wallet.join('\n'), cookies, 'wallet channel')
  const secrets = [...cookies, enrollment, proof, invalid, enrollment.split('.')[2], proof.split('.')[2]]
  return {
    trace: siteTrace + '\n' + wallet.join('\n'),
    markers: [orderId, requestId, refused, restore.requestId, ...privateValues, ...secrets],
    secrets, orderId,
  }
}

async function database(dir, name) {
  const folder = join(dir, 'sandbox', name + '-' + ports[name])
  const db = new DatabaseSync(join(folder, 'issuer.sqlite'), { readOnly: true })
  try {
    const rows = ['owner', 'orders', 'requests', 'sessions', 'receipts'].map(table =>
      db.prepare('SELECT * FROM ' + table).all())
    assert.equal(rows[1].length, 1)
    assert.equal(rows[3].length, 1)
    assert.equal(rows[4].length, 1)
    // Include committed values and residual bytes present in the SQLite file and its sidecars.
    const bytes = await Promise.all((await readdir(folder)).map(file => readFile(join(folder, file))))
    return JSON.stringify(rows) + '\n' + Buffer.concat(bytes).toString('latin1')
  } finally {
    db.close()
  }
}

test('independent sandbox orders stay out of the other issuer, cookies and proofs stay out of storage and logs', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'paid-once-isolation-'))
  let servers
  t.after(async () => {
    await servers?.close()
    await rm(dir, { recursive: true, force: true, maxRetries: 3 })
  })
  const logs = []
  for (const method of ['debug', 'log', 'info', 'warn', 'error', 'trace', 'dir']) {
    t.mock.method(console, method, (...args) => logs.push(format(...args)))
  }
  servers = await startServers({ mode: 'sandbox', ports, dataDir: dir })
  const results = {}
  for (const name of ['fieldwork', 'folio']) {
    results[name] = await exercise(servers.origins[name], offers[name].sku)
  }
  for (const [name, other] of [['fieldwork', 'folio'], ['folio', 'fieldwork']]) {
    const own = results[name]
    const foreign = results[other]
    const storage = await database(dir, name)
    assert.ok(storage.includes(own.orderId) && own.trace.includes(own.orderId), 'Missing local order')
    excludes(own.trace, foreign.markers, name + ' API')
    excludes(storage, foreign.markers, name + ' database')
    excludes(storage, own.secrets, name + ' database')
    excludes(logs.join('\n'), own.markers, 'application console')
    // Positive control on a copy. No foreign request is actually sent to the merchant.
    assert.throws(() => excludes(own.trace + foreign.orderId, foreign.markers, 'control'), /private marker/)
  }
  const probe = randomUUID()
  console.warn('Control %s', probe)
  assert.throws(() => excludes(logs.join('\n'), [probe], 'control'), /private marker/)
})
