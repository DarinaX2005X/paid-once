import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { format } from 'node:util'
import { openVault } from '../packages/issuer/vault.mjs'
import { offers, startServers } from '../tools/server.mjs'
import { client, newHolder, ok, denied } from './http-client.mjs'

const ports = { site: 14410, fieldwork: 14411, folio: 14412, wallet: 14413 }

// Fail without echoing the marker, the customer's data, or a captured message into CI logs.
function excludes(text, markers, label) {
  for (const value of markers) {
    // Match a complete finish code, never a substring of a timestamp, verifier tag or cookie.
    const present = /^\d{8}$/.test(value)
      ? new RegExp('(?<![\\w-])' + value + '(?![\\w-])').test(text)
      : text.includes(value)
    assert.ok(value && !present, 'Unexpected private marker in ' + label)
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
    if (endpoint === 'finish') {
      excludes(JSON.stringify([result.headers, reply]), [body.finishCode], 'finish response')
    }
    trace.push(JSON.stringify([origin, path, sentCookie, body, result.headers, reply]))
    if (body.proof) {
      // Compact JWS can carry a marker without its literal bytes appearing on the wire.
      trace.push(Buffer.from(body.proof.split('.')[1], 'base64url').toString('utf8'))
    }
    return reply
  }
}

async function exercise(origin, sku, readStorage) {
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
  const { sessionId, finishCode } = ok(await phone('approve', { proof }))
  assert.ok(typeof finishCode === 'string' && /^\d{8}$/.test(finishCode))
  const waiting = ok(await fresh('exchange', { requestId: restore.requestId }))
  assert.deepEqual(Object.keys(waiting).sort(), ['ok', 'status'])
  assert.equal(waiting.status, 'finishRequired')
  excludes(browser.join('\n'), [finishCode], 'browser before manual entry')
  const pending = await readStorage()
  excludes(pending.rows, [finishCode], 'pending approval records')
  excludes(pending.bytes, [orderId, finishCode, sessionId], 'pending database files')
  assert.throws(() => excludes(JSON.stringify({ finishCode }), [finishCode], 'control'), /private marker/)
  excludes('flow=token_' + finishCode + '-continued', [finishCode], 'token substring control')
  const granted = ok(await fresh('finish', { requestId: restore.requestId, finishCode }))
  assert.equal(granted.status, 'granted')
  assert.equal(granted.session.sku, sku)
  assert.equal(ok(await fresh('session', { sku })).session.sku, sku)

  const siteTrace = browser.join('\n')
  const cookies = [...new Set([...siteTrace.matchAll(/po_(?:flow|session)_[\w-]+=([\w-]{43});/g)].map(m => m[1]))]
  assert.equal(cookies.length, 4, 'Expected three flow cookies and one session cookie')
  const privateValues = [holder.publicKey.x, holder.publicKey.y, invoice.receiver, sessionId]
  excludes(siteTrace, privateValues, 'browser responses')
  excludes(wallet.join('\n'), cookies, 'wallet channel')
  const secrets = [...cookies, finishCode, enrollment, proof, invalid, enrollment.split('.')[2], proof.split('.')[2]]
  return {
    trace: siteTrace + '\n' + wallet.join('\n'),
    markers: [orderId, requestId, refused, restore.requestId, ...privateValues, ...secrets],
    secrets, orderId, finishCode,
  }
}

async function database(dir, name) {
  const folder = join(dir, 'sandbox', name + '-' + ports[name])
  const db = openVault(join(folder, 'issuer.sqlite'), { readOnly: true })
  try {
    const rows = ['owner', 'orders', 'requests', 'sessions', 'receipts'].map(table =>
      db.prepare('SELECT * FROM ' + table).all())
    assert.equal(rows[1].length, 1)
    assert.equal(rows[3].length, 1)
    assert.equal(rows[4].length, 1)
    // Include committed values and residual bytes present in the SQLite file and its sidecars.
    const files = (await readdir(folder)).filter(file => file.startsWith('issuer.sqlite'))
    assert.ok(files.includes('issuer.sqlite'))
    const bytes = await Promise.all(files.map(file => readFile(join(folder, file))))
    return { rows: JSON.stringify(rows), bytes: Buffer.concat(bytes).toString('latin1') }
  } finally {
    db.close()
  }
}

test('independent sandbox orders stay out of the other issuer, cookies and proofs stay out of storage and logs', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'paid-once-isolation-'))
  const previousKeyDir = process.env.PAID_ONCE_KEY_DIR
  process.env.PAID_ONCE_KEY_DIR = join(dir, 'test-operator')
  let servers
  t.after(async () => {
    if (previousKeyDir === undefined) delete process.env.PAID_ONCE_KEY_DIR
    else process.env.PAID_ONCE_KEY_DIR = previousKeyDir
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
    results[name] = await exercise(servers.origins[name], offers[name].sku, () => database(dir, name))
  }
  for (const [name, other] of [['fieldwork', 'folio'], ['folio', 'fieldwork']]) {
    const own = results[name]
    const foreign = results[other]
    const { rows, bytes } = await database(dir, name)
    assert.ok(rows.includes(own.orderId) && own.trace.includes(own.orderId), 'Missing local order')
    // Issuers independently pick short codes. Equal digits alone cannot establish a shared identity.
    excludes(own.trace, foreign.markers.filter(m => m !== own.finishCode), name + ' API')
    excludes(rows, foreign.markers, name + ' database')
    excludes(rows, own.secrets, name + ' database')
    excludes(bytes, [...own.markers, ...foreign.markers], name + ' database files')
    excludes(logs.join('\n'), own.markers, 'application console')
    // Positive control on a copy. No foreign request is actually sent to the merchant.
    assert.throws(() => excludes(own.trace + foreign.orderId, foreign.markers, 'control'), /private marker/)
  }
  const probe = randomUUID()
  console.warn('Control %s', probe)
  assert.throws(() => excludes(logs.join('\n'), [probe], 'control'), /private marker/)
})
