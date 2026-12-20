// An independent client for the pilot contract. It imports no Paid Once code.
import assert from 'node:assert/strict'
import { generateKeyPairSync, sign } from 'node:crypto'
import { request } from 'node:http'

export function newHolder() {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url')
  return {
    publicKey: publicKey.export({ format: 'jwk' }),
    prove(challenge, fields = {}) {
      const header = { alg: 'ES256', typ: `paid-once-${challenge.purpose}+jws` }
      const data = encode(header) + '.' + encode({ ...challenge, ...fields })
      const signature = sign('sha256', Buffer.from(data), {
        key: privateKey, dsaEncoding: 'ieee-p1363'
      })
      return data + '.' + signature.toString('base64url')
    }
  }
}

// Restrict each jar to one test origin. No implicit redirects or host fallback.
export function client(origin, { wallet = false } = {}) {
  const cookies = new Map()
  const cookie = () => Array.from(cookies, ([name, value]) => name + '=' + value).join('; ')

  async function send(path, { method = 'GET', headers = {}, body } = {}) {
    const url = new URL(path, origin)
    assert.equal(url.origin, origin)
    const outgoing = {}
    if (!wallet && method === 'POST') outgoing.origin = origin
    if (cookies.size) outgoing.cookie = cookie()
    if (body !== undefined) outgoing['content-type'] = 'application/json'
    const response = await new Promise((resolve, reject) => {
      const req = request(url, {
        method, headers: { ...outgoing, ...headers }, agent: false, family: 4
      }, resolve)
      req.on('error', reject)
      req.setTimeout(5000, () => req.destroy(new Error('Loopback request timed out')))
      req.end(body === undefined ? undefined : JSON.stringify(body))
    })
    const chunks = []
    for await (const chunk of response) chunks.push(chunk)
    const { statusCode: status, headers: received } = response
    assert.ok(status < 300 || status >= 400, 'Unexpected redirect')
    assert.ok(status < 500, `${path} failed with HTTP ${status}`)
    for (const raw of received['set-cookie'] ?? []) {
      assert.ok(!wallet, 'Wallet calls should not receive browser cookies')
      assert.match(raw, /;\s*HttpOnly\b/i)
      assert.match(raw, /;\s*SameSite=Strict\b/i)
      assert.match(raw, /;\s*Path=\/(;|$)/i)
      assert.doesNotMatch(raw, /;\s*Domain=/i)
      const pair = raw.split(';')[0]
      const name = pair.slice(0, pair.indexOf('='))
      const value = pair.slice(name.length + 1)
      if (value && !/;\s*Max-Age=0\b/i.test(raw)) cookies.set(name, value)
      else cookies.delete(name)
    }
    return { status, headers: received, bytes: Buffer.concat(chunks) }
  }

  async function post(path, body, headers) {
    const result = await send('/paid-once/v1/' + path, { method: 'POST', body, headers })
    assert.match(result.headers['content-type'] ?? '', /^application\/json/i)
    const data = JSON.parse(result.bytes.toString('utf8'))
    assert.equal(typeof data.ok, 'boolean', path)
    if (data.ok) assert.ok(result.status < 300, path)
    else assert.equal(typeof data.code, 'string', path)
    return data
  }

  return { origin, cookie, send, post }
}

export function ok(reply) {
  assert.equal(reply.ok, true, reply.code)
  return reply
}

export function denied(reply, code) {
  assert.equal(reply.ok, false)
  if (code) assert.equal(reply.code, code)
  assert.deepEqual(Object.keys(reply).sort(), ['code', 'ok'], 'Unexpected fields on refusal')
}
