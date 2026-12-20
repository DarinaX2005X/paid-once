import { createPublicKey, verify } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'

const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })

export function object(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function exact(value, ...fields) {
  return object(value) && fields.length === Object.keys(value).length &&
    fields.every(field => Object.hasOwn(value, field))
}

// Every JSON member survives parsing exactly once. JSON.parse alone keeps
// only the last occurrence of a duplicate, including an escaped spelling.
export function parseJSON(bytes) {
  const source = utf8.decode(bytes)
  const value = JSON.parse(source)
  let members = 0
  function count(node, depth) {
    if (depth > 8) throw new Error('Too deeply nested')
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) throw new Error('Arrays unsupported')
    const children = Object.values(node)
    members += children.length
    for (const child of children) count(child, depth + 1)
  }
  count(value, 0)
  const tokens = source.match(/"(?:[^"\\]|\\.)*"|:/g) ?? []
  if (!object(value) || tokens.filter(t => t === ':').length !== members)
    throw new Error('Invalid JSON object')
  return value
}

function decode(value, length) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+$/.test(value)) throw new Error('Invalid encoding')
  const bytes = Buffer.from(value, 'base64url')
  if ((length && bytes.length !== length) || bytes.toString('base64url') !== value)
    throw new Error('Invalid encoding')
  return bytes
}

// The parsed payload is untrusted until authentic() succeeds with a server-
// selected key and a locally reconstructed, purpose-specific payload.
export function unpack(proof, purpose) {
  if (typeof proof !== 'string' || proof.length > 8192) return null
  try {
    const parts = proof.split('.')
    if (parts.length !== 3) return null
    const [header, data, sig] = parts
    const meta = parseJSON(decode(header))
    if (!isDeepStrictEqual(meta, { alg: 'ES256', typ: `paid-once-${purpose}+jws` })) return null
    const payload = parseJSON(decode(data))
    const signature = decode(sig, 64)
    const bytes = Buffer.from(header + '.' + data, 'ascii')
    return {
      payload,
      authentic(expected, jwk) {
        if (!isDeepStrictEqual(payload, expected) || !exact(jwk, 'kty', 'crv', 'x', 'y') ||
            jwk.kty !== 'EC' || jwk.crv !== 'P-256') return false
        try {
          decode(jwk.x, 32)
          decode(jwk.y, 32)
          const key = createPublicKey({ key: jwk, format: 'jwk' })
          return verify('sha256', bytes, { key, dsaEncoding: 'ieee-p1363' }, signature)
        } catch {
          return false
        }
      }
    }
  } catch {
    return null
  }
}
