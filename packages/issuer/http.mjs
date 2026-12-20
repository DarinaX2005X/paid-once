import { createHash } from 'node:crypto'
import { exact, parseJSON } from './signatures.mjs'
import { fail } from './payments.mjs'

export const hash = text => createHash('sha256').update(text).digest('base64url')
const prefix = '/paid-once/v1/'
const wallet = new Map([
  ['challenge', ['requestId']], ['enroll', ['proof']], ['approve', ['proof']],
  ['decline', ['requestId']], ['close-request', ['orderId','sessionId']],
  ['close', ['proof']], ['status-request', ['orderId']], ['status', ['proof']]
])
const browser = new Map([
  ['checkout', ['sku']], ['requests', ['sku']], ['cancel', ['requestId']],
  ['exchange', ['requestId']], ['finish', ['requestId', 'finishCode']],
  ['simulate', ['requestId']], ['session', ['sku']], ['logout', ['sku']]
])
const statuses = {
  badRequest: 400, unsupported: 404, method: 405, expired: 410,
  declined: 409, replay: 409, unavailable: 503, rateLimited: 429
}

export function validateOrigin(value) {
  const parsed = new URL(value)
  const local = parsed.protocol === 'http:' && /^(127\.\d+\.\d+\.\d+|localhost|\[::1\])$/.test(parsed.hostname)
  if (parsed.origin !== value || (parsed.protocol !== 'https:' && !local))
    throw new TypeError('Choose a canonical HTTPS origin or an HTTP loopback origin')
  return parsed
}

export function cookieJar(req, origin) {
  const secure = origin.startsWith('https:')
  const headers = []
  const name = (key, sku) => (secure ? '__Host-' : '') + 'po_' + key + '_' + hash(origin + '/' + sku).slice(0, 20)
  return {
    headers,
    read(key, sku) {
      const prefix = name(key, sku) + '='
      const matches = (req.headers.cookie || '').split(';').map(v => v.trim()).filter(v => v.startsWith(prefix))
      if (matches.length !== 1) return null
      const value = matches[0].slice(prefix.length)
      return /^[A-Za-z0-9_-]{43}$/.test(value) ? value : null
    },
    set(key, sku, value, seconds) {
      headers.push(`${name(key,sku)}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${seconds}${secure ? '; Secure' : ''}`)
    }
  }
}

async function readBody(req, fields) {
  if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type'] || '') ||
      req.headers['content-encoding'] || Number(req.headers['content-length']) > 16384) {
    req.resume()
    return null
  }
  const chunks = []
  let size = 0
  try {
    for await (const chunk of req.iterator({ destroyOnReturn:false })) {
      size += chunk.length
      if (size > 16384) {
        req.resume()
        return null
      }
      chunks.push(chunk)
    }
    const body = parseJSON(Buffer.concat(chunks))
    if (!exact(body, ...fields) || !fields.every(k => typeof body[k] === 'string' && body[k].length > 0))
      return null
    return body
  } catch {
    return null
  }
}

export function handler({ origin, network, walletOrigin, dispatch }) {
  const host = new URL(origin).host
  return async (req, res) => {
    if (!req.url?.startsWith(prefix)) return false
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Vary', 'Origin')
    function respond(body) {
      req.resume()
      res.writeHead(body.ok ? 200 : statuses[body.code] || 403, { 'Content-Type':'application/json; charset=utf-8' })
      res.end(JSON.stringify(body))
      return true
    }
    const path = req.url.slice(prefix.length)
    const isWallet = wallet.has(path)
    const fields = wallet.get(path) || browser.get(path)
    if (req.headers.host !== host) return respond(fail('denied'))
    if (!fields || (path === 'simulate' && network !== 'sandbox')) return respond(fail('unsupported'))
    const caller = req.headers.origin
    if (isWallet) {
      if (req.headers.cookie) return respond(fail('denied'))
      if (caller !== undefined) {
        if (network !== 'sandbox' || !walletOrigin || caller !== walletOrigin) return respond(fail('denied'))
        res.setHeader('Access-Control-Allow-Origin', walletOrigin)
        if (req.method === 'OPTIONS') {
          res.setHeader('Access-Control-Allow-Methods', 'POST')
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
          res.writeHead(204)
          res.end()
          return true
        }
      }
    } else if (caller !== origin) return respond(fail('denied'))
    if (req.method !== 'POST') return respond(fail('method'))
    const body = await readBody(req, fields)
    if (!body) return respond(fail('badRequest'))
    try {
      const cookies = cookieJar(req, origin)
      const outcome = dispatch(path, body, cookies)
      if (cookies.headers.length && outcome.ok) res.setHeader('Set-Cookie', cookies.headers)
      return respond(outcome)
    } catch {
      // Never include bearer values, keys, SQL or request bodies in errors.
      return respond(fail('unavailable'))
    }
  }
}
